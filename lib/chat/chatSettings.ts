import {
  DEFAULT_TEMPERATURE, DEFAULT_MAX_TOKENS, MAX_TOKENS_MIN, MAX_TOKENS_MAX,
  DEFAULT_API_FAILURE_TIMEOUT, clampApiFailureTimeout,
} from '../aiProvider';
import type { AIProvider } from '../../types/models';

export { DEFAULT_API_FAILURE_TIMEOUT };

/** Parsed chat settings from the /api/settings endpoint. */
export interface ChatSettings {
  stream: boolean;
  defaultPromptId: number | undefined;
  temperature: number;
  maxTokens: number;
  apiFailureTimeout: number;
  aiProvider: AIProvider;
  /** Automatic retries when a reply comes back as reasoning with no text. */
  thinkingOnlyRetries: number;
}

export const DEFAULT_THINKING_ONLY_RETRIES = 3;
export const THINKING_ONLY_RETRIES_MAX = 5;

/** Clamp the thinking-only retry count to [0, THINKING_ONLY_RETRIES_MAX]; 0 turns retries off. */
export function clampThinkingOnlyRetries(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_THINKING_ONLY_RETRIES;
  return Math.max(0, Math.min(THINKING_ONLY_RETRIES_MAX, Math.round(n)));
}

/** Human-readable display names for AI providers. */
export const PROVIDER_DISPLAY_NAMES: Record<AIProvider, string> = {
  deepseek: 'DeepSeek',
  openai: 'OpenAI',
  openrouter: 'OpenRouter',
  custom: 'Custom',
};

/** Fetches and parses AI-related settings from the database. */
export async function fetchChatSettings(): Promise<ChatSettings> {
  const res = await fetch('/api/settings');
  const s = await res.json();
  return {
    stream: s.stream === undefined ? true : s.stream === 'true',
    defaultPromptId: s.defaultPromptId ? Number(s.defaultPromptId) : undefined,
    temperature: s.temperature ? parseFloat(s.temperature) : DEFAULT_TEMPERATURE,
    maxTokens: s.maxTokens ? Math.max(MAX_TOKENS_MIN, Math.min(MAX_TOKENS_MAX, parseInt(s.maxTokens))) : DEFAULT_MAX_TOKENS,
    apiFailureTimeout: s.apiFailureTimeout ? clampApiFailureTimeout(parseInt(s.apiFailureTimeout)) : DEFAULT_API_FAILURE_TIMEOUT,
    aiProvider: (s.aiProvider as AIProvider) || 'deepseek',
    thinkingOnlyRetries: clampThinkingOnlyRetries(parseInt(s.thinkingOnlyRetries ?? '', 10)),
  };
}
