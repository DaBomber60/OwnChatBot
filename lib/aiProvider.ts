// Centralized AI provider configuration helper.
// Reads settings from the database and returns resolved endpoint + model.
// Keys used (all optional except apiKey):
//  - apiKey:        string (required for any provider)
//  - aiProvider:    'deepseek' | 'openai' | 'openrouter' | 'custom'
//  - apiBaseUrl:    string (only for custom) – full URL to chat completions endpoint
//  - modelName:     string (optional override for model for any provider)
//
// NOTE: The existing schema is flexible (z.record) so no migration needed.
import prisma from './prisma';
import { replacePlaceholders } from './systemPrompt';
import {
  DEFAULT_LORE_LIMIT, LORE_LIMIT_MIN, LORE_LIMIT_MAX,
  DEFAULT_LORE_KEEP_ACTIVE_TURNS, LORE_KEEP_ACTIVE_MIN, LORE_KEEP_ACTIVE_MAX,
} from './lorebook/constants';

import type { AIProvider } from '../types/models';
export type { AIProvider };

export interface AIConfig {
  apiKey: string;
  provider: AIProvider;
  url: string;            // Fully-qualified chat completions endpoint
  model: string;          // Model name sent upstream
  tokenFieldOverride?: string; // User override for max token field name
  enableTemperature?: boolean; // User toggle for including temperature param
  // Batched settings — fetched in the same query to avoid extra DB round-trips
  temperature: number;        // Default 0.7
  maxTokens: number;          // Default 4096, clamped [256, 8192]
  truncationLimit: number;    // Default 400000, clamped [30000, 400000]
  summaryPrompt: string;      // Default long prompt
  apiFailureTimeout: number;  // Seconds of inactivity before giving up. Default 20, clamped [5, 240]
  // Lorebook settings
  loreLimit: number;          // Default 20000 chars, clamped [0, 50000]
  loreKeepActiveTurns: number; // Default 5 replies, clamped [0, 20]
  // DeepSeek thinking/reasoning mode
  deepseekThinking: 'disabled' | 'enabled';  // Default 'disabled'
  deepseekReasoningEffort: 'high' | 'max';   // Default 'high' (only used when thinking is enabled)
  deepseekThinkingGuidance: string;          // Guidance text appended to first user message when thinking is enabled
}

export const DEFAULT_FALLBACK_URL = 'https://api.deepseek.com/chat/completions';

interface RawSettingsMap { [k: string]: string | undefined }

// Default presets (OpenAI-compatible response schema assumption)
const PRESET_CONFIG: Record<Exclude<AIProvider, 'custom'>, { url: string; model: string; }> = {
  deepseek: { url: 'https://api.deepseek.com/chat/completions', model: 'deepseek-v4-flash' },
  openai: { url: 'https://api.openai.com/v1/chat/completions', model: 'gpt-5-mini' },
  openrouter: { url: 'https://openrouter.ai/api/v1/chat/completions', model: 'openrouter/auto' }
};

/** Settings key holding each provider's API key. */
export const PROVIDER_KEY_SETTING: Record<AIProvider, string> = {
  deepseek: 'apiKey_deepseek',
  openai: 'apiKey_openai',
  openrouter: 'apiKey_openrouter',
  custom: 'apiKey_custom',
};

/** Providers exposing a model catalogue the settings dropdown can be prefilled from. */
export const MODEL_LIST_PROVIDERS = ['deepseek', 'openai'] as const;
export type ModelListProvider = typeof MODEL_LIST_PROVIDERS[number];

export const PROVIDER_MODELS_URL: Record<ModelListProvider, string> = {
  deepseek: 'https://api.deepseek.com/models',
  openai: 'https://api.openai.com/v1/models',
};

export function isModelListProvider(value: string): value is ModelListProvider {
  return (MODEL_LIST_PROVIDERS as readonly string[]).includes(value);
}

// OpenAI dates its snapshots as `-2025-04-14` or in the older `-0613` / `-1106` form.
const OPENAI_DATED_SNAPSHOT = /-(?:\d{4}-\d{2}-\d{2}|\d{4})(?=-|$)/;

