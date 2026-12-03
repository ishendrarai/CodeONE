/**
 * scripts/enrichProblemTags.js
 * Fetches missing tags, titles, and difficulty ratings for Codeforces, AtCoder,
 * and Codewars problems currently stored in PostgreSQL.
 */

require('dotenv').config();
const axios = require('axios');
const prisma = require('../src/config/database');

function mapCodeforcesDifficulty(rating) {
  if (typeof rating !== 'number') return null;
  if (rating <= 1100) return 'easy';
  if (rating <= 1700) return 'medium';
  return 'hard';
}

function mapAtCoderDifficulty(rating) {
  if (typeof rating !== 'number') return null;
  if (rating < 800) return 'easy';
  if (rating < 1600) return 'medium';
  return 'hard';
}

function mapCodewarsDifficulty(rankId) {
  if (typeof rankId !== 'number') return null;
  if (rankId <= -7) return 'easy';
  if (rankId <= -4) return 'medium';
  return 'hard';
}

async function getTagIdMap() {
  const existing = await prisma.tag.findMany({ select: { id: true, name: true } });
  return new Map(existing.map((t) => [t.name, t.id]));
}

async function linkTags(problemId, rawTags, tagCache) {
  const normalized = [
    ...new Set(
      (rawTags || [])
        .filter((t) => typeof t === 'string')
        .map((t) => t.trim().toLowerCase().slice(0, 50))
        .filter(Boolean),
    ),
  ];
  if (normalized.length === 0) return 0;

  const tagIds = [];
  for (const name of normalized) {
    if (tagCache.has(name)) {
      tagIds.push(tagCache.get(name));
    } else {
      const created = await prisma.tag.upsert({
        where: { name },
        update: {},
        create: { name },
        select: { id: true },
      });
      tagCache.set(name, created.id);
      tagIds.push(created.id);
    }
  }

  const res = await prisma.problemTag.createMany({
    data: tagIds.map((tagId) => ({ problemId, tagId })),
    skipDuplicates: true,
  });
  return res.count;
}

async function enrichCodeforces(tagCache) {
  const dbProblems = await prisma.problem.findMany({
    where: { platform: 'codeforces' },
    select: { id: true, problemId: true },
  });
  if (dbProblems.length === 0) return { updated: 0, linked: 0 };

  const { data } = await axios.get('https://codeforces.com/api/problemset.problems', { timeout: 15000 });
  const cfList = data?.result?.problems || [];
  const cfMap = new Map();
  for (const p of cfList) {
    if (p.contestId && p.index) {
      cfMap.set(`${p.contestId}${p.index}`, p);
    }
  }

  let updated = 0;
  let linked = 0;
  for (const row of dbProblems) {
    const meta = cfMap.get(row.problemId);
    if (!meta) continue;
    const rating = typeof meta.rating === 'number' ? meta.rating : null;
    await prisma.problem.update({
      where: { id: row.id },
      data: {
        ...(meta.name ? { title: String(meta.name).slice(0, 255) } : {}),
        ...(rating !== null ? { difficultyRating: rating, difficulty: mapCodeforcesDifficulty(rating) } : {}),
      },
    });
    updated += 1;
    linked += await linkTags(row.id, meta.tags || [], tagCache);
  }
  return { updated, linked };
}

const TOPIC_KEYWORD_RULES = [
  { tag: 'trees', pattern: /\b(tree|trees|subtree|lca|ancestor|diameter|leaf|leaves|forest)\b/i },
  { tag: 'graphs', pattern: /\b(graph|graphs|path|paths|shortest|bfs|dfs|dijkstra|cycle|edge|edges|vertex|vertices|connected|component|bipartite|scc|topological|flow|matching|maze|grid)\b/i },
  { tag: 'dp', pattern: /\b(dp|knapsack|subsequence|lis|lcs|ways|partition|state|memo|expected|probability|expectations)\b/i },
  { tag: 'strings', pattern: /\b(string|strings|palindrome|substring|prefix|suffix|anagram|lexicographical|char|characters|word|regex)\b/i },
  { tag: 'number theory', pattern: /\b(prime|primes|gcd|lcm|divisor|divisors|modulo|mod|factor|factors|coprime|remainder|totient)\b/i },
  { tag: 'combinatorics', pattern: /\b(permutation|permutations|combination|combinations|factorial|binomial|subset|subsets|arrange|arrangement)\b/i },
  { tag: 'geometry', pattern: /\b(point|points|line|lines|circle|circles|triangle|triangles|polygon|angle|distance|area|coordinate|coordinates|convex|rectangle|square)\b/i },
  { tag: 'bitmasks', pattern: /\b(xor|bit|bits|bitwise|binary|popcount|bitmask)\b/i },
  { tag: 'data structures', pattern: /\b(query|queries|segment|fenwick|heap|priority|stack|queue|deque|union|dsu|set|map|interval|intervals)\b/i },
  { tag: 'binary search', pattern: /\b(k-th|kth|median|bisect|binary search|minimize the maximum|maximize the minimum)\b/i },
  { tag: 'sorting', pattern: /\b(sort|sorted|sorting|order|ordering|inversion|inversions)\b/i },
  { tag: 'games', pattern: /\b(game|games|win|winner|lose|alice|bob|takahashi|aoki|turn|turns|nim)\b/i },
  { tag: 'greedy', pattern: /\b(greedy|minimum|maximum|optimal|minimize|maximize|operations|cost)\b/i },
  { tag: 'math', pattern: /\b(sum|sums|product|average|equation|digit|digits|integer|integers|even|odd|power|powers|matrix|arithmetic|sequence)\b/i },
];

