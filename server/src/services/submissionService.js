/**
 * src/services/submissionService.js
 * Layer: Services / Domain Logic
 * Responsibility: Reads submission history and persists synced and imported activity.
 * Interaction: Invoked by submissionController.
 */

const prisma = require('../config/database');
const ManualImportAdapter = require('../integrations/adapters/manualImportAdapter');

async function getSubmissions(userId, filters = {}, pagination = {}) {
  const page = Math.max(1, Number(pagination.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(pagination.limit) || 20));
  const skip = (page - 1) * limit;

  const where = {
    platformAccount: {
      userId,
      ...(filters.platform ? { platformName: filters.platform } : {}),
    },
    ...(filters.verdict ? { verdict: filters.verdict } : {}),
  };

  const [rows, total] = await prisma.$transaction([
    prisma.submission.findMany({
      where,
      skip,
      take: limit,
      orderBy: { submittedAt: 'desc' },
      include: {
        platformAccount: { select: { platformName: true, username: true } },
        problem: { select: { title: true, difficulty: true, difficultyRating: true, url: true } },
      },
    }),
    prisma.submission.count({ where }),
  ]);

  return {
    data: rows,
    meta: {
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
    },
  };
}

function problemFields(problem) {
  return {
    title: String(problem.title || problem.problemId).slice(0, 255),
    difficulty: problem.difficulty,
    difficultyRating: problem.difficultyRating,
    url: problem.url,
  };
}

async function createImportProblems(tx, platform, submissions) {
  const problems = new Map();
  for (const { problem } of submissions) {
    if (!problems.has(problem.problemId)) {
      problems.set(problem.problemId, { platform, problemId: problem.problemId, ...problemFields(problem) });
    }
  }

  // Acquire unique-key locks in the same order for concurrent imports on this platform.
  const problemIds = [...problems.keys()].sort();
  await tx.problem.createMany({ data: problemIds.map((id) => problems.get(id)), skipDuplicates: true });
  return tx.problem.findMany({
    where: { platform, problemId: { in: problemIds } },
    select: { id: true, problemId: true },
  });
}

// Sync can update verdicts and catalogue metadata. Manual files only add records.
async function persistSubmissions(tx, account, submissions, { preserveExisting = false } = {}) {
  let recordsFetched = 0;
  if (Array.isArray(submissions) && submissions.length > 0) {
    const importedRows = [];
    const problemIdCache = new Map();
    if (preserveExisting) {
      const problems = await createImportProblems(tx, account.platformName, submissions);
      for (const { id, problemId } of problems) {
        problemIdCache.set(`${account.platformName}:${problemId}`, id);
      }
    }
    const tagIdCache = new Map();
    const linkedProblemTags = new Set();

    for (const sub of submissions) {
      let problemRecordId = null;
      if (sub.problem && tx.problem?.upsert) {
        const cacheKey = `${account.platformName}:${sub.problem.problemId}`;
        if (problemIdCache.has(cacheKey)) {
          problemRecordId = problemIdCache.get(cacheKey);
        } else {
          const identity = { platform: account.platformName, problemId: sub.problem.problemId };
          const metadata = problemFields(sub.problem);
          const where = { platform_problemId: identity };
          const create = { ...identity, ...metadata };
          const select = { id: true };
          const savedProblem = await tx.problem.upsert({ where, update: metadata, create, select });
          problemRecordId = savedProblem?.id || null;
          if (problemRecordId) {
            problemIdCache.set(cacheKey, problemRecordId);
          }
        }

        if (
          problemRecordId &&
          !linkedProblemTags.has(problemRecordId) &&
          Array.isArray(sub.problem.tags) &&
          sub.problem.tags.length > 0 &&
          tx.tag?.upsert &&
          tx.problemTag?.createMany
        ) {
          const normalizedTags = [
            ...new Set(
              sub.problem.tags
                .filter((t) => typeof t === 'string')
                .map((t) => t.trim().toLowerCase().slice(0, 50))
                .filter(Boolean)
            ),
          ];

          const tagIds = [];
          for (const tagName of normalizedTags) {
            if (tagIdCache.has(tagName)) {
              tagIds.push(tagIdCache.get(tagName));
            } else {
              const upsertedTag = await tx.tag.upsert({
                where: { name: tagName },
                update: {},
                create: { name: tagName },
                select: { id: true },
              });
              if (upsertedTag?.id) {
                tagIdCache.set(tagName, upsertedTag.id);
                tagIds.push(upsertedTag.id);
              }
            }
          }

          if (tagIds.length > 0) {
            await tx.problemTag.createMany({
              data: tagIds.map((tagId) => ({ problemId: problemRecordId, tagId })),
              skipDuplicates: true,
            });
          }
          linkedProblemTags.add(problemRecordId);
        }
      }

      const safeLanguage =
        typeof sub.language === 'string' && sub.language.trim() ? sub.language.slice(0, 50) : null;
      const identity = { platformAccountId: account.id, externalId: sub.externalId };
      const create = {
        ...identity,
        problemId: problemRecordId,
        verdict: sub.verdict,
        language: safeLanguage,
        submittedAt: sub.submittedAt,
      };
      if (preserveExisting) {
        if (!problemRecordId) throw new Error('An imported submission could not be linked to its problem.');
        importedRows.push(create);
      } else if (tx.submission?.upsert) {
        await tx.submission.upsert({
          where: { platformAccountId_externalId: identity },
          update: { verdict: sub.verdict, language: safeLanguage },
          create,
        });
      }
      recordsFetched += 1;
    }
    if (preserveExisting) {
      const saved = await tx.submission.createMany({ data: importedRows, skipDuplicates: true });
      return saved.count;
    }
  }
  return recordsFetched;
}

async function recordBatchSubmissions(userId, platform, format, fileBuffer) {
  const adapter = new ManualImportAdapter();
  const { submissions, rowCount } = await adapter.parseExportFile(fileBuffer, format, platform);

  const imported = await prisma.$transaction(async (tx) => {
    const identity = { userId, platformName: platform };
    await tx.platformAccount.createMany({
      data: [{ ...identity, username: 'Manual import', isActive: false }],
      skipDuplicates: true,
    });
    const account = await tx.platformAccount.findUniqueOrThrow({
      where: { userId_platformName: identity },
      select: { id: true, platformName: true },
    });
    // Serialize retries for this account so a duplicate cannot create a new catalogue problem.
    await tx.$queryRaw`SELECT "id" FROM "platform_accounts" WHERE "id" = ${account.id}::uuid FOR UPDATE`;
    const existing = await tx.submission.findMany({
      where: {
        platformAccountId: account.id,
        externalId: { in: submissions.map(({ externalId }) => externalId) },
      },
      select: { externalId: true },
    });
    const existingIds = new Set(existing.map(({ externalId }) => externalId));
    const newSubmissions = submissions.filter(({ externalId }) => !existingIds.has(externalId));
    return persistSubmissions(tx, account, newSubmissions, { preserveExisting: true });
  }, { timeout: 30000 });

  return { platform, imported, duplicates: rowCount - imported };
}

module.exports = {
  getSubmissions,
  persistSubmissions,
  recordBatchSubmissions,
};