/** OpenAI returns its entire catalogue, so keep only the undated gpt-* entries. */
export function filterProviderModels(provider: ModelListProvider, ids: string[]): string[] {
  const kept = provider === 'openai'
    ? ids.filter(id => id.includes('gpt') && !OPENAI_DATED_SNAPSHOT.test(id))
    : ids;
  return Array.from(new Set(kept)).sort();
}

/**
 * The model requested when no per-call model is given: the saved override, else the provider's
 * preset. Empty for a custom provider with no model name, which has no preset.
 */
export function configuredModelName(provider: AIProvider, modelName: string | undefined): string {
  const saved = modelName?.trim();
  if (saved) return saved;
  return provider === 'custom' ? '' : PRESET_CONFIG[provider]?.model ?? '';
}

export async function getAIConfig(): Promise<AIConfig | { error: string; code: string }> {
  // Pull ALL relevant settings in a single query — includes AI provider config
  // plus temperature, maxTokens, maxCharacters, summaryPrompt, and lore settings to avoid extra round-trips.
  const rows = await prisma.setting.findMany({
    where: { key: { in: [
      'apiKey', // legacy / fallback
      'apiKey_deepseek',
      'apiKey_openai',
      'apiKey_openrouter',
      'apiKey_custom',
      'aiProvider', 'apiBaseUrl', 'modelName',
      'modelEnableTemperature', 'maxTokenFieldName',
      // DeepSeek thinking/reasoning mode
      'deepseekThinking', 'deepseekReasoningEffort', 'deepseekThinkingGuidance',
      // Batched settings (previously separate queries)
      'temperature', 'maxTokens', 'maxCharacters', 'summaryPrompt', 'apiFailureTimeout',
      // Lorebook settings
      'loreLimit', 'loreKeepActiveTurns'
    ] } }
  });
  const map: RawSettingsMap = {};
  for (const r of rows) map[r.key] = r.value;

  const provider = (map.aiProvider as AIProvider) || 'deepseek';

  // Determine provider-specific key name precedence
  const providerKeyName = PROVIDER_KEY_SETTING[provider] || 'apiKey';

  const apiKey = map[providerKeyName] || map.apiKey || '';
  if (!apiKey) return { error: 'API key not configured for selected provider', code: 'NO_API_KEY' };

  if (provider !== 'custom' && !PRESET_CONFIG[provider]) {
    return { error: `Unknown provider: ${provider}`, code: 'UNKNOWN_PROVIDER' };
  }

  let url: string;
  let model: string;

  if (provider === 'custom') {
    url = (map.apiBaseUrl || '').trim();
    if (!url) {
      return { error: 'Custom provider selected but apiBaseUrl is empty', code: 'MISSING_CUSTOM_URL' };
    }
    model = (map.modelName || 'model-name-here').trim();
  } else {
    url = PRESET_CONFIG[provider].url;
    model = configuredModelName(provider, map.modelName);
  }

  const enableTemperature = map.modelEnableTemperature === undefined
    ? true
    : map.modelEnableTemperature === 'true';
  const tokenFieldOverride = (map.maxTokenFieldName || '').trim() || undefined;

  // Parse batched settings from the same query
  const temperature = map.temperature ? parseFloat(map.temperature) : NaN;
  const maxTokensRaw = map.maxTokens ? parseInt(map.maxTokens, 10) : NaN;
  const maxCharsRaw = map.maxCharacters ? parseInt(map.maxCharacters, 10) : NaN;

  // DeepSeek thinking/reasoning settings
  const deepseekThinking = (map.deepseekThinking === 'enabled' ? 'enabled' : 'disabled') as 'disabled' | 'enabled';
  const deepseekReasoningEffort = (map.deepseekReasoningEffort === 'max' ? 'max' : 'high') as 'high' | 'max';
  const deepseekThinkingGuidance = map.deepseekThinkingGuidance ?? DEFAULT_THINKING_GUIDANCE;

  // Lorebook settings
  const loreLimitRaw = map.loreLimit ? parseInt(map.loreLimit, 10) : NaN;
  const loreKeepActiveTurnsRaw = map.loreKeepActiveTurns ? parseInt(map.loreKeepActiveTurns, 10) : NaN;

  return {
    apiKey, provider, url, model, enableTemperature, tokenFieldOverride,
    temperature: !isNaN(temperature) ? temperature : DEFAULT_TEMPERATURE,
    maxTokens: !isNaN(maxTokensRaw) ? clampMaxTokens(maxTokensRaw) : DEFAULT_MAX_TOKENS,
    truncationLimit: !isNaN(maxCharsRaw) ? Math.max(TRUNCATION_MIN, Math.min(TRUNCATION_MAX, maxCharsRaw)) : DEFAULT_TRUNCATION_LIMIT,
    summaryPrompt: map.summaryPrompt || DEFAULT_SUMMARY_PROMPT,
    apiFailureTimeout: clampApiFailureTimeout(map.apiFailureTimeout ? parseInt(map.apiFailureTimeout, 10) : NaN),
    deepseekThinking,
    deepseekReasoningEffort,
    deepseekThinkingGuidance,
    loreLimit: !isNaN(loreLimitRaw) ? clampLoreLimit(loreLimitRaw) : DEFAULT_LORE_LIMIT,
    loreKeepActiveTurns: !isNaN(loreKeepActiveTurnsRaw) ? clampLoreKeepActiveTurns(loreKeepActiveTurnsRaw) : DEFAULT_LORE_KEEP_ACTIVE_TURNS,
  };
}