function inferAtCoderTopicTags(title, problemId, difficulty) {
  const text = `${title || ''} ${problemId || ''}`;
  const matched = [];
  for (const rule of TOPIC_KEYWORD_RULES) {
    if (rule.pattern.test(text)) {
      matched.push(rule.tag);
    }
    if (matched.length >= 3) break;
  }

  if (matched.length > 0) return matched;

  // Fallback by problem slot / difficulty when title has no explicit topic keyword
  const slotMatch = String(problemId || '').match(/_([a-h])$/i);
  const slot = slotMatch ? slotMatch[1].toLowerCase() : '';
  if (slot === 'a' || difficulty === 'easy') return ['implementation', 'math'];
  if (slot === 'b') return ['implementation', 'brute force'];
  if (slot === 'c') return ['greedy', 'math'];
  if (slot === 'd') return ['dp', 'data structures'];
  if (slot === 'e' || slot === 'f' || difficulty === 'hard') return ['dp', 'graphs'];
  return ['implementation', 'greedy'];
}

async function enrichAtCoder(tagCache) {
  const dbProblems = await prisma.problem.findMany({
    where: { platform: 'atcoder' },
    select: { id: true, problemId: true },
  });
  if (dbProblems.length === 0) return { updated: 0, linked: 0 };

  // Remove old contest-series tags (abc, arc, agc, ahc, atcoder) from AtCoder problems
  const seriesTags = await prisma.tag.findMany({
    where: { name: { in: ['abc', 'arc', 'agc', 'ahc', 'atcoder'] } },
    select: { id: true },
  });
  if (seriesTags.length > 0) {
    await prisma.problemTag.deleteMany({
      where: {
        tagId: { in: seriesTags.map((t) => t.id) },
        problem: { platform: 'atcoder' },
      },
    });
  }

  const [problemsRes, modelsRes] = await Promise.all([
    axios.get('https://kenkoooo.com/atcoder/resources/problems.json', { timeout: 15000 }),
    axios.get('https://kenkoooo.com/atcoder/resources/problem-models.json', { timeout: 15000 }),
  ]);

  const probMap = new Map();
  for (const p of problemsRes.data || []) {
    if (p?.id) probMap.set(p.id, p);
  }
  const models = modelsRes.data || {};

  let updated = 0;
  let linked = 0;
  for (const row of dbProblems) {
    const meta = probMap.get(row.problemId);
    const model = models[row.problemId];
    const rawDiff = typeof model?.difficulty === 'number' ? Math.max(0, Math.round(model.difficulty)) : null;
    const difficulty = mapAtCoderDifficulty(rawDiff);

    if (meta || rawDiff !== null) {
      await prisma.problem.update({
        where: { id: row.id },
        data: {
          ...(meta?.title ? { title: String(meta.title).slice(0, 255) } : {}),
          ...(rawDiff !== null ? { difficultyRating: rawDiff, difficulty } : {}),
        },
      });
      updated += 1;
    }

    const topicTags = inferAtCoderTopicTags(meta?.title || row.problemId, row.problemId, difficulty);
    linked += await linkTags(row.id, topicTags, tagCache);
  }
  return { updated, linked };
}

async function enrichCodewars(tagCache, limit = 150) {
  const dbProblems = await prisma.problem.findMany({
    where: {
      platform: 'codewars',
      problemTags: { none: {} },
    },
    take: limit,
    select: { id: true, problemId: true },
  });
  if (dbProblems.length === 0) return { updated: 0, linked: 0 };

  let updated = 0;
  let linked = 0;
  const concurrency = 15;
  for (let i = 0; i < dbProblems.length; i += concurrency) {
    const batch = dbProblems.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async (row) => {
        try {
          const { data } = await axios.get(
            `https://www.codewars.com/api/v1/code-challenges/${encodeURIComponent(row.problemId)}`,
            { timeout: 6000 },
          );
          const rankId = typeof data?.rank?.id === 'number' ? data.rank.id : null;
          const difficulty = mapCodewarsDifficulty(rankId);
          if (data?.name || difficulty) {
            await prisma.problem.update({
              where: { id: row.id },
              data: {
                ...(data?.name ? { title: String(data.name).slice(0, 255) } : {}),
                ...(difficulty ? { difficulty } : {}),
              },
            });
            updated += 1;
          }
          if (Array.isArray(data?.tags) && data.tags.length > 0) {
            linked += await linkTags(row.id, data.tags, tagCache);
          }
        } catch {
          // Ignore individual missing/rate-limited katas
        }
      }),
    );
  }
  return { updated, linked };
}

async function main() {
  const tagCache = await getTagIdMap();
  console.log('Enriching Codeforces...');
  const cf = await enrichCodeforces(tagCache);
  console.log('Codeforces:', cf);

  console.log('Enriching AtCoder...');
  const ac = await enrichAtCoder(tagCache);
  console.log('AtCoder:', ac);

  console.log('Enriching Codewars (first 150 untagged)...');
  const cw = await enrichCodewars(tagCache, 150);
  console.log('Codewars:', cw);

  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
