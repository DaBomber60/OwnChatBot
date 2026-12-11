import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { flushSync } from 'react-dom';
import { useRouter } from 'next/router';
import useSWR from 'swr';
import Head from 'next/head';
import { fetcher } from '../../lib/fetcher';
import { useClickOutside } from '../../hooks/useClickOutside';
import { useNotes } from '../../hooks/chat/useNotes';
import { useSummary } from '../../hooks/chat/useSummary';
import { useChatScroll } from '../../hooks/chat/useChatScroll';
import { useChatViewport } from '../../hooks/chat/useChatViewport';
import { useStreamReveal } from '../../hooks/chat/useStreamReveal';
import { useModelOptions } from '../../hooks/chat/useModelOptions';
import { ChatHeader } from '../../components/chat/ChatHeader';
import { ChatInput } from '../../components/chat/ChatInput';
import { SummaryModal } from '../../components/chat/SummaryModal';
import { NotesOverlayModal, NotesSidecar } from '../../components/chat/NotesPanel';
import { DeleteConfirmModal } from '../../components/chat/DeleteConfirmModal';
import { ErrorModal } from '../../components/ErrorModal';
import { TruncationModal, type TruncationInfo } from '../../components/chat/TruncationModal';
import { ContextWarningModal } from '../../components/chat/ContextWarningModal';
import { LoreTriggeredBadge } from '../../components/chat/LoreTriggeredBadge';
import { LoreDetailsModal } from '../../components/chat/LoreDetailsModal';
import { SeasonalBoxLayer, SeasonalCap } from '../../components/SeasonalTheme';
import { LorebooksModal } from '../../components/chat/LorebooksModal';
import { useToast } from '../../components/ToastProvider';
import { downloadSessionLog } from '../../lib/chat/debugDownload';
import { VariantTempPopover } from '../../components/chat/VariantTempPopover';
import { readSSEStream, isSSEResponse, performStreamingRequestWithRetries, describeUnusableReply, isThinkingOnlyReply } from '../../lib/chat/streamSSE';
import { fetchChatSettings } from '../../lib/chat/chatSettings';
import { safeJson, toErrorDetail, extractErrorFromResponse } from '../../lib/chat/errorUtils';
import { describeChatError, type ChatErrorCopy } from '../../lib/chat/errorCopy';
import {
  EDIT_INPUT_MIN_HEIGHT, EDIT_VIEWPORT_MARGIN, editTextareaMaxHeight,
  BOTTOM_PIN_THRESHOLD_PX, TOP_LOAD_THRESHOLD_PX,
  VARIANT_LONG_PRESS_MS,
} from '../../lib/chat/layout';
import { sanitizeMessage } from '../../lib/messageFormat';
import type { ChatMessage, Message, MessageVersion, SessionData } from '../../types/models';

const INITIAL_PAGE_SIZE = 20; // messages for initial load
const SCROLL_PAGE_SIZE = 60; // messages to load per top-scroll fetch

// Context usage that triggers the one-time "write a summary" nudge.
const CONTEXT_WARNING_PERCENT = 95;

// The whole list re-renders on every reveal frame, so formatting is memoised by content.
const FORMAT_CACHE_LIMIT = 400;
const formatCache = new Map<string, string>();

// Placeholder wording while a reply is pending; each automatic retry of a reasoning-only reply moves one step along.
const THINKING_PHRASES = ['is thinking', 'is pondering', 'is daydreaming', 'is being oddly silent about all this'];
const thinkingPhrase = (retry: number) => THINKING_PHRASES[Math.min(retry, THINKING_PHRASES.length - 1)];

// Utility to format message content with newlines, italics, bold, and monospace code
function formatMessage(content: string) {
  // Handle empty content
  if (!content) return '';

  const cached = formatCache.get(content);
  if (cached !== undefined) return cached;
  
  // Replace horizontal dividers first (before other formatting)
  // Handle --- and ___ as horizontal dividers (either standalone or on their own line)
  const html = content
    // Replace standalone dividers on their own lines
    .replace(/^---+\s*$/gm, '<div class="message-divider"></div>')
    .replace(/^___+\s*$/gm, '<div class="message-divider"></div>')
    // Replace inline dividers surrounded by whitespace or line breaks
    .replace(/(\s|^)---+(\s|$)/g, '$1<div class="message-divider"></div>$2')
    .replace(/(\s|^)___+(\s|$)/g, '$1<div class="message-divider"></div>$2')
    // Now handle text formatting
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code>$1</code>')
    // Normalize multiple consecutive newlines to double breaks for proper spacing
    .replace(/\n\s*\n+/g, '\n\n') // Replace multiple newlines with double newline
    .replace(/\n\n/g, '</div><div class="line-break-spacer"></div><div>') // Double breaks get spacing
    .replace(/\n/g, '</div><div>'); // Single breaks become new divs
  
  // Wrap the entire content in a div structure for better iOS compatibility
  // Sanitize via DOMPurify to prevent XSS from user/AI-injected HTML
  const result = sanitizeMessage(`<div>${html}</div>`);
  if (formatCache.size >= FORMAT_CACHE_LIMIT) {
    const oldest = formatCache.keys().next().value;
    if (oldest !== undefined) formatCache.delete(oldest);
  }
  formatCache.set(content, result);
  return result;
}

