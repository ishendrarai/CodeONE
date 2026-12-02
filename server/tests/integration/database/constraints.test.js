/**
 * tests/integration/database/constraints.test.js
 * Layer: Tests / Integration / Database
<<<<<<< Updated upstream
 * Responsibility: Verifies relational integrity and append-only immutability on audit_logs.
 */

const prisma = require('../../../src/config/database');

describe('Database Constraints Integration Test Suite', () => {
  let dbAvailable = false;

  beforeAll(async () => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbAvailable = true;
    } catch {
      dbAvailable = false;
    }
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('prevents updating or deleting rows in audit_logs (append-only)', async () => {
    if (!dbAvailable) {
      // Skip cleanly when running offline without a PostgreSQL instance
      return;
    }

    const logEntry = await prisma.auditLog.create({
      data: {
        actorRole: 'system',
        action: 'TEST_AUDIT_IMMUTABILITY',
        resourceType: 'audit_logs',
        status: 'success',
        metadata: { source: 'constraints.test.js' },
=======
 * Responsibility: Verifies 17-table Prisma schema completeness, append-only audit_logs
 *                 immutability migration, and live PostgreSQL constraint enforcement when reachable.
 */

const fs = require('fs');
const net = require('net');
const path = require('path');
const prisma = require('../../../src/config/database');

function isPortReachable(urlString) {
  return new Promise((resolve) => {
    try {
      const parsed = new URL(urlString);
      const socket = net.createConnection({
        host: parsed.hostname || '127.0.0.1',
        port: Number(parsed.port) || 5432,
        timeout: 400,
      });
      socket.once('connect', () => {
        socket.destroy();
        resolve(true);
      });
      socket.once('timeout', () => {
        socket.destroy();
        resolve(false);
      });
      socket.once('error', () => {
        socket.destroy();
        resolve(false);
      });
    } catch {
      resolve(false);
    }
  });
}

const EXPECTED_MODELS = [
  'User',
  'OAuthAccount',
  'UserSession',
  'RefreshToken',
  'PlatformAccount',
  'Problem',
  'Tag',
  'ProblemTag',
  'UserProblem',
  'Submission',
  'RatingHistory',
  'Contest',
  'ContestParticipation',
  'Goal',
  'Notification',
  'SyncLog',
  'AuditLog',
];

describe('Database Schema & Immutability Constraints (D-3)', () => {
  it('defines all 17 required Prisma models in schema.prisma', () => {
    const schemaPath = path.resolve(__dirname, '../../../prisma/schema.prisma');
    const schemaContent = fs.readFileSync(schemaPath, 'utf8');
    const modelMatches = [...schemaContent.matchAll(/^model\s+(\w+)\s+\{/gm)].map((m) => m[1]);

    expect(modelMatches).toHaveLength(17);
    for (const modelName of EXPECTED_MODELS) {
      expect(modelMatches).toContain(modelName);
    }
  });

  it('includes SQL migration revoking UPDATE/DELETE/TRUNCATE and adding immutability trigger on audit_logs', () => {
    const migrationPath = path.resolve(
      __dirname,
      '../../../prisma/migrations/20261126000001_audit_logs_immutable/migration.sql'
    );
    const sql = fs.readFileSync(migrationPath, 'utf8');

    expect(sql).toMatch(/REVOKE\s+UPDATE,\s*DELETE,\s*TRUNCATE\s+ON\s+TABLE\s+"audit_logs"/i);
    expect(sql).toMatch(/CREATE\s+TRIGGER\s+trg_audit_logs_immutable/i);
    expect(sql).toMatch(/BEFORE\s+UPDATE\s+OR\s+DELETE\s+ON\s+"audit_logs"/i);
  });

  it('rejects UPDATE and DELETE on audit_logs when PostgreSQL is connected', async () => {
    const dbReachable = process.env.DATABASE_URL
      ? await isPortReachable(process.env.DATABASE_URL)
      : false;

    if (!dbReachable) {
      // Skip live DB mutation check when PostgreSQL is not running in unit-only environments.
      return;
    }

    await prisma.$queryRaw`SELECT 1`;

    const log = await prisma.auditLog.create({
      data: {
        action: 'CONSTRAINT_TEST_EVENT',
        status: 'success',
>>>>>>> Stashed changes
      },
    });

    await expect(
<<<<<<< Updated upstream
      prisma.auditLog.update({
        where: { id: logEntry.id },
        data: { status: 'failure' },
      })
    ).rejects.toThrow();

    await expect(
      prisma.auditLog.delete({
        where: { id: logEntry.id },
      })
=======
      prisma.$executeRaw`UPDATE "audit_logs" SET "status" = 'tampered' WHERE "id" = ${log.id}::uuid`
    ).rejects.toThrow();

    await expect(
      prisma.$executeRaw`DELETE FROM "audit_logs" WHERE "id" = ${log.id}::uuid`
>>>>>>> Stashed changes
    ).rejects.toThrow();
  });
});
