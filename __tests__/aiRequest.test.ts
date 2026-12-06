jest.mock('../lib/prisma', () => ({ __esModule: true, default: {} }));

import { buildUpstreamBody } from '../lib/aiRequest';
import type { AIConfig } from '../lib/aiProvider';

describe('buildUpstreamBody', () => {
  const cfg: AIConfig = {
    apiKey: 'k', provider: 'openai', url: 'http://localhost', model: 'gpt-4o', enableTemperature: true,
    temperature: 0.7, maxTokens: 1000, truncationLimit: 400000, summaryPrompt: '', apiFailureTimeout: 20,
    loreLimit: 20000, loreKeepActiveTurns: 5,
    deepseekThinking: 'disabled', deepseekReasoningEffort: 'high', deepseekThinkingGuidance: '',
  };
  const messages = [{ role: 'user', content: 'Hi' }];

  it("requests a per-call model and applies that model's token field and temperature rules", () => {
    // gpt-5 models take max_completion_tokens and reject any temperature but 1, unlike the saved gpt-4o.
    expect(buildUpstreamBody(cfg, { messages, stream: false, model: 'gpt-5-mini' })).toEqual({
      model: 'gpt-5-mini', stream: false, max_completion_tokens: 1000, messages,
    });
  });
});