// Lightweight helper to lazily fetch at call sites while preserving existing error flows.
export async function requireAIConfig(): Promise<AIConfig> {
  const cfg = await getAIConfig();
  if ('error' in cfg) {
    throw new Error(cfg.code + ':' + cfg.error);
  }
  return cfg;
}

// Some OpenAI (newer) models deprecate max_tokens in favor of max_completion_tokens.
// Heuristic: If provider is openai AND model starts with gpt-5 or contains '-mini' under gpt-5,
// or future-proof by explicit prefix match.
export function tokenFieldFor(provider: AIProvider, model: string, override?: string): 'max_tokens' | 'max_completion_tokens' | string {
  if (override) return override;
  if (provider === 'openai') {
    if (/^gpt-5/i.test(model) || /gpt-4\.1/i.test(model)) return 'max_completion_tokens';
  }
  return 'max_tokens';
}

// Determine whether a model supports arbitrary temperature values.
// Returns undefined when temperature should be omitted (provider default applies).
export function normalizeTemperature(provider: AIProvider, model: string, requested: number | undefined, enableTemperature: boolean | undefined): number | undefined {
  if (!enableTemperature) return undefined;
  if (requested === undefined) return undefined;
  if (provider === 'openai' && /^gpt-5/i.test(model)) {
    // Only default temperature supported (assumed 1). If user picked other, omit to avoid upstream error.
    if (requested === 1) return 1; // explicit OK (optional to even send)
    return undefined; // omit field
  }
  // Clamp general range 0..2 for other providers
  const clamped = Math.max(0, Math.min(2, requested));
  return clamped;
}

// ---------------------------------------------------------------------------
// Settings helpers — single source of truth for DB-backed AI settings.
// Each returns a sensible default on missing/invalid data or DB error.
// ---------------------------------------------------------------------------

const DEFAULT_TRUNCATION_LIMIT = 400000; // Updated for DeepSeek v4-Pro (128K context window)
const TRUNCATION_MIN = 30000;
const TRUNCATION_MAX = 2500000;

/** Read the max-characters truncation limit from settings. Default: 150 000. Clamped [30 000, 320 000]. */
export async function getTruncationLimit(): Promise<number> {
  try {
    const row = await prisma.setting.findUnique({ where: { key: 'maxCharacters' } });
    if (row?.value) {
      const parsed = parseInt(row.value, 10);
      if (!isNaN(parsed)) return Math.max(TRUNCATION_MIN, Math.min(TRUNCATION_MAX, parsed));
    }
  } catch { /* DB error — use default */ }
  return DEFAULT_TRUNCATION_LIMIT;
}

export const DEFAULT_MAX_TOKENS = 8192; // Updated for DeepSeek v4-Pro
export const MAX_TOKENS_MIN = 256;
export const MAX_TOKENS_MAX = 256000;

// ---------------------------------------------------------------------------
// API failure timeout
// ---------------------------------------------------------------------------

