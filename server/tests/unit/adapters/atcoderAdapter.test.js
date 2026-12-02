/**
 * tests/unit/adapters/atcoderAdapter.test.js
 * Layer: Tests / Unit / Adapters
 * Responsibility: Contract and unit tests for AtCoderAdapter using mocked HTTP responses.
 * Policy: Never make live outbound network requests in CI.
 */

const AtCoderAdapter = require('../../../src/integrations/adapters/atcoderAdapter');
const {
  RateLimitError,
  SourceUnavailableError,
  TimeoutError,
  InvalidHandleError,
  MalformedResponseError,
} = require('../../../src/integrations/adapters/errors');

describe('AtCoderAdapter (P2)', () => {
  let mockHttpClient;

  beforeEach(() => {
    AtCoderAdapter._resetRateLimitStateForTesting();
    mockHttpClient = {
      get: jest.fn(),
    };
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('reports accurate capabilities and default pacing', () => {
    const adapter = new AtCoderAdapter({ httpClient: mockHttpClient });
    expect(adapter.capabilities()).toMatchObject({
      profile: true,
      ownershipChallenge: false,
      submissions: true,
      ratingHistory: false,
      contests: true,
      verification: true,
      partialData: true,
      rateLimitDelayMs: 1500,
    });
    expect(adapter.timeoutMs).toBe(5000);
  });

  test('validates handles and rejects invalid formats', () => {
    const adapter = new AtCoderAdapter({ httpClient: mockHttpClient });
    expect(adapter.normalizeHandle('  chokudai  ')).toBe('chokudai');
    expect(() => adapter.normalizeHandle('')).toThrow(InvalidHandleError);
    expect(() => adapter.normalizeHandle('bad handle!')).toThrow(InvalidHandleError);
  });

  test('fetches and normalizes AtCoder profile with partial_data state and gzip header', async () => {
    mockHttpClient.get.mockResolvedValueOnce({
      data: { count: 667, rank: 4165 },
    });

    const adapter = new AtCoderAdapter({ httpClient: mockHttpClient, rateLimitDelayMs: 0 });
    const profile = await adapter.fetchProfile('chokudai');

    expect(mockHttpClient.get).toHaveBeenCalledWith(
      'https://kenkoooo.com/atcoder/atcoder-api/v3/user/ac_rank',
      {
        params: { user: 'chokudai' },
        timeout: 5000,
        headers: { 'Accept-Encoding': 'gzip' },
      }
    );
    expect(profile).toMatchObject({
      platform: 'atcoder',
      handle: 'chokudai',
      canonicalHandle: 'chokudai',
      rating: null,
      rank: 'AC Rank #4165',
      operationalState: 'partial_data',
      metadata: { acCount: 667, acRank: 4165 },
    });
  });

  test('fetches, filters by since, and normalizes submissions', async () => {
    mockHttpClient.get.mockResolvedValueOnce({
      data: [
        {
          id: 1001,
          epoch_second: 1700000000,
          problem_id: 'abc200_a',
          contest_id: 'abc200',
          user_id: 'chokudai',
          language: 'C++ (GCC 9.2.0)',
          point: 100,
          result: 'AC',
        },
        {
          id: 1002,
          epoch_second: 1700000500,
          problem_id: 'abc200_b',
          contest_id: 'abc200',
          user_id: 'chokudai',
          language: 'Python 3',
          point: 0,
          result: 'TLE',
        },
      ],
    });

    const adapter = new AtCoderAdapter({ httpClient: mockHttpClient, rateLimitDelayMs: 0 });
    const since = new Date(1700000100 * 1000);
    const submissions = await adapter.fetchSubmissions('chokudai', since);

    expect(mockHttpClient.get).toHaveBeenCalledWith(
      'https://kenkoooo.com/atcoder/atcoder-api/v3/user/submissions',
      expect.objectContaining({
        params: { user: 'chokudai', from_second: 1700000100 },
      })
    );
    expect(submissions).toHaveLength(1);
    expect(submissions[0]).toMatchObject({
      externalId: '1002',
      platform: 'atcoder',
      problemId: 'abc200_b',
      verdict: 'time_limit_exceeded',
      rawVerdict: 'TLE',
      language: 'Python 3',
      problem: {
        platform: 'atcoder',
        problemId: 'abc200_b',
        url: 'https://atcoder.jp/contests/abc200/tasks/abc200_b',
      },
    });
  });

  test('fetches and normalizes AtCoder contests', async () => {
    mockHttpClient.get.mockResolvedValueOnce({
      data: [
        {
          id: 'abc350',
          start_epoch_second: 1713614400,
          duration_second: 6000,
          title: 'AtCoder Beginner Contest 350',
        },
      ],
    });

    const adapter = new AtCoderAdapter({ httpClient: mockHttpClient, rateLimitDelayMs: 0 });
    const contests = await adapter.fetchContests();

    expect(contests).toHaveLength(1);
    expect(contests[0]).toMatchObject({
      externalId: 'abc350',
      platform: 'atcoder',
      name: 'AtCoder Beginner Contest 350',
      durationSeconds: 6000,
      url: 'https://atcoder.jp/contests/abc350',
      source: 'atcoder_problems',
    });
    expect(contests[0].startTime).toBeInstanceOf(Date);
  });

  test('maps 404, 429, 503, timeout, and malformed payloads to standardized adapter errors', async () => {
    const adapter = new AtCoderAdapter({
      httpClient: mockHttpClient,
      rateLimitDelayMs: 0,
      maxRetries: 0,
    });

    mockHttpClient.get.mockRejectedValueOnce({ response: { status: 404 } });
    await expect(adapter.fetchProfile('unknown_user')).rejects.toThrow(InvalidHandleError);

    mockHttpClient.get.mockRejectedValueOnce({ response: { status: 429, headers: {} } });
    await expect(adapter.fetchProfile('chokudai')).rejects.toThrow(RateLimitError);

    mockHttpClient.get.mockRejectedValueOnce({ response: { status: 503 } });
    await expect(adapter.fetchProfile('chokudai')).rejects.toThrow(SourceUnavailableError);

    mockHttpClient.get.mockRejectedValueOnce({ code: 'ECONNABORTED', message: 'timeout of 5000ms exceeded' });
    await expect(adapter.fetchProfile('chokudai')).rejects.toThrow(TimeoutError);

    mockHttpClient.get.mockResolvedValueOnce({ data: 'not-an-array' });
    await expect(adapter.fetchSubmissions('chokudai')).rejects.toThrow(MalformedResponseError);
  });
});