export default function ChatSessionPage() {
  const router = useRouter();
  const { id } = router.query;
  const { showToast } = useToast();
  const { data: session, error, mutate } = useSWR<SessionData>(id ? `/api/sessions/${id}?limit=${INITIAL_PAGE_SIZE}` : null, fetcher, { revalidateOnFocus: false });
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [devMode, setDevMode] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isModelThinking, setIsModelThinking] = useState(false);
  // Automatic retries so far for the reply being generated; picks the thinking placeholder's wording.
  const [thinkingRetry, setThinkingRetry] = useState(0);
  const [justFinishedStreaming, setJustFinishedStreaming] = useState(false);
  const [skipNextMessageUpdate, setSkipNextMessageUpdate] = useState(false);
  const [editingMessageIndex, setEditingMessageIndex] = useState<number | null>(null);
  const [editingContent, setEditingContent] = useState<string>('');
  const [messageVariants, setMessageVariants] = useState<Map<number, MessageVersion[]>>(new Map());
  const [currentVariantIndex, setCurrentVariantIndex] = useState<Map<number, number>>(new Map());
  const [generatingVariant, setGeneratingVariant] = useState<number | null>(null);
  const [variantDisplayContent, setVariantDisplayContent] = useState<Map<number, string>>(new Map());
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteMessageIndex, setDeleteMessageIndex] = useState<number | null>(null);
  // Variant temperature popover state
  const [variantTempPopover, setVariantTempPopover] = useState<{ messageId: number | null; x: number; y: number } | null>(null);
  const [variantTempValue, setVariantTempValue] = useState<number>(0.7);
  const [settingsTemperature, setSettingsTemperature] = useState<number>(0.7);
  // Model picked in the popover; empty means the saved model.
  const [variantModel, setVariantModel] = useState('');
  const { currentModel, modelOptions, saveModel } = useModelOptions();
  const variantButtonPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  // API error modal
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [chatError, setChatError] = useState<ChatErrorCopy | null>(null);
  const [truncationInfo, setTruncationInfo] = useState<TruncationInfo | null>(null);
  const [showTruncationModal, setShowTruncationModal] = useState(false);
  const [contextWarningPercent, setContextWarningPercent] = useState<number | null>(null);
  const [showLorebooksModal, setShowLorebooksModal] = useState(false);
  // Reply whose lore details are open
  const [loreDetailsMessageId, setLoreDetailsMessageId] = useState<number | null>(null);
  // reusing error modal for truncation warnings
  const [isBurgerMenuOpen, setIsBurgerMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const streamingMessageRef = useRef<string>('');
  const containerRef = useRef<HTMLDivElement>(null);
  const editTextareaRef = useRef<HTMLTextAreaElement>(null);
  const streamingAbortController = useRef<AbortController | null>(null);
  const variantAbortController = useRef<AbortController | null>(null);
  const oldestMessageIdRef = useRef<number | null>(null); // cursor for loading older pages
  // Synchronous mirrors of loadingMore/hasMore: scroll events fire faster than React re-renders,
  // so state alone lets several duplicate page fetches start before the first one flips the flag.
  const loadingMoreRef = useRef(false);
  const hasMoreRef = useRef(false);
  // Scroll offsets captured just before a prepend, consumed by the restore layout effect.
  const pendingRestoreRef = useRef<{ scrollTop: number; scrollHeight: number } | null>(null);
  // Set by the reader's first touch, wheel, press or key; until then scrolls aren't theirs (see handleScroll)
  const readerScrolledRef = useRef(false);
  const messagesRef = useRef<ChatMessage[]>([]);
  // Keeps the edited message visually stationary across the edit-mode layout change.
  const editAnchorRef = useRef<{ index: number; offset: number } | null>(null);
  // Track last sent user input so we can restore it if streaming is aborted early
  const lastSentInputRef = useRef<string>('');
  const shouldRestoreInputRef = useRef<boolean>(false);
  // Track the last server-known message ID before sending, so we can roll back on abort
  const preStreamLastMessageIdRef = useRef<number | null>(null);
  // Track originals edited while variants exist so we don't restore stale variantDisplayContent over updated main message
  const recentlyEditedOriginalRef = useRef<Set<number>>(new Set());
  // Ensure bump-to-latest runs on initial page load too (one-time per message)
  const initialVariantBumpDoneRef = useRef<Set<number>>(new Set());
  // Track which assistant messages have resolved their initial variant selection
  const initialVariantResolvedRef = useRef<Set<number>>(new Set());
  // Gate the initial anti-flicker hide to first hydration only
  const initialHydrationDoneRef = useRef<boolean>(false);

  // --- Extracted hooks ---
  const notes = useNotes(id);
  const { showNotesModal, setShowNotesModal, notesContent, setNotesContent, originalNotesContent, setOriginalNotesContent, savingNotes, saveNotes, cancelNotesChanges, hasNotesChanges } = notes;

  // mutateWithVariantPreservation is defined later — useSummary needs a stable callback.
  // We use a ref to break the circular dependency.
  const mutateWithVariantPreservationRef = useRef<() => Promise<void>>(async () => {});
  const summary = useSummary(session, id, async () => mutateWithVariantPreservationRef.current());
  const { showSummaryModal, setShowSummaryModal, summaryContent, setSummaryContent, savingSummary, generatingSummary, updatingSummary, saveSummary, generateSummary, updateSummary, canUpdateSummary } = summary;

  const scroll = useChatScroll({ containerRef, messages, isStreaming, generatingVariant, editingMessageIndex });
  const { smoothScrollToBottom, isProgrammaticScroll, stopStreamingFollow, maybeStartStreamingFollow, handleScrollToLatestPress, handleScrollToLatestClick, showScrollToLatest, setShowScrollToLatest, userPinnedBottomRef, skipNextScroll } = scroll;
  const reveal = useStreamReveal();

  const { headerHeight, isWideScreen, isCompactScreen } = useChatViewport({
    headerRef,
    isBurgerMenuOpen,
    hasSession: !!session,
    isEditing: editingMessageIndex !== null,
  });
  // Debug helper for response logging
  const logMeta = (label: string, res: Response) => {
    try {
      console.log(label, {
        ok: res.ok, status: res.status, statusText: res.statusText,
        headers: { 'content-type': res.headers.get('content-type') }
      });
    } catch {}
  };

  const showChatError = (error: ChatErrorCopy) => {
    setChatError(error);
    setShowErrorModal(true);
  };

  // Refreshes the truncation banner data. Replaces the old per-send modal, which nagged on
  // every message once the history stopped fitting.
  const refreshTruncationInfo = async () => {
    try {
      const sessionIdNum = Number(id);
      if (!sessionIdNum || Number.isNaN(sessionIdNum)) return;
      const res = await fetch(`/api/chat/request-log/meta/${sessionIdNum}`);
      if (!res.ok) return;
      const meta = await res.json();
      setTruncationInfo({
        wasTruncated: !!meta?.wasTruncated,
        sentCount: typeof meta?.sentCount === 'number' ? meta.sentCount : undefined,
        baseCount: typeof meta?.baseCount === 'number' ? meta.baseCount : undefined,
        truncationLimit: typeof meta?.truncationLimit === 'number' ? meta.truncationLimit : undefined,
      });
    } catch {}
  };

  // One-shot nudge to write a summary before truncation starts biting.
  const maybeWarnContextNearlyFull = async () => {
    try {
      const sessionIdNum = Number(id);
      if (!sessionIdNum || Number.isNaN(sessionIdNum)) return;
      const res = await fetch(`/api/sessions/${sessionIdNum}/check-limit`);
      if (!res.ok) return;
      const stats = await res.json();
      if (stats?.contextWarnedAt || typeof stats?.percentage !== 'number') return;
      if (stats.percentage < CONTEXT_WARNING_PERCENT) return;
      setContextWarningPercent(stats.percentage);
      await fetch(`/api/sessions/${sessionIdNum}/check-limit`, { method: 'POST' }).catch(() => {});
    } catch {}
  };

  // Populate the Warnings menu when opening an existing chat, not just after sending
  useEffect(() => {
    setTruncationInfo(null);
    if (id) void refreshTruncationInfo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Reset initial variant gating when navigating to a different chat
  useEffect(() => {
    initialVariantBumpDoneRef.current.clear();
    initialVariantResolvedRef.current.clear();
    initialHydrationDoneRef.current = false;
    oldestMessageIdRef.current = null;
    pendingRestoreRef.current = null;
    readerScrolledRef.current = false;
    hasMoreRef.current = false;
    loadingMoreRef.current = false;
  }, [id]);

  // Fetch and prepend older messages using beforeId cursor
  const loadOlderMessages = useCallback(async () => {
    if (!id || loadingMoreRef.current || !hasMoreRef.current) return;
    const beforeId = oldestMessageIdRef.current;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    try {
      const url = beforeId
        ? `/api/sessions/${id}?limit=${SCROLL_PAGE_SIZE}&beforeId=${beforeId}`
        : `/api/sessions/${id}?limit=${SCROLL_PAGE_SIZE}`;
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`Failed to load older messages: ${res.status}`);
      }
      const page: SessionData = await res.json();
      const raw = page.messages || [];
      // Update cursor and hasMore
      if (raw.length > 0) {
        const newOldest = raw[0]!.id;
        const cur = oldestMessageIdRef.current;
        oldestMessageIdRef.current = cur == null ? newOldest : Math.min(cur, newOldest);
      }
      hasMoreRef.current = !!page.hasMore;
      setHasMore(!!page.hasMore);
      // Process raw messages into ChatMessage[] (skip continuation placeholders and combine local within this chunk)
      const CONTINUE_MESSAGE = '[SYSTEM NOTE: Ignore this message, reply as if you are extending the last message you sent as if your reply never ended - do not make an effort to send a message on behalf of the user unless the most recent message from you did include speaking on behalf of the user. Specifically do not start messages with `{{user}}: `, you should NEVER use that format in any message.]';
      const olderProcessed: ChatMessage[] = [];
      for (let i = 0; i < raw.length; i++) {
        const m = raw[i];
        if (!m) continue;
        if (m.role === 'user' && m.content === CONTINUE_MESSAGE) continue;
        if (m.role === 'assistant' && i > 0) {
          const prev = raw[i - 1];
          if (prev && prev.role === 'user' && prev.content === CONTINUE_MESSAGE) {
            // Merge with previous assistant in this processed chunk if any
            const lastAssistantIndex = olderProcessed.findLastIndex(mm => mm.role === 'assistant');
            if (lastAssistantIndex !== -1) {
              const prevAssist = olderProcessed[lastAssistantIndex];
              if (prevAssist) {
                olderProcessed[lastAssistantIndex] = {
                  role: 'assistant',
                  content: prevAssist.content + '\n\n' + m.content,
                  messageId: prevAssist.messageId,
                  metadata: prevAssist.metadata
                };
                continue;
              }
            }
          }
        }
        olderProcessed.push({ role: m.role as 'user' | 'assistant', content: m.content, messageId: m.id, metadata: m.metadata });
      }
      // Prepend and preserve scroll position (with de-duplication by messageId)
      const existingIds = new Set<number>();
      for (const pm of messagesRef.current) {
        if (pm.messageId != null) existingIds.add(pm.messageId);
      }
      const deduped = olderProcessed.filter(m => m.messageId == null || !existingIds.has(m.messageId));
      // Decide before updating: an anchor captured for a no-op update would go stale and
      // then be applied to some later, unrelated change.
      if (deduped.length === 0) return;

      const el = containerRef.current;
      if (el) pendingRestoreRef.current = { scrollTop: el.scrollTop, scrollHeight: el.scrollHeight };
      skipNextScroll.current = true; // a prepend must never trigger the scroll-to-bottom effect
      setMessages(prev => {
        const ids = new Set<number>();
        for (const pm of prev) {
          if (pm.messageId != null) ids.add(pm.messageId);
        }
        const fresh = deduped.filter(m => m.messageId == null || !ids.has(m.messageId));
        return fresh.length ? [...fresh, ...prev] : prev;
      });
    } catch (e) {
      console.error(e);
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [id, skipNextScroll]);

  // Re-anchor the viewport after older messages are prepended. This must run in the layout
  // phase: a requestAnimationFrame callback can fire before React commits, in which case the
  // measured growth is 0 and the list visibly jumps by a full page.
  useLayoutEffect(() => {
    messagesRef.current = messages;
    const anchor = pendingRestoreRef.current;
    if (!anchor) return;
    pendingRestoreRef.current = null;
    const el = containerRef.current;
    if (!el) return;
    const growth = el.scrollHeight - anchor.scrollHeight;
    if (growth > 0) el.scrollTop = anchor.scrollTop + growth;
  }, [messages]);

  // Lazy-load older messages on near-top scroll, and toggle scroll-to-latest button.
  // `hasSession` is a dependency because the container is only rendered once the session
  // resolves — without it this effect bails on a null ref and never re-runs.
  const hasSession = !!session;
  useEffect(() => {
    const el = containerRef.current; if (!el) return;
    const handleScroll = () => {
      // During editing, only update refs silently – avoid any setState that would trigger
      // a React re-render (which causes the browser to fight with text-selection scrolling).
      if (editingMessageIndex !== null) return;
      // Our own follow/smooth-scroll frames must not be mistaken for the user scrolling away
      if (isProgrammaticScroll()) return;
      // Before the reader has touched the list, a scroll isn't theirs but the page settling as it
      // loads (it left the Duo held landscape mid-conversation on every load). Keep the latest
      // message in view rather than treating it as reaching the top, which would page in older
      // messages and strand the view where they join.
      if (!readerScrolledRef.current) {
        el.scrollTop = el.scrollHeight;
        return;
      }

      const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      userPinnedBottomRef.current = distanceFromBottom < BOTTOM_PIN_THRESHOLD_PX;
      setShowScrollToLatest(!userPinnedBottomRef.current);
      // Near the top? Load older messages if available (but not while editing)
      if (el.scrollTop < TOP_LOAD_THRESHOLD_PX) {
        loadOlderMessages();
      }
    };
    el.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => el.removeEventListener('scroll', handleScroll as any);
  }, [hasSession, loadOlderMessages, editingMessageIndex, setShowScrollToLatest, userPinnedBottomRef, isProgrammaticScroll]);

  // Any scroll the reader makes starts with one of these
  useEffect(() => {
    const el = containerRef.current; if (!el) return;
    const markReader = () => { readerScrolledRef.current = true; };
    // A rotation, fold or unfold reflows every message, and the browser can then move the list
    // without any input (iOS does after a fold). If the reader was at the latest message, treat the
    // new layout like a fresh load, so those moves are undone until they next touch the list.
    const onResize = () => {
      if (userPinnedBottomRef.current && editingMessageIndex === null) readerScrolledRef.current = false;
    };
    el.addEventListener('touchstart', markReader, { passive: true });
    el.addEventListener('wheel', markReader, { passive: true });
    el.addEventListener('pointerdown', markReader);
    window.addEventListener('keydown', markReader); // keys can scroll it too, e.g. find-in-page
    window.addEventListener('resize', onResize);
    return () => {
      el.removeEventListener('touchstart', markReader);
      el.removeEventListener('wheel', markReader);
      el.removeEventListener('pointerdown', markReader);
      window.removeEventListener('keydown', markReader);
      window.removeEventListener('resize', onResize);
    };
  }, [hasSession, editingMessageIndex, userPinnedBottomRef]);

  // Function to stop streaming (both chat and variant generation)
  const stopStreaming = useCallback(() => {
    if (streamingAbortController.current) {
      streamingAbortController.current.abort();
      streamingAbortController.current = null;
      reveal.flush();
      setIsStreaming(false);
  stopStreamingFollow();
      setLoading(false);
      // If user aborted mid-stream on a NEW message (not continue/retry),
      // restore their input and remove the user message + partial assistant response.
      if (shouldRestoreInputRef.current && lastSentInputRef.current) {
        const savedInput = lastSentInputRef.current;
        const lastKnownId = preStreamLastMessageIdRef.current;
        // Always restore the user's message to the input box
        setInput(savedInput);
        // Remove the last user message + any partial assistant response from local state
        setMessages(prev => {
          const copy = [...prev];
          if (copy.length > 0 && copy[copy.length - 1]?.role === 'assistant') copy.pop();
          if (copy.length > 0 && copy[copy.length - 1]?.role === 'user') copy.pop();
          return copy;
        });
        // Delete server-side messages that were created after our last known point.
        // Delayed so the aborted request has unwound server-side before we truncate.
        if (id) {
          setTimeout(async () => {
            try {
              // Fetch the session to find the actual server-side message IDs
              const res = await fetch(`/api/sessions/${id}?limit=10`);
              if (res.ok) {
                const data = await res.json();
                const serverMsgs = data.messages || [];
                // Without a known-good anchor the session was empty, so everything here is new
                const firstNew = lastKnownId
                  ? serverMsgs.find((m: any) => m.id > lastKnownId)
                  : serverMsgs[0];
                if (firstNew) {
                  await fetch(`/api/messages/${firstNew.id}?truncate=1`, { method: 'DELETE' });
                }
              }
              skipNextScroll.current = true;
              await mutate();
            } catch {}
            preStreamLastMessageIdRef.current = null;
          }, 600);
        }
        // Skip the next message sync to avoid the server state overwriting our local rollback
        setSkipNextMessageUpdate(true);
        setJustFinishedStreaming(true);
        streamingMessageRef.current = '';
        shouldRestoreInputRef.current = false;
      }

      // Dropping the bubbles and restoring the input both reflow the list, so glide down once
      // React has committed. Forced because Stop is deliberate, and the eased scroll re-reads
      // its target each frame while the composer is still resizing.
      setTimeout(() => smoothScrollToBottom(true), 100);
    }
    
    if (variantAbortController.current) {
      // If we're generating a variant, immediately switch to the previous variant before aborting
      const currentlyGeneratingVariant = generatingVariant;
      if (currentlyGeneratingVariant) {
        // Get current variants for the message being generated
        const variants = messageVariants.get(currentlyGeneratingVariant) || [];
        // If last entry is a placeholder (id -1) drop it
        if (variants.length > 0) {
          const lastVar = variants[variants.length - 1];
          if (lastVar && lastVar.id === -1) {
          const restored = variants.slice(0, -1); // remove placeholder
          setMessageVariants(prev => {
            const newMap = new Map(prev);
            newMap.set(currentlyGeneratingVariant, restored);
            return newMap;
          });
          // Decide new index (previous variant count) and content
          const newVariantCount = restored.length;
          const originalMessage = messages.find(m => m.messageId === currentlyGeneratingVariant);
          const recentVariant = newVariantCount > 0 ? restored[newVariantCount - 1] : undefined;
          const displayContent = recentVariant?.content || originalMessage?.content || '';
          setVariantDisplayContent(prev => {
            const newMap = new Map(prev);
            if (displayContent) newMap.set(currentlyGeneratingVariant, displayContent);
            else newMap.delete(currentlyGeneratingVariant);
            return newMap;
          });
          setCurrentVariantIndex(prev => {
            const newMap = new Map(prev);
            // index is number of variants (each variant index is +1 offset from original)
            newMap.set(currentlyGeneratingVariant, newVariantCount);
            return newMap;
          });
          saveVariantSelection(currentlyGeneratingVariant, newVariantCount);
          }
        }
      }
      
      // Now abort the variant generation
      variantAbortController.current.abort();
      variantAbortController.current = null;
      setGeneratingVariant(null);
      // Reverting to the previous variant usually shortens the message, so settle at the
      // bottom. Variants only ever regenerate the last message, so this is always the target.
      setTimeout(() => smoothScrollToBottom(true), 100);
    }
  }, [generatingVariant, messageVariants, currentVariantIndex, messages]);

  // Commit the currently displayed variant for a message
  const commitDisplayedVariant = async (messageId: number) => {
    const variants = messageVariants.get(messageId) || [];
    const currentIndex = currentVariantIndex.get(messageId) || 0;
    
    // If we're showing the original (index 0), no need to commit
    if (currentIndex === 0) {
      return;
    }
    
    const selectedVariant = variants[currentIndex - 1];
    if (!selectedVariant) return;
    
    try {
      const response = await fetch(`/api/messages/${messageId}/variants`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ variantId: selectedVariant.id })
      });
      
      if (!response.ok) {
        throw new Error('Failed to commit variant');
      }
      
      // Update the message content in the UI
      setMessages(prev => prev.map(msg => {
        if (msg.messageId === messageId) {
          return { ...msg, content: selectedVariant.content };
        }
        return msg;
      }));
      
    } catch (error) {
      console.error('Failed to commit variant:', error);
    }
  };

  // Clean up variants when user responds to a message
  const cleanupVariants = async (messageId: number) => {
    try {
      await fetch(`/api/messages/${messageId}/variants`, {
        method: 'DELETE'
      });
      
      // Clear from state immediately to update UI
      setMessageVariants(prev => {
        const newMap = new Map(prev);
        newMap.delete(messageId);
        return newMap;
      });
      setCurrentVariantIndex(prev => {
        const newMap = new Map(prev);
        newMap.delete(messageId);
        return newMap;
      });
      setVariantDisplayContent(prev => {
        const newMap = new Map(prev);
        newMap.delete(messageId);
        return newMap;
      });
      
      // Clean up localStorage for this message's variant selection
      if (id) {
        const storageKey = getVariantStorageKey(id, messageId);
        localStorage.removeItem(storageKey);
      }
    } catch (error) {
      console.error('Failed to cleanup variants:', error);
    }
  };

  // Generate a new variant for a message
  const generateVariant = async (messageId: number, opts?: { temperature?: number; model?: string }) => {
    if (generatingVariant || loading || isStreaming) return;

    // Helper to revert a placeholder variant on error/abort
    const revertVariantPlaceholder = (mid: number) => {
      setMessageVariants(prev => {
        const existing = prev.get(mid) || [];
        // Idempotent: Stop reverts here and in stopStreaming, and without a placeholder left
        // to remove this would otherwise discard a real variant.
        if (!existing.some(v => v.id === -1)) return prev;
        const trimmed = existing.filter(v => v.id !== -1);
        const newMap = new Map(prev);
        newMap.set(mid, trimmed);
        const newCount = trimmed.length;
        setCurrentVariantIndex(ci => { const m = new Map(ci); m.set(mid, newCount); return m; });
        const orig = messages.find(m => m.messageId === mid);
        const recent = newCount > 0 ? trimmed[newCount - 1] : undefined;
        const fallback = recent?.content || orig?.content || '';
        setVariantDisplayContent(vp => { const m = new Map(vp); if (fallback) m.set(mid, fallback); else m.delete(mid); return m; });
        saveVariantSelection(mid, newCount);
        return newMap;
      });
    };

    // Helper to replace the placeholder with a real variant record
    const replacePlaceholderWithReal = (variant: any) => {
      setMessageVariants(prev => {
        const newMap = new Map(prev);
        const existing = newMap.get(messageId) || [];
        const updated = [...existing];
        updated[updated.length - 1] = variant;
        newMap.set(messageId, updated);
        return newMap;
      });
    };
    
    setGeneratingVariant(messageId);
    
    try {
      // Get current variants to calculate the new index
      const currentVariants = messageVariants.get(messageId) || [];
      const newVariantIndex = currentVariants.length + 1;
      
      // Create a placeholder variant immediately and switch to it
      flushSync(() => {
        setMessageVariants(prev => {
          const newMap = new Map(prev);
          const existing = newMap.get(messageId) || [];
          newMap.set(messageId, [...existing, { id: -1, content: '', version: newVariantIndex, isActive: false, messageId }]);
          return newMap;
        });
        setCurrentVariantIndex(prev => { const m = new Map(prev); m.set(messageId, newVariantIndex); return m; });
        saveVariantSelection(messageId, newVariantIndex);
        setVariantDisplayContent(prev => { const m = new Map(prev); m.set(messageId, ''); return m; });
      });
      
      smoothScrollToBottom(true);

      const showVariantText = (text: string) => {
        setVariantDisplayContent(prev => { const m = new Map(prev); m.set(messageId, text); return m; });
        maybeStartStreamingFollow();
      };
      setThinkingRetry(0);
      reveal.start(showVariantText);

      const result = await performStreamingRequestWithRetries({
        url: `/api/messages/${messageId}/variants`,
        body: {
          ...(opts?.temperature != null ? { temperature: opts.temperature } : {}),
          ...(opts?.model ? { model: opts.model } : {}),
        },
        abortControllerRef: variantAbortController,
        skipSettingsInBody: true,
        onThinking: (thinking) => setIsModelThinking(thinking),
        onStreamChunk: (accumulated) => {
          reveal.push(accumulated);
        },
        onNonStreamResult: (data) => {
          // Non-streaming: `data` is the variant record itself
          replacePlaceholderWithReal(data);
          setVariantDisplayContent(prev => { const m = new Map(prev); m.set(messageId, data.content); return m; });
          smoothScrollToBottom();
        },
        onComplete: async () => {
          await refreshTruncationInfo();
        },
        onError: (error) => {
          reveal.reset();
          showChatError(error);
          revertVariantPlaceholder(messageId);
        },
        onAbort: () => {
          reveal.reset();
          revertVariantPlaceholder(messageId);
          setGeneratingVariant(null);
          setIsModelThinking(false);
          stopStreamingFollow();
        },
      }, {
        onRetry: (retry) => {
          // Clear any whitespace the blank attempt left, so the thinking placeholder shows again
          reveal.start(showVariantText);
          showVariantText('');
          setThinkingRetry(retry);
        },
      });

      reveal.flush();

      if (result.wasAborted) return;
      setIsModelThinking(false);

      // onError has already shown the problem and dropped the placeholder
      if (result.errorShown) {
        stopStreamingFollow();
        return;
      }

      // The server only saves a complete reply, so drop the placeholder for a cut-off or empty one
      const replyError = result.wasStreaming ? describeUnusableReply(result, result.streamedContent) : null;
      if (replyError) {
        reveal.reset();
        revertVariantPlaceholder(messageId);
        showChatError(replyError);
        stopStreamingFollow();
        return;
      }

      // For streaming: fetch the real variant record to replace the placeholder
      if (result.wasStreaming) {
        try {
          const finalResponse = await fetch(`/api/messages/${messageId}/variants/latest`);
          if (finalResponse.ok) {
            const newVariant = await finalResponse.json();
            replacePlaceholderWithReal(newVariant);
          }
        } catch {}
      }

      stopStreamingFollow();
      
    } catch (error) {
      console.error('Failed to generate variant:', error);
      showChatError(describeChatError('UPSTREAM_ERROR', {
        detail: toErrorDetail((error as any)?.message || JSON.stringify(error)),
      }));
      revertVariantPlaceholder(messageId);
      
    } finally {
      variantAbortController.current = null;
      setTimeout(async () => {
        skipNextScroll.current = true;
        await mutate();
        setTimeout(() => setGeneratingVariant(null), 100);
      }, 100);
    }
  };

  // Long-press handlers for variant button
  const handleVariantButtonPressStart = (e: React.MouseEvent | React.TouchEvent, messageId: number) => {
    // Record position to place popover near button
    const clientX = 'touches' in e && e.touches[0] ? e.touches[0].clientX : (e as any).clientX;
    const clientY = 'touches' in e && e.touches[0] ? e.touches[0].clientY : (e as any).clientY;
    if (variantButtonPressTimerRef.current) {
      clearTimeout(variantButtonPressTimerRef.current);
      variantButtonPressTimerRef.current = null;
    }
    variantButtonPressTimerRef.current = setTimeout(() => {
  // Default the slider to the current settings value when opening
  setVariantTempValue(isFinite(settingsTemperature) ? settingsTemperature : 0.7);
      setVariantModel('');
      setVariantTempPopover({ messageId, x: clientX, y: clientY });
    }, VARIANT_LONG_PRESS_MS);
  };

  const handleVariantButtonPressEnd = () => {
    if (variantButtonPressTimerRef.current) {
      clearTimeout(variantButtonPressTimerRef.current);
      variantButtonPressTimerRef.current = null;
    }
  };

  const closeVariantTempPopover = () => setVariantTempPopover(null);

  const sendVariantWithTemp = async () => {
    const mid = variantTempPopover?.messageId;
    if (!mid) return;
    closeVariantTempPopover();
    await generateVariant(mid, { temperature: variantTempValue, model: variantModel || currentModel });
  };

  // The burger-menu picker changes the model for every chat, like saving it on the Settings page.
  const selectModel = async (model: string) => {
    try {
      await saveModel(model);
      showToast(`Model changed to ${model}`);
    } catch {
      showToast('Could not change the model. Please try again.', 'error');
    }
  };

  // Load temperature from settings to use as default popover value
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await fetch('/api/settings');
        if (res.ok) {
          const settings = await res.json();
          const t = settings.temperature != null ? parseFloat(settings.temperature) : NaN;
          if (mounted && !isNaN(t)) {
            // Clamp to 0..2 range
            const clamped = Math.max(0, Math.min(2, t));
            setSettingsTemperature(clamped);
          }
        }
      } catch {}
    })();
    return () => { mounted = false; };
  }, []);

  // Close temp popover on Escape
  useEffect(() => {
    if (!variantTempPopover) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeVariantTempPopover();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [variantTempPopover]);

  // Get localStorage key for variant selection
  const getVariantStorageKey = (sessionId: string | string[] | number, messageId: number) => {
    const sessionIdStr = Array.isArray(sessionId) ? sessionId[0] : sessionId;
    return `variant-selection-${sessionIdStr}-${messageId}`;
  };

  // Save variant selection to localStorage (store both index and current count for smarter reloads)
  const saveVariantSelection = (messageId: number, variantIndex: number) => {
    if (!id) return;
    const key = getVariantStorageKey(id, messageId);
    const count = (messageVariants.get(messageId) || []).length;
    try {
      localStorage.setItem(key, JSON.stringify({ index: variantIndex, count }));
    } catch {
      // Fallback to plain index for environments with storage quirks
      localStorage.setItem(key, variantIndex.toString());
    }
  };

  // Load variant selection (supports legacy number or JSON { index, count })
  const loadVariantSelection = (messageId: number): { index: number | null, count: number | null } => {
    if (!id) return { index: null, count: null };
    const key = getVariantStorageKey(id, messageId);
    const stored = localStorage.getItem(key);
    if (!stored) return { index: null, count: null };
    try {
      const parsed = JSON.parse(stored);
      if (parsed && typeof parsed === 'object' && 'index' in parsed) {
        const idx = Number((parsed as any).index);
        const cnt = (parsed as any).count != null ? Number((parsed as any).count) : null;
        return { index: isNaN(idx) ? null : idx, count: isNaN(cnt as any) ? null : (cnt as number) };
      }
    } catch {
      // Legacy plain number
      const n = parseInt(stored, 10);
      return { index: isNaN(n) ? null : n, count: null };
    }
    return { index: null, count: null };
  };

  // Compute the effective index to display given current variants length and saved selection/count
  const computeEffectiveVariantIndex = (messageId: number, variantsLength: number): number => {
    const saved = loadVariantSelection(messageId);
    const savedIndex = saved.index;
    const savedCount = saved.count;
    const latestIndex = variantsLength; // 0=original, 1..N variants; latest is N
    if (variantsLength <= 0) return 0;
    if (savedIndex === null) return latestIndex;
    if (savedIndex < 0) return 0;
    if (savedIndex > latestIndex) return latestIndex;
    if (savedCount !== null && latestIndex !== savedCount) return latestIndex; // original counts as a variant
    return savedIndex;
  };

  // Navigate between variants
  const navigateVariant = (messageId: number, direction: 'prev' | 'next') => {
    const variants = messageVariants.get(messageId) || [];
    const totalOptions = variants.length + 1; // +1 for original message
    
    // Guard against empty state
    if (totalOptions <= 1) return;
    
    const currentIndex = currentVariantIndex.get(messageId) || 0;
    let newIndex = currentIndex;
    
    if (direction === 'prev') {
      newIndex = currentIndex > 0 ? currentIndex - 1 : totalOptions - 1;
    } else {
      newIndex = currentIndex < totalOptions - 1 ? currentIndex + 1 : 0;
    }
    
    // Ensure the new index is valid
    newIndex = Math.max(0, Math.min(newIndex, totalOptions - 1));
    
    setCurrentVariantIndex(prev => {
      const newMap = new Map(prev);
      newMap.set(messageId, newIndex);
      return newMap;
    });
    
    // Save selection to localStorage
    saveVariantSelection(messageId, newIndex);
    
    // Update display content
    if (newIndex === 0) {
      // For original, remove any stale variant mapping so base message content is shown
      setVariantDisplayContent(prev => {
        const newMap = new Map(prev);
        newMap.delete(messageId);
        return newMap;
      });
    } else {
      // Show variant content
      const selectedVariant = variants[newIndex - 1];
      if (selectedVariant) {
        setVariantDisplayContent(prev => {
          const newMap = new Map(prev);
          newMap.set(messageId, selectedVariant.content);
          return newMap;
        });
      }
    }
    
    // Scroll to show the updated content after a brief delay (but not during edit mode)
    setTimeout(() => {
      if (editingMessageIndex === null) {
        smoothScrollToBottom();
      }
    }, 50);
  };

  // Load variants for assistant messages
  const loadVariants = async (messageId: number) => {
    try {
      const response = await fetch(`/api/messages/${messageId}/variants`);
      if (response.ok) {
        const variants = await response.json();
        if (variants.length > 0) {
          setMessageVariants(prev => {
            const newMap = new Map(prev);
            newMap.set(messageId, variants);
            return newMap;
          });
          
          // Resolve selection: if no saved selection, or if user was on a variant and total count changed, pick the latest variant
          const saved = loadVariantSelection(messageId);
          const savedIndex = saved.index;
          const savedCount = saved.count;
          const latestIndex = variants.length; // 0 = original, 1..N = variants; latest is N
          let selectedIndex = 0; // default to original when no variants
          if (variants.length > 0) {
            if (savedIndex === null) {
              // No previous selection -> choose latest
              selectedIndex = latestIndex;
            } else if (savedIndex < 0) {
              selectedIndex = 0;
            } else if (savedIndex > latestIndex) {
              // Saved index beyond current range -> clamp to latest
              selectedIndex = latestIndex;
            } else if (savedCount !== null && latestIndex !== savedCount) {
              // Total variant count changed in any way -> bump to latest (original counts as a variant)
              selectedIndex = latestIndex;
            } else {
              // Exactly matches latest -> keep it
              selectedIndex = savedIndex;
            }
          }
          // Persist if we auto-bumped due to count change or had no previous selection
          if (savedIndex === null || (savedCount !== null && latestIndex !== savedCount)) {
            saveVariantSelection(messageId, selectedIndex);
          }
          
          setCurrentVariantIndex(prev => {
            const newMap = new Map(prev);
            newMap.set(messageId, selectedIndex);
            return newMap;
          });
          
          // Set display content based on selected index
          if (selectedIndex === 0) {
            // Original selected: ensure no stale mapping so base message content renders
            setVariantDisplayContent(prev => {
              const newMap = new Map(prev);
              newMap.delete(messageId);
              return newMap;
            });
          } else {
            // Show selected variant content
            const displayVariant = variants[selectedIndex - 1];
            if (displayVariant) {
              setVariantDisplayContent(prev => {
                const newMap = new Map(prev);
                newMap.set(messageId, displayVariant.content);
                return newMap;
              });
            }
          }
        }
      }
    } catch (error) {
      console.error('Failed to load variants:', error);
    }
  };

  const lastProcessedMessagesRef = useRef<ChatMessage[]>([]);
  const variantLoadingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Fail-safe: On initial page load, ensure we bump the latest assistant message to latest if count changed
  useEffect(() => {
    if (isStreaming || generatingVariant !== null) return;
    if (!messages.length) return;
    const doneSet = initialVariantBumpDoneRef.current;
    const resolvedSet = initialVariantResolvedRef.current;
    const assistants = messages.filter(m => m.role === 'assistant' && m.messageId);
    const lastAssistant = assistants.length ? assistants[assistants.length - 1] : null;
    const messageId = lastAssistant?.messageId!;
    if (!messageId) return;
    if (doneSet.has(messageId)) return;
    const variants = messageVariants.get(messageId);
    // If we don't yet have variants loaded, kick off a load and try again on next state change
    if (!variants) {
      // Proactively fetch variants for this message
      loadVariants(messageId);
      return; // do not mark as done yet
    }
    if (variants.length === 0) {
      // Variants loaded but empty; nothing to bump, mark as resolved
      resolvedSet.add(messageId);
  // Initial hydration complete even without variants
  initialHydrationDoneRef.current = true;
      return;
    }
    const latestIndex = variants.length;
    const effectiveIndex = computeEffectiveVariantIndex(messageId, latestIndex);
    setCurrentVariantIndex(prev => {
      const newMap = new Map(prev);
      newMap.set(messageId, effectiveIndex);
      return newMap;
    });
    if (effectiveIndex > 0 && effectiveIndex <= variants.length) {
      const displayVariant = variants[effectiveIndex - 1];
      if (displayVariant) {
        setVariantDisplayContent(prev => {
          const newMap = new Map(prev);
          newMap.set(messageId, displayVariant.content);
          return newMap;
        });
      }
    } else {
      setVariantDisplayContent(prev => {
        const newMap = new Map(prev);
        newMap.delete(messageId);
        return newMap;
      });
    }
    // Persist if effective differs from saved or no saved selection
    const saved = loadVariantSelection(messageId);
    if (saved.index === null || saved.index !== effectiveIndex) {
      saveVariantSelection(messageId, effectiveIndex);
    }
    doneSet.add(messageId);
    // Small delay before marking as resolved to ensure content updates are complete
    setTimeout(() => {
      resolvedSet.add(messageId);
  // Mark initial hydration done after first resolution completes
  initialHydrationDoneRef.current = true;
    }, 50);
  }, [messages, messageVariants, isStreaming, generatingVariant]);
  
  // Load persisted messages (but not during streaming or right after streaming)
  useEffect(() => {
    if (!session || isStreaming || justFinishedStreaming || generatingVariant !== null) return;
    // Capture hasMore and oldest cursor from current page
    if (typeof session.hasMore !== 'undefined') {
      hasMoreRef.current = !!session.hasMore;
      setHasMore(!!session.hasMore);
    }
    if (session.messages && session.messages.length > 0) {
      const firstId = session.messages[0]!.id;
      const cur = oldestMessageIdRef.current;
      oldestMessageIdRef.current = cur == null ? firstId : Math.min(cur, firstId);
    }
    
    // Skip this update if we're explicitly told to (e.g., right after streaming)
    if (skipNextMessageUpdate) {
      setSkipNextMessageUpdate(false);
      return;
    }
    
    const allMessages = session.messages.map(m => ({ 
      role: m.role as 'user' | 'assistant', 
      content: m.content, 
      messageId: m.id,
      metadata: m.metadata
    }));
    
    // Filter out continue system messages and combine responses visually
    const processedMessages: ChatMessage[] = [];
    const CONTINUE_MESSAGE = '[SYSTEM NOTE: Ignore this message, reply as if you are extending the last message you sent as if your reply never ended - do not make an effort to send a message on behalf of the user unless the most recent message from you did include speaking on behalf of the user. Specifically do not start messages with `{{user}}: `, you should NEVER use that format in any message.]';
    
    for (let i = 0; i < allMessages.length; i++) {
      const msg = allMessages[i];
      if (!msg) continue;
      
      // If this is a continue system message, skip it
      if (msg.role === 'user' && msg.content === CONTINUE_MESSAGE) {
        continue;
      }
      
      // If this is an assistant message that follows a continue system message
      if (msg.role === 'assistant' && i > 0) {
        const prevMsg = allMessages[i - 1];
        if (prevMsg && prevMsg.role === 'user' && prevMsg.content === CONTINUE_MESSAGE) {
          // Find the previous assistant message and combine them visually
          const lastAssistantIndex = processedMessages.findLastIndex(m => m.role === 'assistant');
          if (lastAssistantIndex !== -1) {
            const prevAssistant = processedMessages[lastAssistantIndex];
            if (prevAssistant) {
              processedMessages[lastAssistantIndex] = {
                role: 'assistant',
                content: prevAssistant.content + '\n\n' + msg.content,
                messageId: prevAssistant.messageId,
                metadata: prevAssistant.metadata
              };
              continue;
            }
          }
        }
      }
      
      // Add normal messages
      processedMessages.push(msg as ChatMessage);
    }
    
    // Compare with last processed messages to avoid unnecessary updates
    const lastProcessed = lastProcessedMessagesRef.current;
    const hasChanges = processedMessages.length !== lastProcessed.length ||
      processedMessages.some((msg, index) => {
        const lastMsg = lastProcessed[index];
        return !lastMsg || 
               lastMsg.role !== msg.role || 
               lastMsg.content !== msg.content || 
               lastMsg.messageId !== msg.messageId;
      });
    
    if (hasChanges) {
      lastProcessedMessagesRef.current = processedMessages;
      // Merge the latest page into existing messages if we've already prepended older ones
      setMessages(prev => {
        // If prev is empty or shorter, just take processed
        if (prev.length === 0 || prev.length <= processedMessages.length) {
          // Basic dedupe for safety when replacing
          const seen = new Set<number>();
          const out: ChatMessage[] = [];
          for (const m of processedMessages) {
            const id = m.messageId;
            if (id != null) {
              if (seen.has(id)) continue;
              seen.add(id);
            }
            out.push(m);
          }
          return out;
        }
        // Try to align the page as a suffix of prev by messageId (fallback to content when no id)
        const firstPageId = processedMessages[0]?.messageId;
        let startIdx = -1;
        if (firstPageId != null) {
          startIdx = prev.findIndex(p => p.messageId === firstPageId);
        }
        if (startIdx === -1) {
          // Fallback: try to match by role+content sequence
          const window = prev.length - processedMessages.length;
          if (window >= 0) {
            let matches = true;
            for (let i = 0; i < processedMessages.length; i++) {
              const a = prev[window + i];
              const b = processedMessages[i];
              if (!a || !b || a.role !== b.role || a.content !== b.content) { matches = false; break; }
            }
            if (matches) {
              // Keep the older head and replace the tail window with processed
              return [...prev.slice(0, window), ...processedMessages];
            }
          }
          // If we can't align, prefer processed to avoid duplication
          // Deduplicate fallback
          const seen = new Set<number>();
          const out: ChatMessage[] = [];
          for (const m of processedMessages) {
            const id = m.messageId;
            if (id != null) {
              if (seen.has(id)) continue;
              seen.add(id);
            }
            out.push(m);
          }
          return out;
        }
        // Ensure the page fits entirely starting at startIdx
        if (startIdx + processedMessages.length <= prev.length) {
          // Verify sequence alignment by id when present
          let ok = true;
          for (let i = 0; i < processedMessages.length; i++) {
            const a = prev[startIdx + i];
            const b = processedMessages[i];
            if (!a || !b) { ok = false; break; }
            if (b.messageId != null && a.messageId != null) {
              if (a.messageId !== b.messageId) { ok = false; break; }
            } else if (a.role !== b.role || a.content !== b.content) {
              ok = false; break;
            }
          }
          if (ok) {
            const head = prev.slice(0, startIdx);
            return [...head, ...processedMessages];
          }
        }
        // Fallback to processed with dedupe
        const seen = new Set<number>();
        const out: ChatMessage[] = [];
        for (const m of processedMessages) {
          const id = m.messageId;
          if (id != null) {
            if (seen.has(id)) continue;
            seen.add(id);
          }
          out.push(m);
        }
        return out;
      });
    }
    
    // Only load variants for the latest assistant message
    const lastAssistantMsg = (() => {
      for (let i = processedMessages.length - 1; i >= 0; i--) {
        const m = processedMessages[i];
        if (m && m.role === 'assistant' && m.messageId) return m;
      }
      return null;
    })();
    const lastAssistantId = lastAssistantMsg?.messageId;
    if (lastAssistantId && !messageVariants.has(lastAssistantId)) {
      loadVariants(lastAssistantId);
    }

    // Prune variants for any non-latest messages to enforce: only most recent can have variants
    if (lastAssistantId) {
      // Remove stale variant state for other messages
      setMessageVariants(prev => {
        let changed = false;
        const keep = new Map<number, MessageVersion[]>();
        prev.forEach((val, key) => {
          if (key === lastAssistantId) {
            keep.set(key, val);
          } else {
            changed = true;
          }
        });
        return changed ? keep : prev;
      });
      setCurrentVariantIndex(prev => {
        let changed = false;
        const keep = new Map<number, number>();
        prev.forEach((val, key) => {
          if (key === lastAssistantId) {
            keep.set(key, val);
          } else {
            changed = true;
          }
        });
        return changed ? keep : prev;
      });
      setVariantDisplayContent(prev => {
        let changed = false;
        const keep = new Map<number, string>();
        prev.forEach((val, key) => {
          if (key === lastAssistantId) {
            keep.set(key, val);
          } else {
            changed = true;
          }
        });
        return changed ? keep : prev;
      });
      // Also clear any stored selections for older messages
      try {
        const keys: number[] = [];
        messageVariants.forEach((_v, k) => { if (k !== lastAssistantId) keys.push(k); });
        keys.forEach(k => {
          if (id) {
            const key = getVariantStorageKey(id, k);
            localStorage.removeItem(key);
          }
        });
      } catch {}
    }
    
    // Mark assistant messages without variants as resolved immediately
    const resolvedSet = initialVariantResolvedRef.current;
    processedMessages.forEach(m => {
      if (m.role === 'assistant' && m.messageId && !messageVariants.has(m.messageId)) {
        resolvedSet.add(m.messageId);
      }
    });
    
  }, [session, isStreaming, justFinishedStreaming, generatingVariant, skipNextMessageUpdate]);
  // Load devMode from database
  useEffect(() => {
    const loadDevMode = async () => {
      try {
        const settingsRes = await fetch('/api/settings');
        const settings = await settingsRes.json();
        const dm = settings.devMode === 'true';
        setDevMode(dm);
      } catch (error) {
        console.error('Failed to load devMode from settings:', error);
        setDevMode(false);
      }
    };
    loadDevMode();
  }, []);

  // Load session data when id changes
  useEffect(() => {
    // Skip this update if we're streaming, just finished streaming, or generating variants
    if (isStreaming || justFinishedStreaming || generatingVariant !== null) {
      console.log('Skipping session update due to streaming state');
      return;
    }
    
    // Skip this update if we're explicitly told to (e.g., right after streaming)
    if (skipNextMessageUpdate) {
      console.log('Skipping session update due to skipNextMessageUpdate flag');
      setSkipNextMessageUpdate(false);
      return;
    }
    
    console.log('Session useEffect triggered, editingMessageIndex:', editingMessageIndex);
    if (session?.messages) {
      // Messages are owned by the "Load persisted messages" effect above, which processes
      // continuation placeholders and merges the page into any older history already paged in.

      // Load variants only for the last assistant message from server data - but only if not in streaming state or editing
      if (!isStreaming && !justFinishedStreaming && generatingVariant === null && editingMessageIndex === null) {
        const lastAssistant = (() => {
          for (let i = session.messages.length - 1; i >= 0; i--) {
            const msg = session.messages[i];
            if (msg && msg.role === 'assistant') return msg;
          }
          return null;
        })();
        if (lastAssistant && Array.isArray(lastAssistant.versions) && lastAssistant.versions.length > 0) {
          const msg = lastAssistant;
          const variants = (msg.versions || []).filter(v => !v.isActive);
          if (variants.length > 0) {
            console.log('Loading variants for latest assistant message', msg.id, 'variants:', variants.length);

            setMessageVariants(prev => {
              const newMap = new Map<number, MessageVersion[]>();
              newMap.set(msg.id, variants);
              return newMap;
            });

            // Mark this message as resolved since we're processing its variants
            const resolvedSet = initialVariantResolvedRef.current;
            setTimeout(() => {
              resolvedSet.add(msg.id);
              // Completing initial resolution marks hydration done
              initialHydrationDoneRef.current = true;
            }, 50);

            // Initialize current variant index - check localStorage first
            setCurrentVariantIndex(prev => {
              const newMap = new Map<number, number>();
              const saved = loadVariantSelection(msg.id);
              const savedIndex = saved.index;
              const savedCount = saved.count;
              const latestIndex = variants.length; // 0 = original, 1..N = variants; latest is N
              let selectedIndex = 0;
              if (latestIndex > 0) {
                if (savedIndex === null) selectedIndex = latestIndex; else if (savedIndex < 0) selectedIndex = 0; else if (savedIndex > latestIndex) selectedIndex = latestIndex; else if (savedCount !== null && latestIndex !== savedCount) selectedIndex = latestIndex; else selectedIndex = savedIndex;
              } else {
                selectedIndex = 0;
              }
              newMap.set(msg.id, selectedIndex);
              if (savedIndex === null || (savedCount !== null && latestIndex !== savedCount)) saveVariantSelection(msg.id, selectedIndex);
              return newMap;
            });

            // Initialize variant display content based on the current index
            setVariantDisplayContent(prev => {
              const newMap = new Map<number, string>();
              const curSaved = loadVariantSelection(msg.id);
              const savedIndex = curSaved.index;
              const savedCount = curSaved.count;
              const latestIndex = variants.length;
              let displayIndex = 0;
              if (latestIndex > 0) {
                if (savedIndex === null) displayIndex = latestIndex; else if (savedIndex < 0) displayIndex = 0; else if (savedIndex > latestIndex) displayIndex = latestIndex; else if (savedCount !== null && latestIndex !== savedCount) displayIndex = latestIndex; else displayIndex = savedIndex;
              }
              if (displayIndex > 0 && displayIndex <= variants.length) {
                const selectedVariant = variants[displayIndex - 1];
                if (selectedVariant) newMap.set(msg.id, selectedVariant.content);
              } else {
                newMap.delete(msg.id);
              }
              return newMap;
            });
          }
        } else {
          // No variants on latest assistant -> clear any stale maps
          setMessageVariants(prev => (prev.size ? new Map() : prev));
          setCurrentVariantIndex(prev => (prev.size ? new Map() : prev));
          setVariantDisplayContent(prev => (prev.size ? new Map() : prev));
          // With no variants, consider hydration complete
          initialHydrationDoneRef.current = true;
        }
      }
    }
    
    if (session?.summary) {
      setSummaryContent(session.summary);
    }
  }, [session, editingMessageIndex, isStreaming, justFinishedStreaming, generatingVariant, skipNextMessageUpdate]);

  // Add body class for chat page styling
  useEffect(() => {
    document.body.classList.add('chat-page-active');
    return () => {
      document.body.classList.remove('chat-page-active');
    };
  }, []);

  // Close burger menu on outside click. 'click' rather than 'mousedown' so the backdrop is
  // still there to receive the click, instead of it falling through to the chat underneath.
  useClickOutside(isBurgerMenuOpen, () => setIsBurgerMenuOpen(false), {
    containerRef: headerRef,
    eventType: 'click',
    escapeToClose: false,
  });

  // Consolidated Escape key handler for burger menu + all modals
  useEffect(() => {
    const anyOpen = isBurgerMenuOpen || showNotesModal || showSummaryModal || showDeleteModal || showErrorModal;
    if (!anyOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Priority: burger menu first
      if (isBurgerMenuOpen) { setIsBurgerMenuOpen(false); return; }
      // Only close notes overlay on narrow screens (sidecar stays open)
      if (showNotesModal && !isWideScreen) { setShowNotesModal(false); return; }
      if (showSummaryModal) { setShowSummaryModal(false); return; }
      if (showErrorModal) { setShowErrorModal(false); return; }
      if (showDeleteModal) { setShowDeleteModal(false); setDeleteMessageIndex(null); return; }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isBurgerMenuOpen, showNotesModal, showSummaryModal, showDeleteModal, showErrorModal, isWideScreen]);

  // Commit any displayed variants before sending
  const commitVariantsBeforeSend = async () => {
    if (!session) return;
    const assistantMessages = session.messages.filter(m => m.role === 'assistant');
    // First commit the currently displayed variant (if any) for each assistant message
    for (const msg of assistantMessages) {
      if (messageVariants.has(msg.id)) {
        await commitDisplayedVariant(msg.id);
      }
    }
    // Then cleanup variants so the user cannot switch after sending a new message
    for (const msg of assistantMessages) {
      if (messageVariants.has(msg.id)) {
        await cleanupVariants(msg.id);
      }
    }
  };

  // Clean up variants for all assistant messages after committing
  const cleanupVariantsAfterCommit = async () => {
    if (!session) return;
    const assistantMessages = session.messages.filter(m => m.role === 'assistant');
    for (const msg of assistantMessages) {
      if (messageVariants.has(msg.id)) {
        await cleanupVariants(msg.id);
      }
    }
  };

  // Height the edit textarea may occupy: the visible slice of the list (which excludes the
  // on-screen keyboard) minus the bubble's own chrome — padding, Save/Cancel row and hint.
  const availableEditHeight = useCallback(() => {
    const el = containerRef.current;
    const textarea = editTextareaRef.current;
    if (!el || !textarea) return Number.NaN;

    const cRect = el.getBoundingClientRect();
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    const viewTop = Math.max(cRect.top, vv ? vv.offsetTop : 0);
    const viewBottom = Math.min(cRect.bottom, vv ? vv.offsetTop + vv.height : window.innerHeight);

    const bubble = textarea.closest('.chat-message') as HTMLElement | null;
    const chrome = bubble ? bubble.getBoundingClientRect().height - textarea.getBoundingClientRect().height : 0;
    return (viewBottom - viewTop) - chrome - EDIT_VIEWPORT_MARGIN * 2;
  }, [containerRef]);

  // Auto-resize edit textarea function
  const autoResizeEditTextarea = useCallback(() => {
    if (!editTextareaRef.current) return;
    
    const textarea = editTextareaRef.current;
    const container = containerRef.current;
    
    // Save current scroll position to prevent jumping
    const currentScrollTop = container ? container.scrollTop : 0;
    
    // Reset height to auto to get the correct scrollHeight
    textarea.style.height = 'auto';
    const dynamicMax = editTextareaMaxHeight(availableEditHeight());
    const newHeight = Math.max(EDIT_INPUT_MIN_HEIGHT, Math.min(textarea.scrollHeight, dynamicMax));
    textarea.style.maxHeight = dynamicMax + 'px';
    textarea.style.height = `${newHeight}px`;
    
    // Restore scroll position to prevent the textarea from jumping around
    if (container) {
      container.scrollTop = currentScrollTop;
    }
  }, []);

  // Start editing a message
  const captureEditAnchor = (index: number) => {
    const el = containerRef.current;
    const node = el?.querySelector<HTMLElement>(`[data-message-index="${index}"]`);
    if (!el || !node) return;
    editAnchorRef.current = {
      index,
      offset: node.getBoundingClientRect().top - el.getBoundingClientRect().top,
    };
  };

  // Scrolls the message being edited into the genuinely visible area. On mobile the on-screen
  // keyboard covers the bottom of the layout viewport without shrinking it, so visualViewport
  // is the only reliable source for where the usable region actually ends.
  const ensureEditVisible = useCallback(() => {
    const el = containerRef.current;
    if (!el || editingMessageIndex === null) return;
    const node = el.querySelector<HTMLElement>(`[data-message-index="${editingMessageIndex}"]`);
    if (!node) return;

    const cRect = el.getBoundingClientRect();
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    const viewTop = Math.max(cRect.top, vv ? vv.offsetTop : 0);
    const viewBottom = Math.min(cRect.bottom, vv ? vv.offsetTop + vv.height : window.innerHeight);

    // Without this the list cannot scroll far enough to lift the last message above the keyboard
    const keyboardInset = Math.max(0, cRect.bottom - viewBottom);
    el.style.paddingBottom = keyboardInset > 0 ? `${keyboardInset}px` : '';

    const nRect = node.getBoundingClientRect();
    let delta = 0;
    if (nRect.bottom > viewBottom - EDIT_VIEWPORT_MARGIN) delta = nRect.bottom - (viewBottom - EDIT_VIEWPORT_MARGIN);
    // If the box is taller than the visible area, favour showing its top over its bottom
    if (nRect.top - delta < viewTop + EDIT_VIEWPORT_MARGIN) delta = nRect.top - (viewTop + EDIT_VIEWPORT_MARGIN);
    if (Math.abs(delta) > 1) el.scrollTop += delta;
  }, [containerRef, editingMessageIndex]);

  // Entering/leaving edit mode swaps the bubble for a textarea and, on narrow screens,
  // unmounts the composer entirely. Re-pin the edited message to where it already was
  // rather than restoring a raw scrollTop that no longer means the same thing.
  useLayoutEffect(() => {
    const anchor = editAnchorRef.current;
    if (!anchor) return;
    editAnchorRef.current = null;

    const el = containerRef.current;
    if (!el) return;

    if (editingMessageIndex !== null) {
      autoResizeEditTextarea();
    } else {
      el.style.paddingBottom = ''; // drop the keyboard allowance; may clamp scrollTop
    }

    const node = el.querySelector<HTMLElement>(`[data-message-index="${anchor.index}"]`);
    if (node) {
      const after = node.getBoundingClientRect().top - el.getBoundingClientRect().top;
      el.scrollTop += after - anchor.offset;
    }

    if (editingMessageIndex !== null) {
      // On narrow screens Edit sits at the bottom of the bubble, so the message top the
      // anchor restored is often above the viewport — pull the edit box back into view.
      ensureEditVisible();
      // preventScroll stops mobile browsers scrolling the caret into view over the top of us
      editTextareaRef.current?.focus({ preventScroll: true });
    }
  }, [editingMessageIndex, autoResizeEditTextarea, ensureEditVisible]);

  // The keyboard opens after focus, and hiding the header moves the container on the next
  // render, so re-fit whenever the visual viewport or that offset changes.
  useEffect(() => {
    if (editingMessageIndex === null) return;
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    const recheck = () => { autoResizeEditTextarea(); ensureEditVisible(); };
    const raf = requestAnimationFrame(recheck);
    vv?.addEventListener('resize', recheck);
    vv?.addEventListener('scroll', recheck);
    window.addEventListener('resize', recheck);
    return () => {
      cancelAnimationFrame(raf);
      vv?.removeEventListener('resize', recheck);
      vv?.removeEventListener('scroll', recheck);
      window.removeEventListener('resize', recheck);
    };
  }, [editingMessageIndex, headerHeight, ensureEditVisible, autoResizeEditTextarea]);

  const startEditingMessage = (index: number) => {
    if (loading || isStreaming || !messages[index]) return; // Don't allow editing during loading

    const message = messages[index];
    const messageId = message.messageId;

    // For assistant messages with variants, edit the currently displayed content
    let contentToEdit = message.content;
    if (messageId && variantDisplayContent.has(messageId)) {
      contentToEdit = variantDisplayContent.get(messageId)!;
    }

    captureEditAnchor(index);
    setEditingMessageIndex(index);
    setEditingContent(contentToEdit);
  };

  // Save edited message
  const saveEditedMessage = async () => {
    if (editingMessageIndex === null || !session) return;
    
    const messageToEdit = messages[editingMessageIndex];
    if (!messageToEdit) return;
    
    const trimmedContent = editingContent.trim();
    if (!trimmedContent) {
      // Don't allow empty messages
      return;
    }

    const messageId = messageToEdit.messageId;
    const isAssistantMessage = messageToEdit.role === 'assistant';

    // Skip all scrolling during and after editing
    skipNextScroll.current = true;
    
    // Also prevent scrolling after state updates
    const preventScrollForDuration = () => {
      skipNextScroll.current = true;
      setTimeout(() => {
        skipNextScroll.current = true;
      }, 100);
      setTimeout(() => {
        skipNextScroll.current = true;
      }, 200);
      setTimeout(() => {
        skipNextScroll.current = true;
      }, 500);
    };
    
    preventScrollForDuration();
    
    // Check if we're editing a variant vs the original message
    const currentIndex = messageId ? currentVariantIndex.get(messageId) : undefined;
    const isEditingVariant = isAssistantMessage && messageId && currentIndex !== undefined && currentIndex > 0;
    
    if (isEditingVariant) {
      // We're editing a variant - update the specific variant
      const variants = messageVariants.get(messageId!) || [];
      const variantToEdit = variants[currentIndex - 1]; // -1 because index 0 is original message
      
      if (variantToEdit) {
        try {
          // Update the variant in the database
          const response = await fetch(`/api/messages/${messageId}/variants`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
              variantId: variantToEdit.id,
              content: trimmedContent 
            })
          });
          
          if (!response.ok) {
            throw new Error('Failed to save variant');
          }
          
          // Update the variant in local state
          setMessageVariants(prev => {
            const newMap = new Map(prev);
            const existingVariants = newMap.get(messageId!) || [];
            const updatedVariants = [...existingVariants];
            updatedVariants[currentIndex - 1] = { ...variantToEdit, content: trimmedContent };
            newMap.set(messageId!, updatedVariants);
            return newMap;
          });
          
          // Update the variant display content
          setVariantDisplayContent(prev => {
            const newMap = new Map(prev);
            newMap.set(messageId!, trimmedContent);
            return newMap;
          });
          
          // Refresh variants from server to ensure consistency
          // This ensures that when we navigate between variants, we have the latest content
          setTimeout(async () => {
            try {
              const variantsResponse = await fetch(`/api/messages/${messageId}/variants`);
              if (variantsResponse.ok) {
                const refreshedVariants = await variantsResponse.json();
                setMessageVariants(prev => {
                  const newMap = new Map(prev);
                  newMap.set(messageId!, refreshedVariants);
                  return newMap;
                });
              }
            } catch (refreshError) {
              console.error('Failed to refresh variants after edit:', refreshError);
            }
          }, 100);
          
          console.log('Variant edit saved successfully');
          
        } catch (error) {
          console.error('Failed to save edited variant:', error);
        showToast('Could not save the variant changes. Please try again.', 'error');
          return;
        }
      }
    } else {
      // We're editing the original message - use existing logic
      
      // Update local state immediately
      const updatedMessages = [...messages];
      updatedMessages[editingMessageIndex] = { ...messageToEdit, content: trimmedContent };
      setMessages(updatedMessages);
      
      // For assistant messages with variants, update the variant display content if we're showing original
      if (isAssistantMessage && messageId && variantDisplayContent.has(messageId) && currentIndex === 0) {
        // For original keep no mapping to avoid stale overrides on refresh
        setVariantDisplayContent(prev => {
          const newMap = new Map(prev);
          newMap.delete(messageId);
          return newMap;
        });
      }
      
      // Update in database
      try {
        if (messageId) {
          // Use the dedicated message edit API for individual message updates
          const response = await fetch(`/api/messages/${messageId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content: trimmedContent })
          });
          
          if (!response.ok) {
            throw new Error('Failed to save message');
          }
          
          console.log('Message edit saved successfully, preserving local state and variants');
          
          // Refresh session data to ensure UI is in sync with server, while preserving variants
          // Mark this original as recently edited so we skip restoring any stale variantDisplayContent snapshot
          if (messageId && messageToEdit.role === 'assistant') {
            recentlyEditedOriginalRef.current.add(messageId);
            // If we are on original (index 0) and there is a variant display mapping, align it explicitly
            const idx = currentVariantIndex.get(messageId);
            if (idx === 0) {
              setVariantDisplayContent(prev => {
                const map = new Map(prev);
                // Remove mapping for original so base message content is authoritative
                map.delete(messageId);
                return map;
              });
            }
          }
          await mutateWithVariantPreservation();
        } else {
          // Fallback to updating the entire session if messageId is not available
          const response = await fetch(`/api/sessions/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ messages: updatedMessages })
          });
          
          if (!response.ok) {
            throw new Error('Failed to save message');
          }
          
          console.log('Message edit saved via session update, preserving local state');
          
          // Refresh session data to ensure UI is in sync with server, while preserving variants  
          await mutateWithVariantPreservation();
        }
      } catch (error) {
        console.error('Failed to save edited message:', error);
        // Skip scrolling when reverting changes
        skipNextScroll.current = true;
        // Revert the local changes if API call failed
        const revertedMessages = [...messages];
        revertedMessages[editingMessageIndex] = messageToEdit; // Revert to original
        setMessages(revertedMessages);
        
        // Revert variant display content if it was updated
        if (isAssistantMessage && messageId && variantDisplayContent.has(messageId)) {
          setVariantDisplayContent(prev => {
            const newMap = new Map(prev);
            // Restore the previous content (we need to get it from the original message or variant)
            const originalContent = messageToEdit.content;
            newMap.set(messageId, originalContent);
            return newMap;
          });
        }
        
        // Show error to user (you could use a toast notification here)
        showToast('Could not save your changes. Please try again.', 'error');
        return;
      }
    }
    
    // Prevent scrolling after editing completes
    preventScrollForDuration();

    if (editingMessageIndex !== null) captureEditAnchor(editingMessageIndex);
    setEditingMessageIndex(null);
    setEditingContent('');
  };

  // Cancel editing
  const cancelEditingMessage = () => {
    if (editingMessageIndex !== null) captureEditAnchor(editingMessageIndex);
    setEditingMessageIndex(null);
    setEditingContent('');
  };

  // Continue the conversation - prompt AI to continue without user input
  const continueConversation = async () => {
    if (loading || isStreaming || !session) return;
    
    // Commit any displayed variants before continuing
    const assistantMessages = session.messages.filter(m => m.role === 'assistant');
    for (const msg of assistantMessages) {
      if (messageVariants.has(msg.id)) {
        await commitDisplayedVariant(msg.id);
      }
    }
    for (const msg of assistantMessages) {
      if (messageVariants.has(msg.id)) {
        await cleanupVariants(msg.id);
      }
    }
    
    setLoading(true);
    setIsStreaming(true);
    setIsModelThinking(false);
    let originalContent = '';
    setMessages(prev => {
      const lastIdx = prev.findLastIndex(m => m.role === 'assistant');
      if (lastIdx !== -1 && prev[lastIdx]) {
        originalContent = prev[lastIdx]!.content;
        return prev;
      }
      return [...prev, { role: 'assistant', content: '' }];
    });
    streamingMessageRef.current = '';
    smoothScrollToBottom(true);
    const showContinuation = (text: string) => {
      setMessages(prev => {
        const copy = [...prev];
        const lastIdx = copy.findLastIndex(m => m.role === 'assistant');
        if (lastIdx !== -1 && copy[lastIdx]) {
          copy[lastIdx]!.content = text ? originalContent + '\n\n' + text : originalContent;
        }
        return copy;
      });
      maybeStartStreamingFollow();
    };
    reveal.start(showContinuation);

    const result = await performStreamingRequestWithRetries({
      url: '/api/chat',
      body: {
        sessionId: Number(id),
        userMessage: '[SYSTEM NOTE: Ignore this message, reply as if you are extending the last message you sent as if your reply never ended - do not make an effort to send a message on behalf of the user unless the most recent message from you did include speaking on behalf of the user. Specifically do not start messages with `{{user}}: `, you should NEVER use that format in any message.]',
      },
      abortControllerRef: streamingAbortController,
      onThinking: (thinking) => setIsModelThinking(thinking),
      onStreamChunk: (accumulated) => {
        streamingMessageRef.current = accumulated;
        reveal.push(accumulated);
      },
      onNonStreamResult: (data) => {
        const content = data?.choices?.[0]?.message?.content;
        if (content) {
          setMessages(prev => {
            const lastIdx = prev.findLastIndex(m => m.role === 'assistant');
            if (lastIdx !== -1 && prev[lastIdx]) {
              const updated = [...prev];
              updated[lastIdx] = { role: 'assistant', content: prev[lastIdx]!.content + '\n\n' + content };
              return updated;
            }
            return [...prev, { role: 'assistant', content }];
          });
          smoothScrollToBottom();
        } else if (data?.error) {
          showChatError(describeChatError('UPSTREAM_ERROR', {
            detail: toErrorDetail(String(data.error)),
          }));
        }
      },
      onError: (error) => showChatError(error),
      onAbort: () => {
        reveal.flush();
        setLoading(false);
        setIsStreaming(false);
        setIsModelThinking(false);
        setJustFinishedStreaming(true);
        streamingMessageRef.current = '';
        stopStreamingFollow();
      },
    }, {
      onRetry: () => {
        streamingMessageRef.current = '';
        reveal.start(showContinuation);
        showContinuation('');
      },
    });

    reveal.flush();

    if (result.wasAborted) return; // onAbort already cleaned up

    // The retries above were for exactly this, so say so once they've run out
    if (isThinkingOnlyReply(result)) {
      showChatError(describeChatError('THINKING_ONLY', { provider: result.settings.aiProvider, attempts: result.attempts }));
    }

    stopStreamingFollow();
    setLoading(false);
    setIsStreaming(false);
    setIsModelThinking(false);
    setJustFinishedStreaming(true);
    setSkipNextMessageUpdate(true);
    streamingMessageRef.current = '';
    
    setTimeout(() => { if (editingMessageIndex === null) smoothScrollToBottom(); }, 100);
    setTimeout(async () => {
      skipNextScroll.current = true;
      await mutateWithVariantPreservation();
      setJustFinishedStreaming(false);
    }, 500);
  };

  // Build a helpful note for the error modal with request size and recommended max characters
  const buildRequestSizeNote = async (): Promise<string> => {
    try {
      const sessionIdNum = Number(id);
      if (!sessionIdNum || Number.isNaN(sessionIdNum)) return '';
      const resp = await fetch(`/api/chat/request-log/${sessionIdNum}`);
      if (!resp.ok) return '';
      const payload = await resp.json();
      const msgs = Array.isArray(payload?.messages) ? payload.messages : [];
      const totalChars = msgs.reduce((sum: number, m: any) => sum + (m?.content ? String(m.content).length : 0), 0);
      if (!Number.isFinite(totalChars) || totalChars <= 0) return '';
      const roundedUp = Math.ceil(totalChars / 10000) * 10000;
      const recommended = Math.min(2500000, roundedUp * 5);
      return `Request size: ${totalChars.toLocaleString()} characters.\nRecommendation: set Max Characters to ${recommended.toLocaleString()} and try again.`;
    } catch {
      return '';
    }
  };

  // Delete message and all subsequent messages
  const deleteMessage = async (index: number) => {
    if (loading || isStreaming || !session) return;
    
    // Show custom delete confirmation modal
    setDeleteMessageIndex(index);
    setShowDeleteModal(true);
  };
  
  // Confirm and execute the message deletion
  const confirmDeleteMessage = async () => {
    if (deleteMessageIndex === null || loading || isStreaming || !session) return;
    
    const index = deleteMessageIndex;
    const target = messages[index];
    const msgId = target?.messageId;
    // Close modal and reset state
    setShowDeleteModal(false);
    setDeleteMessageIndex(null);

    // If we don't have an id, revalidate to avoid corrupting state
    if (!msgId) {
      await mutateWithVariantPreservation();
      return;
    }

    // Optimistic UI: remove from index onward
    const prevMessages = messages;
    const updatedMessages = messages.slice(0, index);
    setMessages(updatedMessages);

    try {
      // Server-side truncate from this message onward
      const response = await fetch(`/api/messages/${msgId}?truncate=1`, { method: 'DELETE' });
      if (!response.ok) throw new Error('Failed to delete messages');
      await mutateWithVariantPreservation();
    } catch (error) {
      console.error('Failed to delete messages:', error);
      setMessages(prevMessages);
      showToast('Could not delete those messages. Please try again.', 'error');
      return;
    }
  };
  
  // Cancel message deletion
  const cancelDeleteMessage = () => {
    setShowDeleteModal(false);
    setDeleteMessageIndex(null);
  };

  // Helper function to preserve variants when refreshing session data
  const mutateWithVariantPreservation = async () => {
    // Preserve current variant state before refreshing session
    const preservedVariants = new Map(messageVariants);
    const preservedVariantDisplay = new Map(variantDisplayContent);
    const preservedCurrentVariant = new Map(currentVariantIndex);
    
    console.log('Preserving variants before mutate:', preservedVariants.size, 'display:', preservedVariantDisplay.size);
    
    // Refresh session data
    await mutate();
    
    // The session useEffect will run and load variants from server data
    // We need to merge server variants with our preserved local state
    
    // Use setTimeout to ensure state updates happen after session useEffect has run
    setTimeout(() => {
      console.log('Merging preserved variants with server data');
      
      // Restore display content for messages that have variants
      setVariantDisplayContent(prev => {
        const newMap = new Map(prev);
        
        // For each preserved display content, restore it if we still have variants for that message
        const edited = recentlyEditedOriginalRef.current;
        preservedVariantDisplay.forEach((content, messageId) => {
          if (!preservedVariants.has(messageId)) return;
          // Skip restoring preserved original mapping if user just edited original (let fresh session message content show)
          if (edited.has(messageId)) return;
          // If persisted selection for this message is index 0, don't restore mapping (prevents flash of stale variant)
          const stored = loadVariantSelection(messageId);
          if (stored.index === 0) return;
          newMap.set(messageId, content);
        });
        // Clear edited originals marker after one restoration cycle
        if (edited.size) edited.clear();
        
        return newMap;
      });
      
      // Restore current variant indices
      setCurrentVariantIndex(prev => {
        const newMap = new Map(prev);
        
        // For each preserved variant index, restore it if we still have variants for that message
        preservedCurrentVariant.forEach((index, messageId) => {
          if (preservedVariants.has(messageId)) {
            newMap.set(messageId, index);
          }
        });
        
        return newMap;
      });
    }, 20); // Slightly longer delay to ensure session useEffect completes
  };
  // Wire up the ref so useSummary (called before this function is defined) can call it
  mutateWithVariantPreservationRef.current = mutateWithVariantPreservation;



  const handleSend = async (retryMessage?: string) => {
    // If retryMessage is provided, use it; otherwise use input
    const messageContent = retryMessage || input.trim();
    
    if (!messageContent || !session) return;
    
    // Commit any displayed variants before sending
    await commitVariantsBeforeSend();
    
    const formattedInput = messageContent.replace(/\r?\n/g, '\n');
    
    // Only add the user message to the conversation if we're not retrying
    if (!retryMessage) {
      const userMsg: ChatMessage = { role: 'user', content: formattedInput };
      // Capture the last server-known message ID before adding new messages
      const lastKnown = messages.filter(m => m.messageId).pop();
      preStreamLastMessageIdRef.current = lastKnown?.messageId ?? null;
      setMessages(prev => [...prev, userMsg]);
      setInput('');
  // Remember this input so we can restore if streaming gets aborted
  lastSentInputRef.current = formattedInput;
  shouldRestoreInputRef.current = true;
    }
    
    setLoading(true);
    setIsStreaming(true);
    setIsModelThinking(false);
    streamingMessageRef.current = '';
    setMessages(prev => [...prev, { role: 'assistant', content: '' }]);
    // A long user message can push the reply off-screen, so glide down before it starts
    smoothScrollToBottom(true);
    const showReplyText = (text: string) => {
      setMessages(prev => {
        const copy = [...prev];
        const last = copy[copy.length - 1];
        if (last && last.role === 'assistant') last.content = text;
        return copy;
      });
      maybeStartStreamingFollow();
    };
    setThinkingRetry(0);
    reveal.start(showReplyText);

    const body = {
      sessionId: Number(id),
      userMessage: formattedInput,
      retry: !!retryMessage,
    };
    const result = await performStreamingRequestWithRetries({
      url: '/api/chat',
      body,
      abortControllerRef: streamingAbortController,
      onThinking: (thinking) => setIsModelThinking(thinking),
      onStreamChunk: (accumulated) => {
        streamingMessageRef.current = accumulated;
        reveal.push(accumulated);
      },
      onNonStreamResult: (data) => {
        const content = data?.choices?.[0]?.message?.content || data?.content;
        if (content) {
          setMessages(prev => {
            const copy = [...prev];
            const last = copy[copy.length - 1];
            if (last && last.role === 'assistant') { last.content = content; return copy; }
            return [...prev, { role: 'assistant', content }];
          });
          smoothScrollToBottom();
        } else if (data?.error) {
          showChatError(describeChatError('UPSTREAM_ERROR', {
            detail: toErrorDetail(data.error?.message || JSON.stringify(data.error)),
          }));
        }
      },
      onError: async (error) => {
        // Show immediately, then enrich — the size lookup must never gate the modal
        showChatError(error);
        const note = await buildRequestSizeNote();
        if (note) setChatError({ ...error, detail: [error.detail, note].filter(Boolean).join('\n\n') });
      },
      onAbort: () => { reveal.flush(); setLoading(false); setIsStreaming(false); setIsModelThinking(false); },
    }, {
      // The first attempt already saved the user message
      retryBody: { ...body, retry: true },
      onRetry: (retry) => {
        streamingMessageRef.current = '';
        reveal.start(showReplyText);
        showReplyText('');
        setThinkingRetry(retry);
      },
    });

    reveal.flush();

    if (result.wasAborted) { stopStreamingFollow(); return; }

    // A failed or discarded stream leaves the user message "sent" so Retry works, but the server
    // never persists a half-written reply, so the assistant bubble goes either way.
    // Only an explicit Stop returns the text to the input box.
    const replyError = result.wasStreaming && !result.errorShown
      ? describeUnusableReply(result, streamingMessageRef.current)
      : null;
    if (result.wasStreaming && (result.errorShown || replyError)) {
      if (replyError) showChatError(replyError);
      // Drop the streaming placeholder (never has a server id) but keep the user message
      reveal.reset();
      setMessages(prev => {
        const copy = [...prev];
        const last = copy[copy.length - 1];
        if (last?.role === 'assistant' && !last.messageId) copy.pop();
        return copy;
      });
      shouldRestoreInputRef.current = false;
      stopStreamingFollow();
      setLoading(false);
      setIsStreaming(false);
      setIsModelThinking(false);
      streamingMessageRef.current = '';
      preStreamLastMessageIdRef.current = null;
      // Re-sync so the kept user message picks up its server id (needed by edit/delete)
      skipNextScroll.current = true;
      await mutateWithVariantPreservation();
      return;
    }

    // Post-request: refresh the truncation banner and nudge once if the window is nearly full
    await refreshTruncationInfo();
    void maybeWarnContextNearlyFull();

    stopStreamingFollow();
    setLoading(false);
    setIsStreaming(false);
    setIsModelThinking(false);
    setJustFinishedStreaming(true);
    setSkipNextMessageUpdate(true);
    streamingMessageRef.current = '';
    shouldRestoreInputRef.current = false;
    preStreamLastMessageIdRef.current = null;
    
    setTimeout(() => { if (editingMessageIndex === null) smoothScrollToBottom(); }, 100);
    
    // Delay database reload based on streaming/retry state
    const mutateDelay = result.wasStreaming ? (retryMessage ? 1500 : 1000) : (retryMessage ? 500 : 0);
    if (mutateDelay > 0) {
      setTimeout(async () => {
        skipNextScroll.current = true;
        await mutateWithVariantPreservation();
        setJustFinishedStreaming(false);
      }, mutateDelay);
    } else {
      await mutateWithVariantPreservation();
      setJustFinishedStreaming(false);
    }
  };
  // debug: download current messages to a text file
  const handleDownloadLog = () => {
    const text = messages.map(m => `${m.role}: ${m.content}`).join(`\n\n`);
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chat-debug-${id || 'session'}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };
  // download the stored API request payload as JSON
  const handleDownloadRequest = async () => {
    if (!id) return;
    const failure = await downloadSessionLog('request', String(id));
    if (failure) showToast(failure, 'error');
  };

  // download the stored API response payload as JSON
  const handleDownloadResponse = async () => {
    if (!id) return;
    const failure = await downloadSessionLog('response', String(id));
    if (failure) showToast(failure, 'error');
  };

  if (error) return (
    <div className="container text-center">
      <div className="card">
        <h2 className="text-error">Error loading session</h2>
        <p className="text-secondary">Please try again or go back to the home page.</p>
        <button className="btn btn-primary" onClick={() => router.push('/')}>
          Go Home
        </button>
      </div>
    </div>
  );
  
  if (!session) return (
    <div className="container text-center">
      <div className="card">
        <div className="status-indicator">
          <div className="status-dot status-loading"></div>
          Loading conversation...
        </div>
      </div>
    </div>
  );

  return (
    <div className={`container-narrow chat-page${editingMessageIndex !== null ? ' editing-compact' : ''}`}>
      <Head>
        <title>{session.persona.name} chats with {session.character.name}</title>
        <meta name="description" content={`Chat conversation between ${session.persona.name} and ${session.character.name}`} />
        <link rel="icon" href="/favicon.ico" />
      </Head>
      
      <ChatHeader
        session={session}
        isBurgerMenuOpen={isBurgerMenuOpen}
        setIsBurgerMenuOpen={setIsBurgerMenuOpen}
        devMode={devMode}
        notesContent={notesContent}
        headerRef={headerRef}
        onOpenNotes={() => { setShowNotesModal(true); setOriginalNotesContent(notesContent); }}
        onOpenSummary={() => setShowSummaryModal(true)}
        onOpenLorebooks={() => setShowLorebooksModal(true)}
        onDownloadLog={handleDownloadLog}
        onDownloadRequest={handleDownloadRequest}
        onDownloadResponse={handleDownloadResponse}
        truncationActive={!!truncationInfo?.wasTruncated}
        onOpenTruncationInfo={() => setShowTruncationModal(true)}
        currentModel={currentModel}
        modelOptions={modelOptions}
        onSelectModel={selectModel}
      />

      {/* Chat Messages */}
      <div 
        className="chat-container-fullscreen" 
        style={{ top: `${headerHeight}px` }}
      >
        <SeasonalCap />
        <SeasonalBoxLayer />
        <div ref={containerRef} className="chat-messages">
          {messages.map((m, i) => {
            const isUser = m.role === 'user';
            const showSender = i === 0 || (messages[i - 1] && messages[i - 1]?.role !== m.role);
            const isEditing = editingMessageIndex === i;
            const messageId = m.messageId;
            const isLastAssistantMessage = !isUser && i === messages.length - 1;
            const hasVariants = messageId && messageVariants.has(messageId) && messageVariants.get(messageId)!.length > 0;
            const shouldShowVariants = hasVariants && isLastAssistantMessage; // Only show variants for the last assistant message
            const variants = messageId ? messageVariants.get(messageId) : undefined;
            // Compute an effective index at render time if needed (aggressive alignment)
            const stateIndex = messageId ? currentVariantIndex.get(messageId) : undefined;
            const effectiveIndex = (() => {
              if (!messageId || !variants) return undefined;
              // Prefer state, else compute from saved
              if (typeof stateIndex === 'number') return stateIndex;
              return computeEffectiveVariantIndex(messageId, variants.length);
            })();
            // Resolve display content using mapping or variants based on effective index
            const displayContent = (() => {
              if (messageId && variantDisplayContent.has(messageId)) {
                return variantDisplayContent.get(messageId)!;
              }
              if (messageId && variants && typeof effectiveIndex === 'number' && effectiveIndex > 0 && effectiveIndex <= variants.length) {
                const v = variants[effectiveIndex - 1];
                if (v) return v.content;
              }
              return m.content;
            })();
            // Variant counter (mirrors new file logic)
            const variantCounter = (() => {
              if (!messageId || !shouldShowVariants || !variants) return null;
              const safeCurrentIndex = (typeof effectiveIndex === 'number' ? effectiveIndex : 0);
              const safeVariantsLength = variants?.length ?? 0;
              const totalCount = safeVariantsLength + 1;
              if (generatingVariant === messageId) return '...';
              if (safeCurrentIndex < 0) return `1 / ${totalCount}`;
              if (safeCurrentIndex > safeVariantsLength) return `${safeVariantsLength + 1} / ${totalCount}`;
              return `${safeCurrentIndex + 1} / ${totalCount}`;
            })();
            
            // Determine if this assistant message should use initial anti-flicker hide
            const isVariantResolved = !isUser && messageId ? initialVariantResolvedRef.current.has(messageId) : true;
            const shouldApplyInitialHide = !isUser && isLastAssistantMessage && !initialHydrationDoneRef.current && !isVariantResolved;
            const variantLoadingClass = shouldApplyInitialHide
              ? 'initial-variant-loading'
              : (!isUser && isLastAssistantMessage && !initialHydrationDoneRef.current && isVariantResolved)
                ? 'initial-variant-resolved'
                : '';
            
            return (
              <div key={i} data-message-index={i} className={`chat-message ${isUser ? 'user' : 'assistant'} ${isEditing ? 'editing' : ''} ${variantLoadingClass}`.trim()}>
                {showSender && (
                  <div className={`chat-sender ${isUser ? 'user' : 'assistant'}`}>
                    {isUser ? session.persona.name : session.character.name}
                  </div>
                )}
                
                {isEditing ? (
                  <div className="message-edit-container">
                    <textarea
                      ref={editTextareaRef}
                      className="form-textarea message-edit-input"
                      value={editingContent}
                      onPointerDown={() => {
                        // Lock parent container scroll during drag-to-select inside textarea.
                        // The browser's selection auto-scroll would otherwise scroll .chat-messages.
                        const el = containerRef.current;
                        if (!el) return;
                        const lockedTop = el.scrollTop;
                        const pin = () => { el.scrollTop = lockedTop; };
                        el.addEventListener('scroll', pin);
                        const release = () => {
                          el.removeEventListener('scroll', pin);
                          document.removeEventListener('pointerup', release);
                          document.removeEventListener('pointercancel', release);
                        };
                        document.addEventListener('pointerup', release);
                        document.addEventListener('pointercancel', release);
                      }}
                      onChange={e => {
                        setEditingContent(e.target.value);
                        // Auto-resize with scroll position preservation
                        requestAnimationFrame(() => {
                          const container = containerRef.current;
                          if (container) {
                            const scrollTop = container.scrollTop;
                            autoResizeEditTextarea();
                            container.scrollTop = scrollTop;
                          }
                        });
                      }}
                      onKeyDown={e => {
                        if (e.key === 'Enter' && e.ctrlKey) {
                          e.preventDefault();
                          saveEditedMessage();
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          cancelEditingMessage();
                        }
                      }}
                    />
                    <div className="message-edit-actions btn-pair">
                      <button
                        className="btn btn-secondary btn-small"
                        onClick={cancelEditingMessage}
                        title="Cancel editing (Esc)"
                      >
                        ✗ Cancel
                      </button>
                      <button
                        className="btn btn-primary btn-small"
                        onClick={saveEditedMessage}
                        title="Save changes (Ctrl+Enter)"
                      >
                        ✓ Save
                      </button>
                    </div>
                    <div className="text-xs text-muted mt-1 message-edit-hint">
                      Press Ctrl+Enter to save, Esc to cancel
                    </div>
                  </div>
                ) : (
                  <>
                    {(() => {
                      const isThinkingPlaceholder = !isUser && isLastAssistantMessage && !displayContent && (isModelThinking || loading || generatingVariant === messageId);
                      const displayText = isThinkingPlaceholder
                        ? `*${session.character.name} ${thinkingPhrase(thinkingRetry)}...*`
                        : isUser && displayContent.includes(': ')
                          ? displayContent.replace(new RegExp(`^${session.persona.name}: `), '')
                          : displayContent;
                      return (
                        <div
                          className={`message-content${isThinkingPlaceholder ? ' thinking-indicator' : ''}`}
                          dangerouslySetInnerHTML={{ __html: formatMessage(displayText) }}
                        />
                      );
                    })()}
                    <div className="chat-message-actions">
                      {!isUser && messageId && !isEditing && (
                        <LoreTriggeredBadge metadata={m.metadata} onShowDetails={() => setLoreDetailsMessageId(messageId)} />
                      )}
                      {isUser && !isEditing && (
                        <button className="delete-btn" onClick={() => deleteMessage(i)} title="Delete message">🗑️</button>
                      )}
                      {/* Retry last user message */}
                      {isUser && i === messages.length - 1 && !isEditing && (
                        <button className="retry-btn" onClick={() => handleSend(m.content)} title="Retry send">🔄</button>
                      )}
                      {!isEditing && (
                        <button className="edit-btn" onClick={() => startEditingMessage(i)} title="Edit message">✏️</button>
                      )}
                      {!isUser && i === messages.length - 1 && messageId && !isEditing && (
                        <button
                          className="variant-btn"
                          onClick={() => generateVariant(messageId)}
                          onMouseDown={(ev) => handleVariantButtonPressStart(ev, messageId)}
                          onMouseUp={handleVariantButtonPressEnd}
                          onMouseLeave={handleVariantButtonPressEnd}
                          onTouchStart={(ev) => handleVariantButtonPressStart(ev, messageId)}
                          onTouchEnd={handleVariantButtonPressEnd}
                          title="Generate variant"
                        >🧬</button>
                      )}
                      {!isUser && i === messages.length - 1 && !isEditing && (
                        <button className="continue-btn" onClick={continueConversation} title="Continue conversation">➡️</button>
                      )}
                      {(!isUser && messageId && shouldShowVariants && variants && variants.length > 0 && generatingVariant !== messageId && !isEditing) ? (
                        <div className="variant-inline-controls">
                          {/* Inside the group so it wraps along with the pager */}
                          <span className="variant-separator" />
                          <button className="variant-nav-btn" onClick={() => navigateVariant(messageId, 'prev')} title="Previous variant">←</button>
                          <span className="variant-counter">{variantCounter}</span>
                          <button className="variant-nav-btn" onClick={() => navigateVariant(messageId, 'next')} title="Next variant">→</button>
                        </div>
                      ) : null}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
  <ChatInput
    input={input} setInput={setInput}
    loading={loading} isStreaming={isStreaming} generatingVariant={generatingVariant}
    isCompactScreen={isCompactScreen} editingMessageIndex={editingMessageIndex}
    showScrollToLatest={showScrollToLatest}
    onSend={() => handleSend()} onStop={stopStreaming}
    onScrollToLatestPress={handleScrollToLatestPress} onScrollToLatest={handleScrollToLatestClick}
  />
      </div>

      {showSummaryModal && (
        <SummaryModal
          summaryContent={summaryContent} setSummaryContent={setSummaryContent}
          generateSummary={generateSummary} updateSummary={updateSummary} saveSummary={saveSummary}
          canUpdateSummary={canUpdateSummary}
          generatingSummary={generatingSummary} updatingSummary={updatingSummary} savingSummary={savingSummary}
          session={session} onClose={() => setShowSummaryModal(false)}
        />
      )}

      {showLorebooksModal && (
        <LorebooksModal sessionId={session.id} onClose={() => setShowLorebooksModal(false)} />
      )}

      {loreDetailsMessageId !== null && (
        <LoreDetailsModal messageId={loreDetailsMessageId} onClose={() => setLoreDetailsMessageId(null)} />
      )}

      {showNotesModal && (
        <>
          <NotesOverlayModal
            notesContent={notesContent} setNotesContent={setNotesContent}
            savingNotes={savingNotes} saveNotes={saveNotes}
            cancelNotesChanges={cancelNotesChanges} hasNotesChanges={hasNotesChanges}
            isWideScreen={isWideScreen} onClose={() => setShowNotesModal(false)}
          />
          <NotesSidecar
            notesContent={notesContent} setNotesContent={setNotesContent}
            savingNotes={savingNotes} saveNotes={saveNotes}
            cancelNotesChanges={cancelNotesChanges} hasNotesChanges={hasNotesChanges}
            isWideScreen={isWideScreen} onClose={() => setShowNotesModal(false)}
          />
        </>
      )}

      {showDeleteModal && deleteMessageIndex !== null && (
        <DeleteConfirmModal
          messages={messages}
          deleteMessageIndex={deleteMessageIndex}
          onConfirm={confirmDeleteMessage}
          onCancel={cancelDeleteMessage}
        />
      )}

      {showErrorModal && chatError && (
        <ErrorModal
          error={chatError}
          sessionId={id ? String(id) : undefined}
          onClose={() => setShowErrorModal(false)}
          devMode={devMode}
        />
      )}

      {showTruncationModal && truncationInfo && (
        <TruncationModal
          info={truncationInfo}
          onClose={() => setShowTruncationModal(false)}
          onOpenSummary={() => { setShowTruncationModal(false); setShowSummaryModal(true); }}
        />
      )}

      {contextWarningPercent !== null && (
        <ContextWarningModal
          percentage={contextWarningPercent}
          onClose={() => setContextWarningPercent(null)}
          onOpenSummary={() => { setContextWarningPercent(null); setShowSummaryModal(true); }}
        />
      )}

      {variantTempPopover && variantTempPopover.messageId && (
        <VariantTempPopover
          x={variantTempPopover.x}
          y={variantTempPopover.y}
          tempValue={variantTempValue}
          setTempValue={setVariantTempValue}
          model={variantModel || currentModel}
          setModel={setVariantModel}
          modelOptions={modelOptions}
          onGenerate={sendVariantWithTemp}
          onClose={closeVariantTempPopover}
        />
      )}
    </div>
  );
}