export const DEFAULT_API_FAILURE_TIMEOUT = 20;
export const API_FAILURE_TIMEOUT_MIN = 5;
export const API_FAILURE_TIMEOUT_MAX = 240;
/** Streamed replies arrive in pieces, so they get twice the stall allowance. */
export const STREAM_TIMEOUT_MULTIPLIER = 2;
/** Extra server-side slack so the browser's stall timer reports the timeout first. */
export const UPSTREAM_TIMEOUT_GRACE_MS = 5000;

/** Clamp an API failure timeout (seconds) to the supported range. */
export function clampApiFailureTimeout(n: number): number {
  if (isNaN(n)) return DEFAULT_API_FAILURE_TIMEOUT;
  return Math.max(API_FAILURE_TIMEOUT_MIN, Math.min(API_FAILURE_TIMEOUT_MAX, n));
}

/**
 * Milliseconds of inactivity before a request is considered failed.
 * Streaming uses `STREAM_TIMEOUT_MULTIPLIER` times the configured value.
 */
export function failureTimeoutMs(seconds: number, streaming: boolean): number {
  return clampApiFailureTimeout(seconds) * 1000 * (streaming ? STREAM_TIMEOUT_MULTIPLIER : 1);
}

/** Clamp a max-tokens value to [min, 8192]. */
export function clampMaxTokens(n: number, min = MAX_TOKENS_MIN): number {
  return Math.max(min, Math.min(MAX_TOKENS_MAX, n));
}

/**
 * Read the max-tokens setting from DB.
 * @param opts.defaultValue — override default (default 4096)
 * @param opts.min — override min clamp (default 256)
 */
export async function getMaxTokens(opts?: { defaultValue?: number; min?: number }): Promise<number> {
  const def = opts?.defaultValue ?? DEFAULT_MAX_TOKENS;
  const min = opts?.min ?? MAX_TOKENS_MIN;
  try {
    const row = await prisma.setting.findUnique({ where: { key: 'maxTokens' } });
    if (row?.value) {
      const parsed = parseInt(row.value, 10);
      if (!isNaN(parsed)) return clampMaxTokens(parsed, min);
    }
  } catch { /* DB error — use default */ }
  return def;
}

export const DEFAULT_TEMPERATURE = 1;

/** Read the temperature setting from DB. Default: 0.7. */
export async function getTemperature(): Promise<number> {
  try {
    const row = await prisma.setting.findUnique({ where: { key: 'temperature' } });
    if (row?.value) {
      const parsed = parseFloat(row.value);
      if (!isNaN(parsed)) return parsed;
    }
  } catch { /* DB error — use default */ }
  return DEFAULT_TEMPERATURE;
}

const DEFAULT_SUMMARY_PROMPT = 'Create a brief, focused summary (~100 words) of the roleplay between {{char}} and {{user}}. Include:\n\n- Key events and decisions\n- Important emotional moments\n- Location/time changes\n\nRules: Only summarize provided transcript. No speculation. Single paragraph format.';

/** Read the summary prompt from DB, with a sensible default. */
export async function getSummaryPrompt(): Promise<string> {
  try {
    const row = await prisma.setting.findUnique({ where: { key: 'summaryPrompt' } });
    if (row?.value) return row.value;
  } catch { /* DB error — use default */ }
  return DEFAULT_SUMMARY_PROMPT;
}

// ---------------------------------------------------------------------------
// Lorebook settings (constants live in lorebook/constants so client pages can use them)
// ---------------------------------------------------------------------------

export {
  DEFAULT_LORE_LIMIT, LORE_LIMIT_MIN, LORE_LIMIT_MAX,
  DEFAULT_LORE_KEEP_ACTIVE_TURNS, LORE_KEEP_ACTIVE_MIN, LORE_KEEP_ACTIVE_MAX,
};

/** Clamp a lore limit value. */
export function clampLoreLimit(n: number): number {
  if (isNaN(n)) return DEFAULT_LORE_LIMIT;
  return Math.max(LORE_LIMIT_MIN, Math.min(LORE_LIMIT_MAX, n));
}

/** Read the lore character limit from DB. Default: 20000 chars. Clamped [0, 50000]. */
export async function getLoreLimit(): Promise<number> {
  try {
    const row = await prisma.setting.findUnique({ where: { key: 'loreLimit' } });
    if (row?.value) {
      const parsed = parseInt(row.value, 10);
      if (!isNaN(parsed)) return clampLoreLimit(parsed);
    }
  } catch { /* DB error — use default */ }
  return DEFAULT_LORE_LIMIT;
}

