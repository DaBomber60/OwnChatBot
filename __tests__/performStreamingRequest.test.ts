/**
 * @jest-environment node
 *
 * Tests for performStreamingRequest in lib/chat/streamSSE.ts — specifically how it
 * distinguishes a stall timeout from a user-initiated stop, since the two must lead
 * to opposite UI behaviour (message stays sent vs. reverts to the input box).
 */

// Small timeouts so the stall timers fire quickly under real timers.
jest.mock('../lib/aiProvider', () => ({
  DEFAULT_TEMPERATURE: 0.7,
  DEFAULT_MAX_TOKENS: 4096,
  MAX_TOKENS_MIN: 256,
  MAX_TOKENS_MAX: 256000,
  DEFAULT_API_FAILURE_TIMEOUT: 20,
  STREAM_TIMEOUT_MULTIPLIER: 2,
  clampApiFailureTimeout: (n: number) => n,
  failureTimeoutMs: (_seconds: number, streaming: boolean) => (streaming ? 120 : 40),
}));

import {
  performStreamingRequest, performStreamingRequestWithRetries, describeUnusableReply,
  type StreamingRequestResult,
} from '../lib/chat/streamSSE';
import type { ChatSettings } from '../lib/chat/chatSettings';

const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; jest.restoreAllMocks(); });
beforeEach(() => { jest.spyOn(console, 'warn').mockImplementation(() => {}); });

const settings: ChatSettings = {
  stream: true,
  defaultPromptId: undefined,
  temperature: 0.7,
  maxTokens: 4096,
  apiFailureTimeout: 20,
  aiProvider: 'deepseek',
  thinkingOnlyRetries: 0,
};

const encoder = new TextEncoder();
const frame = (content: string) => encoder.encode(`data: ${JSON.stringify({ content })}\n\n`);

/**
 * Stub fetch with an SSE response driven by `script`.
 * `wireAbort` mirrors real fetch behaviour, where aborting errors the body stream.
 */
function stubSSE(
  script: (controller: ReadableStreamDefaultController<Uint8Array>, signal: AbortSignal) => void,
  wireAbort = true,
) {
  global.fetch = jest.fn(async (_url: any, init: any) => {
    const signal: AbortSignal = init.signal;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        if (wireAbort) {
          signal.addEventListener('abort', () => {
            const err: any = new Error('The operation was aborted.');
            err.name = 'AbortError';
            try { controller.error(err); } catch {}
          });
        }
        script(controller, signal);
      },
    });
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  }) as any;
}

function baseOpts(over: Record<string, any> = {}) {
  return {
    url: '/api/chat',
    body: {},
    abortControllerRef: { current: null as AbortController | null },
    chatSettings: settings,
    onStreamChunk: () => {},
    onNonStreamResult: () => {},
    onError: () => {},
    ...over,
  } as any;
}

describe('performStreamingRequest — stall timeout', () => {
  it('reports timedOut (not aborted) when no content ever arrives', async () => {
    stubSSE(() => { /* silence */ });
    const onError = jest.fn();
    const onAbort = jest.fn();

    const result = await performStreamingRequest(baseOpts({ onError, onAbort }));

    expect(result.timedOut).toBe(true);
    expect(result.wasAborted).toBe(false);
    expect(result.errorShown).toBe(true);
    expect(onAbort).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0][0].code).toBe('UPSTREAM_DOWN');
    expect(onError.mock.calls[0][0].title).toContain('DeepSeek');
  });

  it('reports a stalled stream when content started then stopped', async () => {
    stubSSE((controller) => { controller.enqueue(frame('partial reply')); });
    const onError = jest.fn();

    const result = await performStreamingRequest(baseOpts({ onError }));

    expect(result.timedOut).toBe(true);
    expect(result.wasAborted).toBe(false);
    expect(onError.mock.calls[0][0].code).toBe('UPSTREAM_STALLED');
  });

  it('still reports a timeout when the stream closes cleanly as the timer fires', async () => {
    // No abort wiring: the body ends normally just after the stall timer trips
    stubSSE((controller) => {
      setTimeout(() => { try { controller.close(); } catch {} }, 80);
    }, false);
    const onError = jest.fn();

    const result = await performStreamingRequest(baseOpts({ onError }));

    expect(result.timedOut).toBe(true);
    expect(result.errorShown).toBe(true);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('awaits onError so the caller never resolves before the message is reported', async () => {
    stubSSE(() => {});
    let reported = false;
    const onError = jest.fn(async () => {
      await new Promise(r => setTimeout(r, 20));
      reported = true;
    });

    await performStreamingRequest(baseOpts({ onError }));
    expect(reported).toBe(true);
  });

  it('does not time out while content keeps arriving', async () => {
    stubSSE((controller) => {
      let sent = 0;
      const tick = setInterval(() => {
        sent++;
        controller.enqueue(frame(`chunk${sent} `));
        if (sent === 4) { clearInterval(tick); controller.enqueue(encoder.encode('data: [DONE]\n\n')); }
      }, 40);
    });
    const onError = jest.fn();

    const result = await performStreamingRequest(baseOpts({ onError }));

    expect(result.timedOut).toBe(false);
    expect(result.errorShown).toBe(false);
    expect(onError).not.toHaveBeenCalled();
    expect(result.streamedContent).toBe('chunk1 chunk2 chunk3 chunk4 ');
  });
});

