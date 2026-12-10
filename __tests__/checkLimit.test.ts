import { mockReq, mockRes, suppressConsole } from './helpers/mockHttp';

jest.mock('../lib/apiAuth', () => ({
  requireAuth: jest.fn().mockResolvedValue(true),
}));

jest.mock('../lib/prisma', () => ({
  __esModule: true,
  default: {
    chatSession: { findUnique: jest.fn() },
    setting: { findMany: jest.fn(), findUnique: jest.fn() },
    userPrompt: { findUnique: jest.fn() },
  },
}));

import prisma from '../lib/prisma';
import checkLimitHandler from '../pages/api/sessions/[id]/check-limit';

const db = prisma as any;

suppressConsole();

const session = {
  id: 1,
  summary: null,
  globalLoreEnabled: false,
  contextWarnedAt: null,
  persona: { name: 'Ann', profile: 'A traveller' },
  character: { name: 'Bob', personality: 'Gruff', scenario: 'A tavern', exampleDialogue: '' },
  lorebooks: [],
  messages: [
    { role: 'assistant', content: 'Welcome in.', metadata: null },
    { role: 'user', content: 'An ale, please.', metadata: null },
  ],
};

async function checkLimit() {
  const res = mockRes();
  await checkLimitHandler(mockReq({ method: 'GET', query: { id: '1' } }), res);
  expect(res._status).toBe(200);
  return res._body as { totalCharacters: number };
}

beforeEach(() => {
  jest.clearAllMocks();
  db.chatSession.findUnique.mockResolvedValue(session);
  db.setting.findMany.mockResolvedValue([]);
  db.setting.findUnique.mockResolvedValue(null);
});

describe('GET /api/sessions/[id]/check-limit', () => {
  it('counts the active global prompt toward the context size', async () => {
    const withoutPrompt = await checkLimit();

    db.setting.findUnique.mockResolvedValue({ key: 'defaultPromptId', value: '7' });
    db.userPrompt.findUnique.mockResolvedValue({ id: 7, title: 'Style', body: 'G'.repeat(1000) });
    const withPrompt = await checkLimit();

    expect(db.userPrompt.findUnique).toHaveBeenCalledWith({ where: { id: 7 } });
    expect(withPrompt.totalCharacters - withoutPrompt.totalCharacters).toBeGreaterThanOrEqual(1000);
  });
});