/** Clamp a keep-active turns value. */
export function clampLoreKeepActiveTurns(n: number): number {
  if (isNaN(n)) return DEFAULT_LORE_KEEP_ACTIVE_TURNS;
  return Math.max(LORE_KEEP_ACTIVE_MIN, Math.min(LORE_KEEP_ACTIVE_MAX, n));
}

/** Read how many replies to keep a triggered lore entry active. Default: 5. Clamped [0, 20]. */
export async function getLoreKeepActiveTurns(): Promise<number> {
  try {
    const row = await prisma.setting.findUnique({ where: { key: 'loreKeepActiveTurns' } });
    if (row?.value) {
      const parsed = parseInt(row.value, 10);
      if (!isNaN(parsed)) return clampLoreKeepActiveTurns(parsed);
    }
  } catch { /* DB error — use default */ }
  return DEFAULT_LORE_KEEP_ACTIVE_TURNS;
}

// ---------------------------------------------------------------------------
// DeepSeek thinking/reasoning helpers
// ---------------------------------------------------------------------------

/**
 * Build the DeepSeek-specific `thinking` (and optionally `reasoning_effort`)
 * fields to spread into an upstream request body.
 * Returns an empty object for non-DeepSeek providers.
 */
export function buildDeepSeekThinking(cfg: AIConfig): Record<string, unknown> {
  if (cfg.provider !== 'deepseek') return {};
  if (cfg.deepseekThinking === 'enabled') {
    return {
      thinking: { type: 'enabled' },
      reasoning_effort: cfg.deepseekReasoningEffort,
    };
  }
  return { thinking: { type: 'disabled' } };
}

export const DEFAULT_THINKING_GUIDANCE = '【Thinking Mode Requirements】Within your thinking process (inside the <think> tags), please follow these rules: 1.State all analysis content directly as the external storyteller that you are, you control {{char}}, but you are not {{char}}. 2. Use analytical language, all thinking should be done from the position of a third-person storyteller. 3. Your thinking content should focus on plot direction analysis and reply content planning. Do not perform roleplay-style inner monologue performances within the thinking process.';

/**
 * If DeepSeek thinking is enabled, append the thinking guidance text to the
 * first user message in the messages array (mutates in place).
 * If the original first user message was truncated, appends to the earliest
 * user message still present.
 * `names` enables `{{user}}` / `{{char}}` placeholder replacement in the guidance text.
 */
export function injectThinkingGuidance(
  cfg: AIConfig,
  messages: Array<{ role: string; content: string }>,
  names?: { personaName: string; charName: string }
): void {
  if (cfg.provider !== 'deepseek' || cfg.deepseekThinking !== 'enabled') return;
  const raw = cfg.deepseekThinkingGuidance;
  if (!raw) return;
  const guidance = names ? replacePlaceholders(raw, names.personaName, names.charName) : raw;
  // Find the first user message that is not just a legacy placeholder '.'
  const firstUserIdx = messages.findIndex(m => m.role === 'user' && m.content.trim() !== '.');
  const msg = messages[firstUserIdx];
  if (firstUserIdx === -1 || !msg) return;
  messages[firstUserIdx] = { role: msg.role, content: msg.content + '\n\n' + guidance };
}

/**
 * Strip `<think>...</think>` blocks from content, returning only the
 * visible response text. Used for content saved to DB / displayed to users.
 */
export function stripThinkTags(content: string): string {
  // Remove complete <think>...</think> blocks (including multiline)
  let result = content.replace(/<think>[\s\S]*?<\/think>/g, '');
  // Remove any trailing incomplete <think>... (no closing tag) — partial stream
  result = result.replace(/<think>[\s\S]*$/, '');
  // Trim leading whitespace left behind
  return result.trimStart();
}

/** Check if `text` ends with a partial prefix of `tag`. Returns the length of the partial match, or 0. */
export function matchPartialTag(text: string, tag: string): number {
  for (let len = Math.min(tag.length - 1, text.length); len > 0; len--) {
    if (text.endsWith(tag.slice(0, len))) return len;
  }
  return 0;
}