describe('performStreamingRequest — thinking detection', () => {
  const thinkingFrame = (thinking: boolean) =>
    encoder.encode(`data: ${JSON.stringify({ thinking })}\n\n`);

  it('records that the model reasoned even when it never replies', async () => {
    // The reported failure: reasoning streamed, zero content frames, clean [DONE].
    stubSSE((controller) => {
      controller.enqueue(thinkingFrame(true));
      controller.enqueue(thinkingFrame(false));
      controller.enqueue(encoder.encode('data: [DONE]\n\n'));
    }, false);
    const onThinking = jest.fn();

    const result = await performStreamingRequest(baseOpts({ onThinking }));

    expect(result.sawThinking).toBe(true);
    expect(result.streamedContent).toBe('');
    expect(result.errorShown).toBe(false);
    expect(onThinking).toHaveBeenCalledWith(true);
    expect(onThinking).toHaveBeenCalledWith(false);
  });

  it('stays false when the model never reasons', async () => {
    stubSSE((controller) => {
      controller.enqueue(frame('hello'));
      controller.enqueue(encoder.encode('data: [DONE]\n\n'));
    }, false);

    const result = await performStreamingRequest(baseOpts());

    expect(result.sawThinking).toBe(false);
    expect(result.thinkingMs).toBe(0);
    expect(result.streamedContent).toBe('hello');
  });

  it('measures thinking time even when the stream dies mid-thought', async () => {
    stubSSE((controller) => {
      controller.enqueue(thinkingFrame(true));
      setTimeout(() => { try { controller.close(); } catch {} }, 60);
    }, false);

    const result = await performStreamingRequest(baseOpts());

    expect(result.sawThinking).toBe(true);
    expect(result.thinkingMs).toBeGreaterThan(0);
  });

  it('keeps waiting through a long think while thinking frames keep arriving', async () => {
    // Reasoning outlasts both stall windows; the server's repeated frames keep it alive.
    stubSSE((controller) => {
      let beats = 0;
      const tick = setInterval(() => {
        beats++;
        controller.enqueue(thinkingFrame(true));
        if (beats === 6) {
          clearInterval(tick);
          controller.enqueue(frame('the reply'));
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        }
      }, 30);
    });
    const onError = jest.fn();

    const result = await performStreamingRequest(baseOpts({ onError }));

    expect(result.timedOut).toBe(false);
    expect(onError).not.toHaveBeenCalled();
    expect(result.streamedContent).toBe('the reply');
  });

  it('reports reasoning that stops arriving as a stalled think, not an unreachable API', async () => {
    stubSSE((controller) => { controller.enqueue(thinkingFrame(true)); });
    const onError = jest.fn();

    const result = await performStreamingRequest(baseOpts({ onError }));

    expect(result.timedOut).toBe(true);
    expect(onError.mock.calls[0][0].code).toBe('THINKING_STALLED');
  });
});

