/**
 * tests/integration/database/constraints.test.js
 * Layer: Tests / Integration / Database
 * Responsibility: Verifies relational integrity and append-only immutability on audit_logs.
 */

const fs = require('fs');
const path = require('path');
const prisma = require('../../../src/config/database');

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
  'ContestReminder',
  'ContestParticipation',
  'Goal',
  'Notification',
  'SyncLog',
  'AuditLog',
  'CoachConversation',
  'CoachMessage',
  'CoachUsageLog',
];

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

  it('defines all required Prisma models in the schema', () => {
    const schemaPath = path.resolve(__dirname, '../../../prisma/schema.prisma');
    const schemaContent = fs.readFileSync(schemaPath, 'utf8');
    const models = [...schemaContent.matchAll(/^model\s+(\w+)\s+\{/gm)].map((match) => match[1]);

    expect(models).toHaveLength(EXPECTED_MODELS.length);
    for (const model of EXPECTED_MODELS) {
      expect(models).toContain(model);
    }
  });

  it('protects audit_logs from UPDATE and DELETE in its migration', () => {
    const migrationPath = path.resolve(
      __dirname,
      '../../../prisma/migrations/20261126000001_audit_logs_immutable/migration.sql'
    );
    const migration = fs.readFileSync(migrationPath, 'utf8');

    expect(migration).toMatch(/REVOKE\s+UPDATE,\s*DELETE,\s*TRUNCATE\s+ON\s+TABLE\s+"audit_logs"/i);
    expect(migration).toMatch(/CREATE\s+TRIGGER\s+trg_audit_logs_immutable/i);
    expect(migration).toMatch(/BEFORE\s+UPDATE\s+OR\s+DELETE\s+ON\s+"audit_logs"/i);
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
      },
    });

    await expect(
      prisma.auditLog.update({
        where: { id: logEntry.id },
        data: { status: 'failure' },
      })
    ).rejects.toThrow();

    await expect(
      prisma.auditLog.delete({
        where: { id: logEntry.id },
      })
    ).rejects.toThrow();
  });
});
