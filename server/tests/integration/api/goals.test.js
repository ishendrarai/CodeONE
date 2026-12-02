const request = require('supertest');
const app = require('../../../src/app');
const prisma = require('../../../src/config/database');
const { signAccessToken } = require('../../../src/utils/jwt');

describe('Phase 4 P1: Goals APIs (/api/v1/goals)', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const otherUserId = '99999999-9999-4999-8999-999999999999';
  const goalId = '44444444-4444-4444-8444-444444444444';
  const token = signAccessToken({
    sub: userId,
    email: 'divyanshi@example.com',
    role: 'USER',
    sid: 'sess-1',
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('GET /api/v1/goals rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/v1/goals');
    expect(res.status).toBe(401);
  });

  test('GET /api/v1/goals returns goals with progressPercent and status', async () => {
    jest.spyOn(prisma.goal, 'findMany').mockResolvedValue([
      {
        id: goalId,
        userId,
        type: 'weekly',
        target: 5,
        current: 3,
        startDate: new Date('2026-12-01'),
        endDate: new Date('2026-12-07'),
      },
    ]);

    const res = await request(app)
      .get('/api/v1/goals')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data[0]).toMatchObject({
      id: goalId,
      type: 'weekly',
      target: 5,
      current: 3,
      progressPercent: 60,
      status: 'in_progress',
    });
  });

  test('POST /api/v1/goals creates a goal and calculates initial progress', async () => {
    jest.spyOn(prisma.submission, 'findMany').mockResolvedValue([
      { problemId: 'p1', externalId: 'sub1' },
      { problemId: 'p1', externalId: 'sub2' },
    ]);
    jest.spyOn(prisma.userProblem, 'findMany').mockResolvedValue([{ problemId: 'p2' }]);
    const createSpy = jest.spyOn(prisma.goal, 'create').mockResolvedValue({
      id: goalId,
      userId,
      type: 'daily',
      target: 2,
      current: 2,
      startDate: new Date('2026-12-01'),
      endDate: new Date('2026-12-01'),
    });

    const res = await request(app)
      .post('/api/v1/goals')
      .set('Authorization', `Bearer ${token}`)
      .send({
        type: 'daily',
        target: 2,
        startDate: '2026-12-01',
        endDate: '2026-12-01',
      });

    expect(res.status).toBe(201);
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId,
          type: 'daily',
          target: 2,
          current: 2,
        }),
      })
    );
    expect(res.body.data.status).toBe('completed');
    expect(res.body.data.progressPercent).toBe(100);
  });

  test('PATCH /api/v1/goals/:id blocks cross-user updates with 403 (IDOR)', async () => {
    jest.spyOn(prisma.goal, 'findUnique').mockResolvedValue({
      id: goalId,
      userId: otherUserId,
      type: 'weekly',
      target: 5,
      current: 1,
      startDate: new Date('2026-12-01'),
      endDate: new Date('2026-12-07'),
    });

    const res = await request(app)
      .patch(`/api/v1/goals/${goalId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ target: 10 });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('AUTHORIZATION_ERROR');
  });

  test('DELETE /api/v1/goals/:id deletes owned goal', async () => {
    jest.spyOn(prisma.goal, 'findUnique').mockResolvedValue({
      id: goalId,
      userId,
    });
    const deleteSpy = jest.spyOn(prisma.goal, 'delete').mockResolvedValue({ id: goalId });

    const res = await request(app)
      .delete(`/api/v1/goals/${goalId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(deleteSpy).toHaveBeenCalledWith({ where: { id: goalId } });
  });

  test('evaluateGoalsOnActivity triggers notification when goal transitions to completed', async () => {
    const goalService = require('../../../src/services/goalService');
    const notificationService = require('../../../src/services/notificationService');

    jest.spyOn(prisma.goal, 'findMany').mockResolvedValue([
      {
        id: goalId,
        userId,
        type: 'daily',
        target: 2,
        current: 1,
        startDate: new Date('2026-12-01'),
        endDate: new Date('2026-12-01'),
      },
    ]);
    jest.spyOn(prisma.submission, 'findMany').mockResolvedValue([
      { problemId: 'p1', externalId: 's1' },
      { problemId: 'p2', externalId: 's2' },
    ]);
    jest.spyOn(prisma.userProblem, 'findMany').mockResolvedValue([]);
    jest.spyOn(prisma.goal, 'update').mockResolvedValue({
      id: goalId,
      userId,
      type: 'daily',
      target: 2,
      current: 2,
      startDate: new Date('2026-12-01'),
      endDate: new Date('2026-12-01'),
    });
    const notifySpy = jest.spyOn(notificationService, 'createNotification').mockResolvedValue(null);

    const updated = await goalService.evaluateGoalsOnActivity(userId);
    expect(updated[0].status).toBe('completed');
    expect(notifySpy).toHaveBeenCalledWith(
      userId,
      'goal_completed',
      'Coding Goal Completed!',
      expect.stringContaining('2 solved problems')
    );
  });
});
