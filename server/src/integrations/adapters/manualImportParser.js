// Manual imports use CodeONE's submission template for either platform.
const AppError = require('../../utils/appError');
const { ERROR_CODES } = require('../../utils/constants');

const PLATFORM_PROBLEMS = new Map([
  ['leetcode', { id: /^[a-z0-9]+(?:-[a-z0-9]+)*$/, baseUrl: 'https://leetcode.com/problems/' }],
  ['codechef', { id: /^[A-Z0-9][A-Z0-9_-]*$/, baseUrl: 'https://www.codechef.com/problems/' }],
]);
const MAX_ROWS = 500;
const REQUIRED_FIELDS = ['submissionId', 'problemId', 'title', 'verdict', 'submittedAt'];
const FIELDS = [...REQUIRED_FIELDS, 'language', 'difficulty'];
const VERDICTS = new Set([
  'ACCEPTED', 'WRONG_ANSWER', 'TIME_LIMIT_EXCEEDED', 'MEMORY_LIMIT_EXCEEDED',
  'RUNTIME_ERROR', 'COMPILATION_ERROR', 'PARTIAL', 'OTHER',
]);
const VERDICT_ALIASES = new Map([
  ['AC', 'ACCEPTED'], ['OK', 'ACCEPTED'], ['WA', 'WRONG_ANSWER'],
  ['TLE', 'TIME_LIMIT_EXCEEDED'], ['MLE', 'MEMORY_LIMIT_EXCEEDED'],
  ['RE', 'RUNTIME_ERROR'], ['CE', 'COMPILATION_ERROR'],
]);

function invalid(message) {
  return new AppError(message, 400, ERROR_CODES.VALIDATION_ERROR);
}

function readCsv(text) {
  const records = [];
  const field = /"((?:[^"]|"")*)"|([^",\r\n]*)/y;
  let cursor = 0;
  let cells = [];
  while (cursor <= text.length) {
    field.lastIndex = cursor;
    const match = field.exec(text);
    if (!match) throw invalid('CSV contains an invalid field.');
    cells.push(match[1] === undefined ? match[2] : match[1].replaceAll('""', '"'));
    cursor = field.lastIndex;
    if (text[cursor] === ',') {
      cursor += 1;
      continue;
    }
    if (cursor < text.length && !/[\r\n]/.test(text[cursor])) {
      throw invalid(`CSV record ${records.length + 1} has invalid quoting.`);
    }
    if (cells.length > 1 || cells[0].trim()) {
      records.push(cells);
      if (records.length > MAX_ROWS + 1) throw invalid(`Import up to ${MAX_ROWS} submissions at a time.`);
    }
    if (text[cursor] === '\r' && text[cursor + 1] === '\n') cursor += 1;
    cursor += 1;
    cells = [];
  }

  const [header, ...data] = records;
  const names = header?.map((name) => name.trim()) || [];
  if (
    !REQUIRED_FIELDS.every((name) => names.includes(name)) ||
    names.some((name) => !FIELDS.includes(name)) ||
    new Set(names).size !== names.length
  ) {
    throw invalid('CSV header must use the columns in the CodeONE import template.');
  }
  return data.map((values, index) => {
    if (values.length !== names.length) {
      throw invalid(`CSV record ${index + 2} has ${values.length} fields. Expected ${names.length}.`);
    }
    return Object.fromEntries(names.map((name, position) => [name, values[position]]));
  });
}

function readJson(text) {
  let records;
  try {
    records = JSON.parse(text);
  } catch {
    throw invalid('The file contains invalid JSON.');
  }
  if (!Array.isArray(records)) throw invalid('JSON must contain an array of submission objects.');
  return records;
}

function readString(row, name, limit, required = true) {
  const value = row[name];
  if (!required && (value == null || value === '')) return null;
  if (typeof value !== 'string' || !value.trim() || value.trim().length > limit || value.includes('\0')) {
    throw invalid(`${name} must be text between 1 and ${limit} characters.`);
  }
  return value.trim();
}

function readTimestamp(row, now) {
  const value = readString(row, 'submittedAt', 40);
  const parts = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value);
  const instant = new Date(value);
  if (!parts || Number.isNaN(instant.getTime()) || instant.getUTCFullYear() < 1 ||
      new Date(`${parts[1]}T00:00:00Z`).toISOString().slice(0, 10) !== parts[1]) {
    throw invalid('submittedAt must be a real ISO 8601 timestamp with Z or a UTC offset.');
  }
  if (instant > now) throw invalid('submittedAt cannot be in the future.');
  return instant;
}

function normalizeSubmission(row, platform, platformProblem, now) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) throw invalid('Expected a submission object.');
  if (Object.keys(row).some((name) => !FIELDS.includes(name))) {
    throw invalid('Use only the fields in the CodeONE import template.');
  }

  const externalId = readString(row, 'submissionId', 100);
  const rawProblemId = readString(row, 'problemId', 100);
  const problemId = platform === 'leetcode' ? rawProblemId.toLowerCase() : rawProblemId.toUpperCase();
  if (!platformProblem.id.test(problemId)) {
    throw invalid(platform === 'leetcode' ? 'problemId must be a LeetCode problem slug.' : 'problemId must be a CodeChef problem code.');
  }
  const verdictKey = readString(row, 'verdict', 30).toUpperCase().replaceAll(/[ -]+/g, '_');
  const verdict = VERDICT_ALIASES.get(verdictKey) || verdictKey;
  if (!VERDICTS.has(verdict)) throw invalid('verdict is not a supported submission result.');

  const difficulty = readString(row, 'difficulty', 20, false)?.toLowerCase() || null;
  if (difficulty && !['easy', 'medium', 'hard'].includes(difficulty)) {
    throw invalid('difficulty must be easy, medium, or hard.');
  }

  return {
    externalId,
    verdict,
    submittedAt: readTimestamp(row, now),
    language: readString(row, 'language', 50, false),
    problem: {
      problemId,
      title: readString(row, 'title', 255),
      difficulty,
      url: `${platformProblem.baseUrl}${problemId}`,
    },
  };
}

function parseManualImport(fileBuffer, format, platform, now = new Date()) {
  const platformProblem = PLATFORM_PROBLEMS.get(platform);
  if (!platformProblem) throw invalid('Select LeetCode or CodeChef.');
  if (format !== 'json' && format !== 'csv') throw invalid('Choose a JSON or CSV file.');
  if (!Buffer.isBuffer(fileBuffer) || !fileBuffer.length) throw invalid('Choose a non-empty JSON or CSV file.');

  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(fileBuffer);
  } catch {
    throw invalid('Save the file as UTF-8 and try again.');
  }

  const rows = format === 'json' ? readJson(text) : readCsv(text);
  if (!rows.length || rows.length > MAX_ROWS) {
    throw invalid(`Include between 1 and ${MAX_ROWS} submissions.`);
  }

  const seen = new Map();
  const submissions = [];
  for (const [index, row] of rows.entries()) {
    try {
      const submission = normalizeSubmission(row, platform, platformProblem, now);
      const prior = seen.get(submission.externalId);
      if (prior && JSON.stringify(prior) !== JSON.stringify(submission)) {
        throw invalid('This submissionId appears more than once with different data.');
      }
      if (!prior) {
        seen.set(submission.externalId, submission);
        submissions.push(submission);
      }
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      const location = format === 'json' ? `JSON item ${index + 1}` : `CSV record ${index + 2}`;
      throw invalid(`${location}: ${error.message}`);
    }
  }

  return { submissions, rowCount: rows.length };
}

module.exports = parseManualImport;
