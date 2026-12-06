import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../../lib/prisma';
import { badRequest, conflict, notFound, serverError, tooManyRequests, validationError, upstreamError } from '../../../../lib/apiErrors';
import { limiters, clientIp } from '../../../../lib/rateLimit';
import { enforceBodySize } from '../../../../lib/bodyLimit';
import { schemas, validateBody } from '../../../../lib/validate';
import {
  resolveAIConfig, isThinkingEnabled, buildUpstreamBody, buildConversationPrompt,
  persistRequestWithMeta, loadUserPromptBody, parseUpstreamBody, forwardUpstreamError,
  extractUpstreamContent, upstreamReasonedWithoutReplying,
} from '../../../../lib/aiRequest';
import { relayUpstreamSSE } from '../../../../lib/sseRelay';
import { startUpstreamRequest, type UpstreamRequestHandle } from '../../../../lib/upstreamAI';
import { resolveLoreForTurnSafe, latestUserMessageText } from '../../../../lib/lorebook/integration';
import { normalizeLorebookIds } from '../../../../lib/lorebook/sessionLorebooks';
import { withApiHandler } from '../../../../lib/withApiHandler';
import { persistJsonResponse, persistSseResponse } from '../../../../lib/apiLog';

export default withApiHandler({ parseId: true }, {
  GET: async (req: NextApiRequest, res: NextApiResponse, { id: messageId }) => {
    // Check if this is a request for the latest variant
    if (req.url?.endsWith('/latest')) {
      try {
        // Add retry logic to handle race condition where variant is being saved
        let latestVariant = null;
        let retryCount = 0;
        const maxRetries = 3;
        
        while (!latestVariant && retryCount < maxRetries) {
          latestVariant = await prisma.messageVersion.findFirst({
            where: { messageId },
            orderBy: { version: 'desc' }
          });
          
          if (!latestVariant && retryCount < maxRetries - 1) {
            // Wait a bit before retrying to allow database write to complete
            await new Promise(resolve => setTimeout(resolve, 50));
            retryCount++;
          } else {
            break;
          }
        }
        
        if (!latestVariant) {
          return notFound(res, 'No variants found for this message', 'NO_VARIANTS');
        }
        
        return res.status(200).json(latestVariant);
      } catch (error) {
        console.error('Error fetching latest message variant:', error);
        return serverError(res, 'Failed to fetch latest message variant', 'VARIANT_FETCH_FAILED');
      }
    }
    
    // Get all variants for a message
    try {
      const versions = await prisma.messageVersion.findMany({
        where: { messageId },
        orderBy: { version: 'asc' }
      });
      return res.status(200).json(versions);
    } catch (error) {
      console.error('Error fetching message variants:', error);
      return serverError(res, 'Failed to fetch message variants', 'VARIANT_FETCH_FAILED');
    }
  },

  POST: async (req: NextApiRequest, res: NextApiResponse, { id: messageId }) => {
    // Rate limit variant generation per-IP
    const ip = clientIp(req as any);
    const rl = limiters.variantGenerate(ip);
    if (!rl.allowed) {
      return tooManyRequests(res, 'Rate limit exceeded for variant generation', 'RATE_LIMITED', rl.retryAfterSeconds);
    }
  if (!enforceBodySize(req as any, res, 512 * 1024)) return; // 512KB limit for variant request payload
  // Generate a new variant for a message (logging now uses static tag instead of per-request id)
  console.log(`[Variant] Starting variant generation for message ${messageId}`);
    
    try {
      const validated = validateBody(schemas.variantGenerate, req, res);
      if (!validated) return;
      const { stream = false, temperature: bodyTemperature, model: bodyModel } = validated as any;
      
      const message = await prisma.chatMessage.findUnique({
        where: { id: messageId },
        include: {
          session: {
            include: {
              persona: true,
              character: true,
              lorebooks: { select: { lorebookId: true } }
            }
          }
        }
      });

      if (!message) {
        return notFound(res, 'Message not found', 'MESSAGE_NOT_FOUND');
      }

      if (message.role !== 'assistant') {
        return badRequest(res, 'Can only generate variants for assistant messages', 'INVALID_MESSAGE_ROLE');
      }

      // Get the highest version number for this message with retry logic to handle concurrency
      let nextVersion: number = 1; // Initialize with default value
      let retryCount = 0;
      const maxRetries = 3;
      
      while (retryCount < maxRetries) {
        const lastVersion = await prisma.messageVersion.findFirst({
          where: { messageId },
          orderBy: { version: 'desc' }
        });
        
        nextVersion = (lastVersion?.version || 0) + 1;
  console.log(`[Variant] Attempt ${retryCount + 1}: Calculating next version ${nextVersion} for message ${messageId}. Last version found: ${lastVersion?.version || 'none'}`);
        
        // Check if this version already exists (race condition detection)
        const existingVersion = await prisma.messageVersion.findUnique({
          where: {
            messageId_version: {
              messageId,
              version: nextVersion
            }
          }
        });
        
        if (!existingVersion) {
          console.log(`[Variant] Version ${nextVersion} is available for message ${messageId}`);
          break;
        } else {
          console.log(`[Variant] Version ${nextVersion} already exists for message ${messageId}, retrying...`);
          retryCount++;
          if (retryCount < maxRetries) {
            // Wait a short time before retrying
            await new Promise(resolve => setTimeout(resolve, 50 + (retryCount * 25)));
          }
        }
      }
      
      if (retryCount >= maxRetries) {
        console.error(`[Variant] Failed to find available version after ${maxRetries} attempts`);
        return serverError(res, 'Failed to allocate variant version due to concurrency', 'VARIANT_VERSION_ALLOC_FAILED');
      }
      const aiCfg = await resolveAIConfig(res);
      if (!aiCfg) return;
      const { truncationLimit } = aiCfg;
      const isDeepSeekThinking = isThinkingEnabled(aiCfg);

      // Determine temperature: optional per-request override, else from batched config
      const parsedOverride = typeof bodyTemperature === 'string' ? parseFloat(bodyTemperature) : (typeof bodyTemperature === 'number' ? bodyTemperature : NaN);
      const temperature = isNaN(parsedOverride) ? aiCfg.temperature : Math.max(0, Math.min(2, parsedOverride));

      // Build the conversation context (messages before this one) - fetch full history explicitly
  const previousMessages = await prisma.chatMessage.findMany({
        where: { sessionId: message.sessionId, createdAt: { lt: message.createdAt } },
        orderBy: { createdAt: 'asc' }
      });
  console.log(`[Variant] Variant context size (prior messages): ${previousMessages.length}`);
      
      const userPromptBody = await loadUserPromptBody();
      const { persona, character } = message.session;

      // Same lore context the original reply had: matched against the user message it answers.
      const lore = await resolveLoreForTurnSafe({
        config: {
          lorebookIds: normalizeLorebookIds(message.session.lorebooks.map(l => l.lorebookId)),
          globalLoreEnabled: message.session.globalLoreEnabled,
        },
        history: previousMessages,
        currentMessageText: latestUserMessageText(previousMessages),
        keepActiveTurns: aiCfg.loreKeepActiveTurns,
        loreLimit: aiCfg.loreLimit,
      }, '[Variant]');

      const prompt = buildConversationPrompt({
        cfg: aiCfg,
        persona,
        character,
        history: previousMessages,
        summary: message.session.summary,
        userPromptBody,
        lore,
      });

      const requestBody = buildUpstreamBody(aiCfg, {
        messages: prompt.messages,
        stream,
        temperature,
        model: bodyModel,
      });

      // Store the variant request payload in the database for download
      await persistRequestWithMeta(message.session.id, requestBody, prompt, truncationLimit);

      let upstream: UpstreamRequestHandle;
      let clientDisconnected = false;
      let upstreamHandle: UpstreamRequestHandle | null = null;

      const handleEarlyClose = (label: string) => {
        // `writableEnded` distinguishes a real disconnect from the socket closing after we finish.
        if (clientDisconnected || res.writableEnded) return;
        clientDisconnected = true;
        console.log(`[Variant] ${label} during variant generation`);
        upstreamHandle?.dispose(label);
      };

      // Attach before the await: Node will not replay 'close' for a listener added afterwards,
      // so a client that times out while we wait on the provider would otherwise go unnoticed
      // and the upstream call would run to completion.
      res.on('close', () => handleEarlyClose('client disconnect'));
      req.on('aborted', () => handleEarlyClose('request aborted'));

      try {
        upstream = await startUpstreamRequest(aiCfg, { body: requestBody, streaming: stream, logLabel: '[Variant]' });
      } catch (err) {
        if ((err as any)?.name === 'AbortError') {
          return serverError(res, 'Upstream model request aborted', 'UPSTREAM_ABORTED');
        }
        throw err;
      }
      upstreamHandle = upstream;
      // The client may already have timed out while we waited for the provider's headers.
      if (clientDisconnected) {
        upstream.dispose('client gone before upstream responded');
        return;
      }
      const response = upstream.response;
      
      if (!stream) {
        upstream.stopTimer();
        // Non-stream: capture entire body first for better error reporting
        const rawText = await response.text();
        const data = parseUpstreamBody(rawText);
        // Persist last API response payload for download (store raw and parsed)
        await persistJsonResponse(message.session.id, response, rawText, data && !data.__rawText ? data : undefined);
        // If upstream failed, return structured error with original message
        if (response.status >= 400) {
          return forwardUpstreamError(res, response.status, data, rawText, '[Variant][non-stream]');
        }
        const newContent = extractUpstreamContent(data, isDeepSeekThinking);

        if (data?.choices?.[0]?.finish_reason === 'length') {
          return upstreamError(res, {
            code: 'UPSTREAM_MAX_TOKENS',
            message: 'The variant was cut short by the max tokens limit and was discarded',
          });
        }

        if (!newContent) {
          if (upstreamReasonedWithoutReplying(data, isDeepSeekThinking)) {
            return serverError(res, 'The model returned reasoning but no reply', 'UPSTREAM_THINKING_ONLY');
          }
          return serverError(res, 'No content received from API', 'UPSTREAM_NO_CONTENT');
        }

        // Create new variant
        try {
          const newVariant = await prisma.messageVersion.create({
            data: {
              messageId,
              content: newContent,
              version: nextVersion,
              isActive: false
            }
          });

          // Update session's updatedAt timestamp
            await prisma.chatSession.update({
              where: { id: message.session.id },
              data: { updatedAt: new Date() }
            });

          return res.status(201).json(newVariant);
        } catch (error: any) {
          if (error.code === 'P2002') {
            // Unique constraint violation - version already exists due to race condition
            console.error(`[Variant] Version ${nextVersion} already exists due to race condition in non-streaming mode.`);
            return conflict(res, 'Variant version conflict due to concurrent request', 'VARIANT_VERSION_CONFLICT');
          } else {
            throw error;
          }
        }
      }

      // STREAMING: Verify upstream is actually SSE; otherwise treat as non-stream response
      const upstreamCT = response.headers.get('content-type') || '';
      const upstreamIsSSE = upstreamCT.includes('text/event-stream');
      if (!upstreamIsSSE) {
        upstream.stopTimer();
        const rawText = await response.text();
        const data = parseUpstreamBody(rawText);
        // Persist last API response payload for download (non-SSE in stream mode)
        await persistJsonResponse(message.session.id, response, rawText, data && !data.__rawText ? data : undefined);
        if (response.status >= 400) {
          return forwardUpstreamError(res, response.status, data, rawText, '[Variant][stream-mode non-SSE]');
        }
        // Success non-SSE while stream requested: create the variant directly
        const newContent = extractUpstreamContent(data, isDeepSeekThinking);
        if (!newContent) {
          return serverError(res, 'No content received from API', 'UPSTREAM_NO_CONTENT');
        }
        try {
          const newVariant = await prisma.messageVersion.create({
            data: { messageId, content: newContent, version: nextVersion, isActive: false }
          });
          await prisma.chatSession.update({ where: { id: message.session.id }, data: { updatedAt: new Date() } });
          return res.status(201).json(newVariant);
        } catch (error: any) {
          if (error.code === 'P2002') {
            console.error(`[Variant] Version ${nextVersion} already exists due to race condition in non-SSE stream mode.`);
            return conflict(res, 'Variant version conflict due to concurrent request', 'VARIANT_VERSION_CONFLICT');
          }
          throw error;
        }
      }

      // STREAMING: Set up SSE headers
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      // Removed permissive wildcard CORS (Item 9). Same-origin enforced; add allowlist if multi-origin later.
      res.setHeader('Access-Control-Allow-Headers', 'Cache-Control');
      res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering
      
      // Send initial connection message with the new variant info
      res.write(`data: ${JSON.stringify({ status: "connected", variantId: nextVersion })}\n\n`);

      const reader = response.body?.getReader();
      if (!reader) {
        res.end();
        return;
      }
      
  let assistantText = '';
  let assistantThinkingText = '';   // Thinking/reasoning content for logs only
  let responseFrames: string[] = [];
      let streamCompletedNaturally = false;
      let streamErrored = false;
      let hitTokenCap = false;
      
      // Function to check if we can still write to response
      const canWriteToResponse = () => {
        try {
          return !clientDisconnected && !res.destroyed && res.writable;
        } catch {
          return false;
        }
      };
      
      try {
        const relay = await relayUpstreamSSE({
          reader,
          res,
          thinkingEnabled: isDeepSeekThinking,
          canWrite: canWriteToResponse,
          logLabel: '[Variant]',
          // The browser hangs up at [DONE], which would look like a Stop before the variant is saved.
          forwardDone: false,
          onChunk: () => upstream.keepAlive(),
          // The throw below loses `relay`, so grab what streamed before the failure.
          onReadError: (_err, state) => {
            assistantText = state.assistantText;
            assistantThinkingText = state.assistantThinkingText;
            responseFrames = state.frames;
          },
        });
        assistantText = relay.assistantText;
        assistantThinkingText = relay.assistantThinkingText;
        responseFrames = relay.frames;
        if (relay.writeFailed) clientDisconnected = true;
        // A `length` finish means a half-sentence, which we discard like any other partial
        if (relay.finishReason === 'length') hitTokenCap = true;
        // Only count as a natural completion if [DONE] arrived while the client was still attached
        streamCompletedNaturally = relay.sawDone && !clientDisconnected;
      } catch (error) {
  console.error(`[Variant] Streaming error during variant generation:`, error);
        // Mark as not completed naturally due to error
        streamCompletedNaturally = false;
        streamErrored = true;
      } finally {
        upstream.dispose('stream finished');
        try { await reader.cancel(); } catch {}
      }
      
      // Persist final SSE response payload for download
      await persistSseResponse(message.session.id, response, {
        frames: responseFrames,
        completed: streamCompletedNaturally && !clientDisconnected,
        assistantText,
        assistantThinkingText,
      });

      // Handle variant saving/cleanup based on how the stream ended
      // Check one final time for client disconnection before making any decisions
      const finalClientDisconnectCheck = clientDisconnected || !canWriteToResponse();
      
  console.log(`[Variant] Final check before variant decision: clientDisconnected=${clientDisconnected}, finalCheck=${finalClientDisconnectCheck}, streamCompleted=${streamCompletedNaturally}, contentLength=${assistantText?.length || 0}`);
      
      // Prioritize client disconnection - if client disconnected, don't save regardless of natural completion
      if (finalClientDisconnectCheck) {
  console.log(`[Variant] Variant generation was stopped due to client disconnect. Not saving variant ${nextVersion}. Content length: ${assistantText?.length || 0}. StreamCompleted: ${streamCompletedNaturally}`);
        // Send a final status message to inform frontend that variant was NOT saved
        if (canWriteToResponse()) {
          res.write(`data: ${JSON.stringify({ status: "variant_not_saved", reason: "client_disconnected", message: "Variant generation was stopped and not saved" })}\n\n`);
        }
      } else if (streamCompletedNaturally && !hitTokenCap && assistantText && assistantText.trim().length > 0) {
        // Stream completed successfully AND client didn't disconnect - save the variant
        // assistantText is already clean (thinking content stored separately)
        const variantContent = assistantText;
  console.log(`[Variant] Stream completed naturally without client disconnect. Saving variant ${nextVersion} with ${variantContent.length} characters`);
        
        try {
          await prisma.messageVersion.create({
            data: {
              messageId,
              content: variantContent,
              version: nextVersion,
              isActive: false
            }
          });

          // Update session's updatedAt timestamp
          await prisma.chatSession.update({
            where: { id: message.session.id },
            data: { updatedAt: new Date() }
          });
          
          console.log(`[Variant] Successfully saved variant ${nextVersion}`);
          
          // Send a final status message to inform frontend that variant was saved
          if (canWriteToResponse()) {
            res.write(`data: ${JSON.stringify({ status: "variant_saved", variantId: nextVersion, message: "Variant successfully saved" })}\n\n`);
          }
        } catch (error: any) {
          if (error.code === 'P2002') {
            // Unique constraint violation - version already exists
            console.error(`[Variant] Version ${nextVersion} already exists due to race condition. Not saving.`);
            if (canWriteToResponse()) {
              res.write(`data: ${JSON.stringify({ status: "variant_not_saved", reason: "race_condition", message: "Variant not saved due to race condition" })}\n\n`);
            }
          } else {
            console.error(`[Variant] Error saving variant ${nextVersion}:`, error);
            if (canWriteToResponse()) {
              res.write(`data: ${JSON.stringify({ status: "variant_not_saved", reason: "database_error", message: "Variant not saved due to error" })}\n\n`);
            }
            throw error;
          }
        }
      } else {
  console.log(`[Variant] No variant to save - streamCompleted: ${streamCompletedNaturally}, hasContent: ${assistantText && assistantText.length > 0}, contentLength: ${assistantText?.length || 0}`);
        
        // Send a final status message to inform frontend that no variant was saved
        if (canWriteToResponse()) {
          if (hitTokenCap) {
            res.write(`data: ${JSON.stringify({ status: 'discarded', reason: 'max_tokens' })}\n\n`);
          }
          const reason = hitTokenCap ? 'max_tokens' : streamErrored ? 'stream_error' : upstream.timedOut ? 'timeout' : 'no_content';
          res.write(`data: ${JSON.stringify({ status: "variant_not_saved", reason, message: "Partial variant discarded" })}\n\n`);
        }
      }
      
      // Only end response if it's still writable
      if (canWriteToResponse()) {
        res.write('data: [DONE]\n\n');
        res.end();
      }
  console.log(`[Variant] Variant generation request completed`);
      return; // Explicit return to prevent continued execution
    } catch (error) {
      console.error(`[Variant] Error generating message variant:`, error);
      return serverError(res, 'Failed to generate message variant', 'VARIANT_GENERATION_FAILED');
    }
  },

  PUT: async (req: NextApiRequest, res: NextApiResponse, { id: messageId }) => {
    const body = validateBody(schemas.updateVariant, req, res);
    if (!body) return;
    const { variantId, content } = body as any;

    try {
      if (content !== undefined) {
        // Dynamic variant content length enforcement
        try {
          const limitSetting = await prisma.setting.findUnique({ where: { key: 'limit_messageContent' } });
          const dynLimit = limitSetting ? parseInt(limitSetting.value) : undefined;
          if (dynLimit && content.length > dynLimit) {
            return validationError(res, `Variant content exceeds dynamic limit of ${dynLimit} characters`, [{ path: ['content'], message: 'Too long', code: 'VARIANT_CONTENT_TOO_LONG' }]);
          }
        } catch {}
        // Edit variant content
        const updatedVariant = await prisma.messageVersion.update({
          where: { id: variantId },
          data: { content: content.trim() }
        });

        // Update session's updatedAt timestamp
        const message = await prisma.chatMessage.findUnique({
          where: { id: messageId },
          include: { session: true }
        });
        
        if (message?.session) {
          await prisma.chatSession.update({
            where: { id: message.session.id },
            data: { updatedAt: new Date() }
          });
        }

        return res.status(200).json(updatedVariant);
      } else {
        // Set active variant (original functionality)
        
        // First, set all variants for this message as inactive
        await prisma.messageVersion.updateMany({
          where: { messageId },
          data: { isActive: false }
        });

        // Then set the selected variant as active
        const activeVariant = await prisma.messageVersion.update({
          where: { id: variantId },
          data: { isActive: true }
        });

        // Update the main message content to match the active variant
        await prisma.chatMessage.update({
          where: { id: messageId },
          data: { content: activeVariant.content }
        });

        // Update session's updatedAt timestamp when variant is committed
        const message = await prisma.chatMessage.findUnique({
          where: { id: messageId },
          include: { session: true }
        });
        
        if (message?.session) {
          await prisma.chatSession.update({
            where: { id: message.session.id },
            data: { updatedAt: new Date() }
          });
        }

        return res.status(200).json(activeVariant);
      }
    } catch (error) {
      console.error('Error updating variant:', error);
      return serverError(res, 'Failed to update variant', 'VARIANT_UPDATE_FAILED');
    }
  },

  DELETE: async (_req: NextApiRequest, res: NextApiResponse, { id: messageId }) => {
    // Delete all variants for a message (cleanup when user responds)
    try {
      const deletedVariants = await prisma.messageVersion.deleteMany({
        where: {
          messageId
        }
      });

      // Update session's updatedAt timestamp when variants are deleted
      const message = await prisma.chatMessage.findUnique({
        where: { id: messageId },
        include: { session: true }
      });
      
      if (message?.session) {
        await prisma.chatSession.update({
          where: { id: message.session.id },
          data: { updatedAt: new Date() }
        });
      }

      return res.status(200).json({ deleted: deletedVariants.count });
    } catch (error) {
      console.error('Error cleaning up variants:', error);
      return serverError(res, 'Failed to clean up variants', 'VARIANTS_CLEANUP_FAILED');
    }
  },

  PATCH: async (req: NextApiRequest, res: NextApiResponse, { id: messageId }) => {
    const body = validateBody(schemas.rollbackVariant, req, res);
    if (!body) return; // Will send validation error if mismatch
    const { action } = body as any;
    if (action === 'rollback_stopped_variant') {
      try {
        // Just return the current variants - no need to delete anything since stopped variants aren't saved
        const versions = await prisma.messageVersion.findMany({
          where: { messageId },
          orderBy: { version: 'asc' }
        });
        
        console.log(`Rollback request for message ${messageId}: Found ${versions.length} existing variants`);
        return res.status(200).json({ 
          variants: versions, 
          message: 'No rollback needed - stopped variants are not saved to database',
          action: 'rollback_completed'
        });
      } catch (error) {
        console.error('Error handling rollback request:', error);
        return serverError(res, 'Failed to handle rollback request', 'VARIANT_ROLLBACK_FAILED');
      }
    }
    
  return badRequest(res, 'Invalid PATCH action', 'INVALID_PATCH_ACTION');
  },
});
