/**
 * tests/unit/adapters/codewarsAdapter.test.js
 * Layer: Tests / Unit / Adapters
 * Responsibility: Contract and unit tests for CodewarsAdapter using mocked HTTP responses.
 * Policy: Never make live outbound network requests in CI.
 */

const CodewarsAdapter = require('../../../src/integrations/adapters/codewarsAdapter');
const {
  RateLimitError,
  SourceUnavailableError,
  TimeoutError,
  InvalidHandleError,
  MalformedResponseError,
} = require('../../../src/integrations/adapters/errors');

describe('CodewarsAdapter (P2)', () => {
  let mockHttpClient;

  beforeEach(() => {
    CodewarsAdapter._resetRateLimitStateForTesting();
    mockHttpClient = {
      get: jest.fn(),
    };
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('reports accurate capabilities', () => {
    const adapter = new CodewarsAdapter({ httpClient: mockHttpClient });
    expect(adapter.capabilities()).toMatchObject({
      profile: true,
      ownershipChallenge: false,
      submissions: true,
      ratingHistory: false,
      contests: false,
      verification: true,
      partialData: true,
      rateLimitDelayMs: 1000,
    });
  });

  test('fetches and normalizes Codewars user profile', async () => {
    mockHttpClient.get.mockResolvedValueOnce({
      data: {
        username: 'g964',
        name: 'G964',
        honor: 12050,
        ranks: {
          overall: { rank: -1, name: '1 kyu', color: 'purple', score: 4200 },
        },
        codeChallenges: { totalCompleted: 512 },
      },
    });

    const adapter = new CodewarsAdapter({ httpClient: mockHttpClient, rateLimitDelayMs: 0 });
    const profile = await adapter.fetchProfile('  g964  ');

    expect(mockHttpClient.get).toHaveBeenCalledWith(
      'https://www.codewars.com/api/v1/users/g964',
      { timeout: 5000 }
    );
    expect(profile).toMatchObject({
      platform: 'codewars',
      handle: 'g964',
      canonicalHandle: 'g964',
      displayName: 'G964',
      rating: 4200,
      rank: '1 kyu',
      operationalState: 'partial_data',
      metadata: { honor: 12050, totalCompleted: 512 },
    });
  });

  test('paginates completed katas and filters by since', async () => {
    mockHttpClient.get
      .mockResolvedValueOnce({
        data: {
          totalPages: 2,
          totalItems: 3,
          data: [
            {
              id: 'kata-3',
              name: 'Latest Kata',
              slug: 'latest-kata',
              completedAt: '2026-12-01T12:00:00.000Z',
              completedLanguages: ['typescript', 'javascript'],
            },
            {
              id: 'kata-2',
              name: 'Second Kata',
              slug: 'second-kata',
              completedAt: '2026-11-30T12:00:00.000Z',
              completedLanguages: ['python'],
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        data: {
          totalPages: 2,
          totalItems: 3,
          data: [
            {
              id: 'kata-1',
              name: 'Older Kata',
              slug: 'older-kata',
              completedAt: '2026-11-10T12:00:00.000Z',
              completedLanguages: ['cpp'],
            },
          ],
        },
      });

    const adapter = new CodewarsAdapter({ httpClient: mockHttpClient, rateLimitDelayMs: 0 });
    const since = new Date('2026-11-20T00:00:00.000Z');
    const submissions = await adapter.fetchSubmissions('g964', since);

    expect(mockHttpClient.get).toHaveBeenCalledTimes(2);
    expect(submissions).toHaveLength(2);
    expect(submissions[0]).toMatchObject({
      externalId: 'kata-3',
      platform: 'codewars',
      problemId: 'kata-3',
      title: 'Latest Kata',
      verdict: 'accepted',
      rawVerdict: 'COMPLETED',
      language: 'typescript',
      problem: {
        platform: 'codewars',
        url: 'https://www.codewars.com/kata/latest-kata',
      },
    });
  });

  test('maps 404, 429, 503, timeout, and malformed payloads to standardized adapter errors', async () => {
    const adapter = new CodewarsAdapter({
      httpClient: mockHttpClient,
      rateLimitDelayMs: 0,
      maxRetries: 0,
    });

    mockHttpClient.get.mockRejectedValueOnce({ response: { status: 404 } });
    await expect(adapter.fetchProfile('missing_cw_user')).rejects.toThrow(InvalidHandleError);

    mockHttpClient.get.mockRejectedValueOnce({ response: { status: 429, headers: {} } });
    await expect(adapter.fetchProfile('g964')).rejects.toThrow(RateLimitError);

    mockHttpClient.get.mockRejectedValueOnce({ response: { status: 502 } });
    await expect(adapter.fetchProfile('g964')).rejects.toThrow(SourceUnavailableError);

    mockHttpClient.get.mockRejectedValueOnce({ code: 'ETIMEDOUT', message: 'timeout' });
    await expect(adapter.fetchProfile('g964')).rejects.toThrow(TimeoutError);

    mockHttpClient.get.mockResolvedValueOnce({ data: { unexpected: true } });
    await expect(adapter.fetchProfile('g964')).rejects.toThrow(MalformedResponseError);
  });
});
