jest.mock('../../../src/config/database', () => ({
  user: { findUnique: jest.fn() },
  submission: { findMany: jest.fn() },
  userProblem: { findMany: jest.fn() },
}));

const prisma = require('../../../src/config/database');
const { getStreakSummary } = require('../../../src/services/streakService');

function accepted(...timestamps) {
  prisma.submission.findMany.mockResolvedValue(
    timestamps.map((submittedAt) => ({ submittedAt, verdict: 'AC', problemId: 'problem-1' }))
  );
}

beforeEach(() => {
  jest.resetAllMocks();
  prisma.userProblem.findMany.mockResolvedValue([]);
});

test('uses the stored timezone to bucket activity around local midnight', async () => {
  prisma.user.findUnique.mockResolvedValue({ settings: { timezone: 'Asia/Kolkata' } });
  accepted('2025-12-01T18:29:59Z', '2025-12-01T18:30:00Z', '2025-12-01T18:30:01Z');
  const now = new Date('2025-12-02T01:00:00Z');
  const local = await getStreakSummary('user', { now });
  const utc = await getStreakSummary('user', { now, timezone: 'UTC' });
  expect(local).toMatchObject({ timezone: 'Asia/Kolkata', localDate: '2025-12-02', currentStreak: 2 });
  expect(local.heatmap.find(({ date }) => date === '2025-12-02').count).toBe(2);
  expect(utc.currentStreak).toBe(1);
});

test('keeps adjacent calendar dates consecutive across a daylight-saving change', async () => {
  accepted('2025-03-09T04:50:00Z', '2025-03-10T03:50:00Z');
  const timezone = 'America/New_York';
  const current = await getStreakSummary('user', { now: new Date('2025-03-10T12:00:00Z'), timezone });
  expect(current).toMatchObject({ currentStreak: 2, longestStreak: 2 });
  const expired = await getStreakSummary('user', { now: new Date('2025-03-11T12:00:00Z'), timezone });
  expect(expired).toMatchObject({ currentStreak: 0, longestStreak: 2 });
});

test('uses the local year for the default heatmap and honors an explicit year', async () => {
  accepted('2024-12-31T19:00:00Z');
  const now = new Date('2024-12-31T20:00:00Z');
  const timezone = 'Asia/Kolkata';
  const current = await getStreakSummary('user', { now, timezone });
  const previous = await getStreakSummary('user', { now, timezone, year: 2024 });
  expect(current.heatmap[0]).toMatchObject({ date: '2025-01-01', count: 1 });
  expect(previous.heatmap).toHaveLength(366);
  expect(previous.heatmap.at(-1)).toMatchObject({ date: '2024-12-31', count: 0 });
});

test('ignores future activity, counts dated notebook solves and falls back to UTC', async () => {
  accepted('2025-12-01T12:00:00Z', '2025-12-02T15:00:00Z', '2025-12-03T09:00:00Z');
  prisma.userProblem.findMany.mockResolvedValue([
    { problemId: 'notebook-solve', solvedAt: '2025-12-02T11:00:00Z' },
    { problemId: 'future-notebook-solve', solvedAt: '2025-12-03T09:00:00Z' },
  ]);
  const result = await getStreakSummary('user', {
    now: new Date('2025-12-02T12:00:00Z'),
    timezone: 'invalid/timezone',
  });
  expect(result).toMatchObject({ timezone: 'UTC', currentStreak: 2, longestStreak: 2 });
  expect(result.heatmap.find(({ date }) => date === '2025-12-02').count).toBe(1);
  expect(result.heatmap.find(({ date }) => date === '2025-12-03').count).toBe(0);
});
