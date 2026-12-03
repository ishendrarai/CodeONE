const request = require('supertest');
const app = require('../../../src/app');
const prisma = require('../../../src/config/database');
const { signAccessToken } = require('../../../src/utils/jwt');

describe('Phase 4 P0: Problem Library & Personal Notebook APIs', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const problemId = '22222222-2222-4222-8222-222222222222';
  const token = signAccessToken({
    sub: userId,
    email: 'divyanshi@example.com',
    role: 'USER',
    sid: 'sess-1',
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('GET /api/v1/problems rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/v1/problems');
    expect(res.status).toBe(401);
  });

  test('GET /api/v1/problems returns formatted catalogue with filters and pagination', async () => {
    const findManySpy = jest.spyOn(prisma.problem, 'findMany').mockResolvedValue([
      {
        id: problemId,
        platform: 'codeforces',
        problemId: '1900A',
        title: 'Cover in Water',
        difficulty: 'easy',
        difficultyRating: 800,
        url: 'https://codeforces.com/problemset/problem/1900/A',
        acceptanceRate: 64.5,
        problemTags: [{ tag: { name: 'greedy' } }, { tag: { name: 'implementation' } }],
        userProblems: [
          {
            status: 'solved',
            isBookmarked: true,
            notes: 'Count max consecutive dots.',
            attempts: 1,
            solvedAt: new Date('2026-12-01T10:00:00Z'),
          },
        ],
      },
    ]);
    jest.spyOn(prisma.problem, 'count').mockResolvedValue(1);

    const res = await request(app)
      .get('/api/v1/problems?platform=codeforces&difficulty=easy&tags=greedy,implementation&bookmarked=true')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0]).toMatchObject({
      id: problemId,
      platform: 'codeforces',
      title: 'Cover in Water',
      rating: 800,
      tags: ['greedy', 'implementation'],
      status: 'solved',
      isBookmarked: true,
      notes: 'Count max consecutive dots.',
    });
    expect(res.body.meta.pagination).toEqual({
      page: 1,
      limit: 20,
      total: 1,
      totalPages: 1,
    });
    expect(findManySpy).toHaveBeenCalledTimes(1);
  });

  test('GET /api/v1/user-problems/:problemId rejects invalid UUID with 400', async () => {
    const res = await request(app)
      .get('/api/v1/user-problems/not-a-uuid')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('GET /api/v1/user-problems/:problemId returns 404 when problem does not exist', async () => {
    jest.spyOn(prisma.problem, 'findUnique').mockResolvedValue(null);

    const res = await request(app)
      .get(`/api/v1/user-problems/${problemId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  test('PATCH /api/v1/user-problems/:problemId upserts status, bookmark, and notes', async () => {
    jest.spyOn(prisma.problem, 'findUnique').mockResolvedValue({ id: problemId });
    jest.spyOn(prisma.userProblem, 'findUnique').mockResolvedValue(null);
    const upsertSpy = jest.spyOn(prisma.userProblem, 'upsert').mockResolvedValue({
      id: '33333333-3333-4333-8333-333333333333',
      userId,
      problemId,
      status: 'solved',
      isBookmarked: true,
      notes: 'Greedy works because 3 consecutive cells generate infinite water.',
      attempts: 1,
      solvedAt: new Date('2026-12-01T10:00:00Z'),
    });

    const res = await request(app)
      .patch(`/api/v1/user-problems/${problemId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        status: 'solved',
        isBookmarked: true,
        notes: 'Greedy works because 3 consecutive cells generate infinite water.',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('solved');
    expect(upsertSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId_problemId: { userId, problemId } },
      })
    );
  });

  test('PATCH /api/v1/user-problems/:problemId rejects invalid status with 400', async () => {
    const res = await request(app)
      .patch(`/api/v1/user-problems/${problemId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'hacked_status' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('GET /api/v1/problems?tab=upsolve filters unsolved attempted problems and marks isUpsolve', async () => {
    const findManySpy = jest.spyOn(prisma.problem, 'findMany').mockResolvedValue([
      {
        id: problemId,
        platform: 'codeforces',
        problemId: '1900B',
        title: 'Laura and Operations',
        difficulty: 'easy',
        difficultyRating: 900,
        url: 'https://codeforces.com/problemset/problem/1900/B',
        acceptanceRate: 55.0,
        problemTags: [{ tag: { name: 'math' } }],
        userProblems: [],
      },
    ]);
    jest.spyOn(prisma.problem, 'count').mockResolvedValue(1);

    const res = await request(app)
      .get('/api/v1/problems?tab=upsolve')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data[0].isUpsolve).toBe(true);
    expect(findManySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.arrayContaining([
            expect.objectContaining({
              OR: expect.arrayContaining([
                expect.objectContaining({
                  submissions: { some: { platformAccount: { userId } } },
                }),
              ]),
            }),
          ]),
        }),
      })
    );
  });

  test('GET /api/v1/problems?tab=recommended returns unsolved problems in user target rating range', async () => {
    jest.spyOn(prisma.platformAccount, 'findMany').mockResolvedValue([{ rating: 1300 }]);
    jest.spyOn(prisma.problem, 'count').mockResolvedValue(1);
    jest.spyOn(prisma.problem, 'findMany').mockResolvedValue([
      {
        id: problemId,
        platform: 'codeforces',
        problemId: '1915F',
        title: 'Greetings',
        difficulty: 'medium',
        difficultyRating: 1500,
        url: 'https://codeforces.com/problemset/problem/1915/F',
        acceptanceRate: 44.8,
        problemTags: [{ tag: { name: 'sorting' } }],
        userProblems: [],
      },
    ]);

    const res = await request(app)
      .get('/api/v1/problems?tab=recommended')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].isRecommended).toBe(true);
    expect(res.body.data[0].recommendationReason).toContain('1200–1600');
  });
});
