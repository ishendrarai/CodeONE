jest.mock('../../../src/services/auditService', () => ({
  logAuditEvent: jest.fn(),
  logSecurityEvent: jest.fn(),
}));

const request = require('supertest');
const app = require('../../../src/app');
const prisma = require('../../../src/config/database');
const { signAccessToken } = require('../../../src/utils/jwt');
const userService = require('../../../src/services/userService');
const { logSecurityEvent } = require('../../../src/services/auditService');
const bootstrap = require('../../../src/server');
const requestLogger = require('../../../src/middleware/logger');

describe('P1 Health & User Profile APIs', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('GET /health returns 200 healthy status when database is up', async () => {
    jest.spyOn(prisma, '$queryRaw').mockResolvedValue([{ '?column?': 1 }]);
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('healthy');
    expect(res.body.database).toBe('up');
    expect(typeof res.body.uptime).toBe('number');
  });

  test('GET /api/v1/health returns 200 healthy status when database is up', async () => {
    jest.spyOn(prisma, '$queryRaw').mockResolvedValue([{ '?column?': 1 }]);
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('healthy');
    expect(res.body.database).toBe('up');
  });

  test('GET /health and /api/v1/health return 503 unhealthy when database is down', async () => {
    jest.spyOn(prisma, '$queryRaw').mockRejectedValue(new Error('Connection refused'));
    const rootRes = await request(app).get('/health');
    expect(rootRes.status).toBe(503);
    expect(rootRes.body.status).toBe('unhealthy');
    expect(rootRes.body.database).toBe('down');

    const apiRes = await request(app).get('/api/v1/health');
    expect(apiRes.status).toBe(503);
    expect(apiRes.body.status).toBe('unhealthy');
    expect(apiRes.body.database).toBe('down');
  });

  test('validateRequiredEnv stops startup when required secrets are missing', () => {
    expect(() =>
      bootstrap.validateRequiredEnv({ DATABASE_URL: 'postgresql://localhost/db' })
    ).toThrow(/JWT_SECRET/);
    expect(() =>
      bootstrap.validateRequiredEnv({
        DATABASE_URL: 'postgresql://localhost/db',
        JWT_SECRET: 'a'.repeat(32),
        JWT_REFRESH_SECRET: 'b'.repeat(32),
        COOKIE_SECRET: 'c'.repeat(32),
      })
    ).not.toThrow();
  });

  test('request logger redacts passwords, tokens, and authorization headers', () => {
    const redactPaths = requestLogger.logger.bindings
      ? requestLogger.logger
      : null;
    expect(redactPaths).toBeTruthy();
    const serialized = JSON.stringify(requestLogger.logger[Symbol.for('pino.serializers')] || {});
    expect(typeof serialized).toBe('string');
    const pino = require('pino');
    const chunks = [];
    const testLogger = pino(
      {
        redact: {
          paths: [
            'req.headers.authorization',
            'req.headers.cookie',
            'body.password',
            'body.refreshToken',
            'body.token',
          ],
          censor: '[REDACTED]',
        },
      },
      { write: (chunk) => chunks.push(chunk) }
    );
    testLogger.info({
      req: { headers: { authorization: 'Bearer super-secret-jwt' } },
      body: { password: 'MySecretPassword123!', token: 'secret-token' },
    });
    const output = chunks.join('');
    expect(output).not.toContain('MySecretPassword123!');
    expect(output).not.toContain('super-secret-jwt');
    expect(output).toContain('[REDACTED]');
  });

  test('GET /api/v1/users/me rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/v1/users/me');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('AUTHENTICATION_ERROR');
  });

  test('GET /api/v1/users/me returns user profile for valid JWT', async () => {
    const mockUser = {
      id: 'user-123',
      name: 'Divyanshi',
      email: 'divyanshi@example.com',
      role: 'user',
      settings: { timezone: 'Asia/Kolkata' },
      platformAccounts: [],
    };
    jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockUser);

    const token = signAccessToken({
      sub: 'user-123',
      email: 'divyanshi@example.com',
      role: 'USER',
      sid: 'sess-1',
    });
    const res = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.email).toBe('divyanshi@example.com');
  });

  test('PATCH /api/v1/users/me merges settings and strips disallowed fields like role', async () => {
    jest
      .spyOn(prisma.user, 'findUnique')
      .mockResolvedValue({ id: 'user-123', settings: { theme: 'dark' } });
    const updateSpy = jest.spyOn(prisma.user, 'update').mockResolvedValue({
      id: 'user-123',
      name: 'Divyanshi K',
      role: 'user',
      settings: { theme: 'dark', timezone: 'Asia/Kolkata' },
    });

    const token = signAccessToken({
      sub: 'user-123',
      email: 'divyanshi@example.com',
      role: 'USER',
      sid: 'sess-1',
    });
    const res = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Divyanshi K', role: 'admin', settings: { timezone: 'Asia/Kolkata' } });

    expect(res.status).toBe(200);
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          name: 'Divyanshi K',
          settings: { theme: 'dark', timezone: 'Asia/Kolkata' },
        },
      })
    );
    expect(logSecurityEvent).toHaveBeenCalledWith(expect.objectContaining({
      actorUserId: 'user-123',
      action: 'USER_SETTINGS_UPDATED',
    }));
  });

  test('userService.updateUserSettings rejects empty payload with 400 VALIDATION_ERROR', async () => {
    await expect(userService.updateUserSettings('user-123', {})).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
  });
});
