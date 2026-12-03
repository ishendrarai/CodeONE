/**
 * tests/integration/api/auth.test.js
 * Layer: Tests / Integration / API
 * Responsibility: Covers Auth signup/login/logout/refresh, Google/GitHub OAuth verified-email
 *                 enforcement, and Admin/Auditor RBAC + audit-log read logging (AY-3, AY-4, AY-5).
 */

const request = require('supertest');
const app = require('../../../src/app');
const prisma = require('../../../src/config/database');
const authService = require('../../../src/services/authService');
const { signAccessToken } = require('../../../src/utils/jwt');

const USER_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_ID = '22222222-2222-4222-8222-222222222222';
const AUDITOR_ID = '33333333-3333-4333-8333-333333333333';

function tokenFor(id, role) {
  return signAccessToken({
    sub: id,
    email: `${role.toLowerCase()}@example.com`,
    role,
    sid: `sess-${role.toLowerCase()}`,
  });
}

describe('Auth, OAuth & Admin/Auditor RBAC Integration (AY-3, AY-4, AY-5)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Signup & Login APIs', () => {
    it('registers a user without leaking passwordHash and rejects duplicate signup with 409', async () => {
      jest.spyOn(authService, 'register').mockResolvedValueOnce({
        user: {
          id: USER_ID,
          name: 'Ayush Raj',
          email: 'ayush@example.com',
          role: 'USER',
          settings: { timezone: 'Asia/Kolkata' },
        },
        accessToken: 'access-tok',
        refreshToken: 'refresh-tok',
      });

      const res = await request(app).post('/api/v1/auth/signup').send({
        name: 'Ayush Raj',
        email: 'ayush@example.com',
        password: 'StrongPassword123!',
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.passwordHash).toBeUndefined();
      expect(res.headers['set-cookie']).toBeDefined();

      const dupError = new Error('An account with this email already exists.');
      dupError.statusCode = 409;
      dupError.code = 'CONFLICT';
      jest.spyOn(authService, 'register').mockRejectedValueOnce(dupError);

      const dupRes = await request(app).post('/api/v1/auth/signup').send({
        name: 'Ayush Raj',
        email: 'ayush@example.com',
        password: 'StrongPassword123!',
      });

      expect(dupRes.status).toBe(409);
      expect(dupRes.body.success).toBe(false);
    });
  });

  describe('Google & GitHub OAuth verified-email enforcement (AY-4)', () => {
    it('accepts verified Google/GitHub OAuth profile and rejects unverified OAuth email', async () => {
      jest.spyOn(prisma.auditLog, 'create').mockResolvedValue({});
      const txMock = {
        oAuthAccount: { findUnique: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({}) },
        user: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({
            id: USER_ID,
            name: 'OAuth User',
            email: 'oauth@example.com',
            role: 'USER',
            settings: {},
          }),
          update: jest.fn().mockResolvedValue({}),
        },
        userSession: { create: jest.fn().mockResolvedValue({ id: 'sess-oauth' }) },
        refreshToken: { create: jest.fn().mockResolvedValue({}) },
      };
      jest.spyOn(prisma, '$transaction').mockImplementation(async (cb) => cb(txMock));

      const verifiedResult = await authService.handleOAuthLogin(
        'google',
        {
          providerUserId: 'google-123',
          email: 'oauth@example.com',
          emailVerified: true,
          name: 'OAuth User',
        },
        { ipAddress: '127.0.0.1', userAgent: 'jest' }
      );
      expect(verifiedResult.accessToken).toBeTruthy();

      await expect(
        authService.handleOAuthLogin(
          'github',
          {
            providerUserId: 'gh-999',
            email: 'unverified@example.com',
            emailVerified: false,
            name: 'Unverified User',
          },
          { ipAddress: '127.0.0.1', userAgent: 'jest' }
        )
      ).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('Admin & Auditor RBAC + Audit Log View Tracking (AY-5)', () => {
    it('blocks normal USER with 403 on admin users and audit-logs endpoints', async () => {
      const userToken = tokenFor(USER_ID, 'USER');

      const usersRes = await request(app)
        .get('/api/v1/admin/users')
        .set('Authorization', `Bearer ${userToken}`);
      expect(usersRes.status).toBe(403);

      const logsRes = await request(app)
        .get('/api/v1/admin/audit-logs')
        .set('Authorization', `Bearer ${userToken}`);
      expect(logsRes.status).toBe(403);
    });

    it('allows AUDITOR to read audit logs (and logs their read) while blocking role changes with 403', async () => {
      const auditorToken = tokenFor(AUDITOR_ID, 'AUDITOR');
      jest.spyOn(prisma, '$transaction').mockResolvedValue([
        [{ id: 'log-1', action: 'LOGIN_SUCCESS', status: 'success' }],
        1,
      ]);
      const auditSpy = jest.spyOn(prisma.auditLog, 'create').mockResolvedValue({});

      const logsRes = await request(app)
        .get('/api/v1/admin/audit-logs')
        .set('Authorization', `Bearer ${auditorToken}`);

      await new Promise((resolve) => setImmediate(resolve));

      expect(logsRes.status).toBe(200);
      expect(logsRes.body.data.logs).toHaveLength(1);
      expect(auditSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: AUDITOR_ID,
            action: 'ADMIN_AUDIT_LOG_VIEW',
            status: 'success',
          }),
        })
      );

      const roleChangeRes = await request(app)
        .patch(`/api/v1/admin/users/${USER_ID}/role`)
        .set('Authorization', `Bearer ${auditorToken}`)
        .send({ role: 'ADMIN' });

      expect(roleChangeRes.status).toBe(403);
    });

    it('allows ADMIN to view masked users', async () => {
      const adminToken = tokenFor(ADMIN_ID, 'ADMIN');
      jest.spyOn(prisma, '$transaction').mockResolvedValue([
        [
          {
            id: USER_ID,
            name: 'Ayush Raj',
            email: 'ayush.raj@example.com',
            role: 'USER',
            createdAt: new Date(),
            lastLogin: null,
          },
        ],
        1,
      ]);

      const res = await request(app)
        .get('/api/v1/admin/users')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.users[0].email).toBe('ay***@example.com');
    });
  });
});