describe('describeUnusableReply', () => {
  const finished = (over: Partial<StreamingRequestResult> = {}): StreamingRequestResult => ({
    settings, streamedContent: '', wasStreaming: true, wasAborted: false, timedOut: false,
    errorShown: false, sawThinking: false, thinkingMs: 0, ...over,
  });

  it('flags reasoning with no reply, and a blank reply, but accepts visible text', () => {
    expect(describeUnusableReply(finished({ sawThinking: true }), '')?.code).toBe('THINKING_ONLY');
    expect(describeUnusableReply(finished(), ' \n ')?.code).toBe('EMPTY_RESPONSE');
    expect(describeUnusableReply(finished({ sawThinking: true }), 'Hello')).toBeNull();
  });

  it('tells a reply cut off by the token cap from reasoning that used the whole budget', () => {
    expect(describeUnusableReply(finished({ discardedReason: 'max_tokens' }), 'cut off mid-')?.code).toBe('MAX_TOKENS');
    expect(describeUnusableReply(finished({ discardedReason: 'max_tokens', sawThinking: true }), '')?.code).toBe('THINKING_TRUNCATED');
  });
});

describe('performStreamingRequestWithRetries', () => {
  type Script = (controller: ReadableStreamDefaultController<Uint8Array>) => void;
  const thinkingOnly: Script = (c) => {
    c.enqueue(encoder.encode('data: {"thinking":true}\n\n'));
    c.enqueue(encoder.encode('data: [DONE]\n\n'));
    c.close();
  };
  const withRetries = (n: number, over: Partial<ChatSettings> = {}) => ({ ...settings, thinkingOnlyRetries: n, ...over });

  /** Answers each request with the next script (repeating the last), recording the request bodies. */
  function stubAttempts(...scripts: Script[]) {
    const bodies: Array<{ retry?: boolean }> = [];
    global.fetch = jest.fn(async (_url: unknown, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      const script = scripts[Math.min(bodies.length - 1, scripts.length - 1)]!;
      return new Response(new ReadableStream<Uint8Array>({ start: script }), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    }) as unknown as typeof fetch;
    return bodies;
  }

  it('asks again with a fresh request until a reasoning-only reply becomes a real one', async () => {
    const bodies = stubAttempts(thinkingOnly, thinkingOnly, (c) => {
      c.enqueue(frame('Finally.'));
      c.enqueue(encoder.encode('data: [DONE]\n\n'));
      c.close();
    });
    const onRetry = jest.fn();
    const onError = jest.fn();

    const result = await performStreamingRequestWithRetries(
      baseOpts({ body: { userMessage: 'hi' }, chatSettings: withRetries(3), onError }),
      { retryBody: { userMessage: 'hi', retry: true }, onRetry },
    );

    expect(result.streamedContent).toBe('Finally.');
    expect(result.attempts).toBe(3);
    expect(onRetry.mock.calls).toEqual([[1], [2]]);
    expect(bodies.map(b => b.retry)).toEqual([undefined, true, true]);
    expect(onError).not.toHaveBeenCalled();
  });

  it('gives up after the configured retries and counts every attempt in the error', async () => {
    stubAttempts(thinkingOnly);

    const result = await performStreamingRequestWithRetries(baseOpts({ chatSettings: withRetries(3) }));

    expect(global.fetch).toHaveBeenCalledTimes(4);
    expect(result.attempts).toBe(4);
    const error = describeUnusableReply(result, result.streamedContent);
    expect(error?.code).toBe('THINKING_ONLY');
    expect(error?.title).toContain('4 times');
  });

  it('leaves a reply that never reasoned alone', async () => {
    stubAttempts((c) => { c.enqueue(encoder.encode('data: [DONE]\n\n')); c.close(); });

    const result = await performStreamingRequestWithRetries(baseOpts({ chatSettings: withRetries(3) }));

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(result.attempts).toBe(1);
  });

  it('retries a non-streamed reasoning-only reply, which the server reports as an error', async () => {
    global.fetch = jest.fn(async () => new Response(
      JSON.stringify({ error: 'The model returned reasoning but no reply', code: 'UPSTREAM_THINKING_ONLY' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    )) as unknown as typeof fetch;
    const onError = jest.fn();

    const result = await performStreamingRequestWithRetries(baseOpts({ chatSettings: withRetries(2, { stream: false }), onError }));

    expect(global.fetch).toHaveBeenCalledTimes(3);
    expect(result.attempts).toBe(3);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0][0].code).toBe('THINKING_ONLY');
    expect(onError.mock.calls[0][0].title).toContain('3 times');
  });
});

describe('performStreamingRequest — discarded replies', () => {
  it('surfaces the server discard notice without treating it as content', async () => {
    stubSSE((controller) => {
      controller.enqueue(frame('cut off mid-'));
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ status: 'discarded', reason: 'max_tokens' })}\n\n`));
      controller.enqueue(encoder.encode('data: [DONE]\n\n'));
    }, false);
    const onError = jest.fn();

    const result = await performStreamingRequest(baseOpts({ onError }));

    expect(result.discardedReason).toBe('max_tokens');
    expect(result.streamedContent).toBe('cut off mid-');
    expect(onError).not.toHaveBeenCalled();
  });

  it('is undefined for a normal completion', async () => {
    stubSSE((controller) => {
      controller.enqueue(frame('all good'));
      controller.enqueue(encoder.encode('data: [DONE]\n\n'));
    }, false);

    const result = await performStreamingRequest(baseOpts());

    expect(result.discardedReason).toBeUndefined();
  });
});

describe('performStreamingRequest — user stop', () => {
  it('reports wasAborted (not timedOut) and shows no error', async () => {
    const ref = { current: null as AbortController | null };
    stubSSE((controller) => {
      controller.enqueue(frame('hello'));
      // Simulate the user pressing Stop shortly after content starts
      setTimeout(() => ref.current?.abort(), 20);
    });
    const onError = jest.fn();
    const onAbort = jest.fn();

    const result = await performStreamingRequest(baseOpts({ abortControllerRef: ref, onError, onAbort }));

    expect(result.wasAborted).toBe(true);
    expect(result.timedOut).toBe(false);
    expect(result.errorShown).toBe(false);
    expect(onAbort).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it('exposes the controller synchronously, before any await', async () => {
    // The Stop button is on screen from the moment the send starts, so the ref has to be
    // populated before the settings fetch, not after it.
    const ref = { current: null as AbortController | null };
    stubSSE((controller) => {
      controller.enqueue(frame('hi'));
      controller.enqueue(encoder.encode('data: [DONE]\n\n'));
    }, false);

    const pending = performStreamingRequest(baseOpts({ abortControllerRef: ref }));
    expect(ref.current).toBeInstanceOf(AbortController);
    await pending;
  });

  it('treats a stop before the first byte as an abort, not an error', async () => {
    const ref = { current: null as AbortController | null };
    global.fetch = jest.fn((_url: any, init: any) => new Promise((_resolve, reject) => {
      const signal: AbortSignal = init.signal;
      signal.addEventListener('abort', () => {
        const err: any = new Error('The operation was aborted.');
        err.name = 'AbortError';
        reject(err);
      });
      setTimeout(() => ref.current?.abort(), 20);
    })) as any;
    const onError = jest.fn();
    const onAbort = jest.fn();

    const result = await performStreamingRequest(baseOpts({ abortControllerRef: ref, onError, onAbort }));

    expect(result.wasAborted).toBe(true);
    expect(result.errorShown).toBe(false);
    expect(onError).not.toHaveBeenCalled();
    expect(onAbort).toHaveBeenCalledTimes(1);
  });

  it('still reports a timeout when non-streaming exceeds its deadline', async () => {
    const ref = { current: null as AbortController | null };
    global.fetch = jest.fn((_url: any, init: any) => new Promise((_resolve, reject) => {
      const signal: AbortSignal = init.signal;
      signal.addEventListener('abort', () => {
        const err: any = new Error('The operation was aborted.');
        err.name = 'AbortError';
        reject(err);
      });
    })) as any;
    const onError = jest.fn();

    const result = await performStreamingRequest(baseOpts({
      abortControllerRef: ref,
      onError,
      chatSettings: { ...settings, stream: false, apiFailureTimeout: 5 },
    }));

    expect(result.timedOut).toBe(true);
    expect(result.wasAborted).toBe(false);
    expect(onError.mock.calls[0][0].code).toBe('UPSTREAM_DOWN');
  }, 10000);
});
