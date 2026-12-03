const ManualImportAdapter = require('../../../src/integrations/adapters/manualImportAdapter');

const adapter = new ManualImportAdapter();
const record = {
  submissionId: '123',
  problemId: 'two-sum',
  title: 'Two Sum',
  verdict: 'Accepted',
  submittedAt: '2025-01-15T09:30:00+05:30',
};
const header = 'submissionId,problemId,title,verdict,submittedAt';
const json = (rows) => adapter.parseExportFile(Buffer.from(JSON.stringify(rows)), 'json', 'leetcode');

describe('manual import adapter', () => {
  test('normalizes LeetCode JSON and deduplicates repeated rows', async () => {
    const result = await json([record, record]);
    expect(result.rowCount).toBe(2);
    expect(result.submissions).toEqual([{
      externalId: '123',
      verdict: 'ACCEPTED',
      submittedAt: new Date('2025-01-15T04:00:00Z'),
      language: null,
      problem: {
        problemId: 'two-sum',
        title: 'Two Sum',
        difficulty: null,
        url: 'https://leetcode.com/problems/two-sum',
      },
    }]);
  });

  test('normalizes CodeChef CSV with UTF-8 BOM, CRLF, multiline fields and escaped quotes', async () => {
    const csv = Buffer.from('\uFEFF' + header + '\r\n123,flow001,"Add, ""Two""\r\nNumbers",WA,2025-01-15T04:00:00Z\r\n');
    const result = await adapter.parseExportFile(csv, 'csv', 'codechef');
    expect(result.submissions).toHaveLength(1);
    expect(result.submissions[0]).toMatchObject({
      verdict: 'WRONG_ANSWER',
      problem: { problemId: 'FLOW001', title: 'Add, "Two"\r\nNumbers', url: 'https://www.codechef.com/problems/FLOW001' },
    });
  });

  test.each([
    ['codechef', 'json', { ...record, problemId: 'FLOW001' }, 'FLOW001'],
    ['leetcode', 'csv', header + '\n123,two-sum,Two Sum,AC,2025-01-15T04:00:00Z', 'two-sum'],
  ])('also imports %s from %s', async (platform, format, contents, problemId) => {
    const file = Buffer.from(format === 'json' ? JSON.stringify([contents]) : contents);
    const result = await adapter.parseExportFile(file, format, platform);
    expect(result.submissions[0].problem.problemId).toBe(problemId);
  });

  test.each([
    [{ submittedAt: '2025-02-30T12:00:00Z' }, 'real ISO 8601'],
    [{ submittedAt: '2025-01-15T12:00:00' }, 'UTC offset'],
    [{ submittedAt: '2999-01-15T12:00:00Z' }, 'in the future'],
    [{ verdict: 'UNKNOWN' }, 'not a supported'],
    [{ problemId: '../two-sum' }, 'problem slug'],
    [{ submissionId: '' }, 'submissionId must be text'],
  ])('rejects an invalid record and identifies its position', async (overrides, message) => {
    await expect(json([record, { ...record, ...overrides }])).rejects.toThrow(
      new RegExp(`^JSON item 2: .*${message}`, 'i')
    );
  });

  test('rejects conflicting duplicate IDs, unsupported inputs and missing CSV columns', async () => {
    await expect(json([record, { ...record, verdict: 'WA' }])).rejects.toThrow('different data');
    await expect(adapter.parseExportFile(Buffer.from('{'), 'json', 'leetcode')).rejects.toThrow('invalid JSON');
    await expect(adapter.parseExportFile(Buffer.from(header + '\n123,FLOW001,"unclosed'), 'csv', 'codechef')).rejects.toThrow('invalid quoting');
    await expect(adapter.parseExportFile(Buffer.from('submissionId,title\n123,Example'), 'csv', 'codechef')).rejects.toThrow('CSV header');
    await expect(adapter.parseExportFile(Buffer.from([0xc3]), 'json', 'leetcode')).rejects.toThrow('UTF-8');
    await expect(adapter.parseExportFile(Buffer.from('[]'), 'json', 'codeforces')).rejects.toThrow('Select LeetCode or CodeChef');
  });
});
