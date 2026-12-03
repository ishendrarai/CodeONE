/**
 * src/integrations/adapters/codewarsAdapter.js
 * Layer: Integrations / Adapters
 * Responsibility: Priority 2 Official API v1 adapter for Codewars (https://www.codewars.com/api/v1).
 * Policy & Pacing: Official minimal API; declares 'partial_data' because failed attempts and
 *                  contest ratings are omitted by Codewars.
 * Interaction: Injected into syncService and platformAccountService via adapter registry.
 */

const PlatformAdapter = require('./PlatformAdapter');
const { AdapterHttpClient, resetPlatformQueue } = require('./httpClient');
const { InvalidHandleError, MalformedResponseError } = require('./errors');

const DEFAULT_BASE_URL = 'https://www.codewars.com/api/v1';
const DEFAULT_RATE_LIMIT_DELAY_MS = 1000;
const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_MAX_PAGES = 20;

class CodewarsAdapter extends PlatformAdapter {
  constructor(options = {}) {
    super('codewars');
    this.baseUrl = (options.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.rateLimitDelayMs = options.rateLimitDelayMs ?? DEFAULT_RATE_LIMIT_DELAY_MS;
    this.maxPages = options.maxPages ?? DEFAULT_MAX_PAGES;
    this.client = new AdapterHttpClient({
      platformName: this.platformName,
      baseUrl: this.baseUrl,
      httpClient: options.httpClient,
      timeoutMs: this.timeoutMs,
      rateLimitDelayMs: this.rateLimitDelayMs,
      maxRetries: options.maxRetries,
      retryBaseDelayMs: options.retryBaseDelayMs,
      maxRetryDelayMs: options.maxRetryDelayMs,
      randomFn: options.randomFn,
    });
  }

  capabilities() {
    return {
      profile: true,
      ownershipChallenge: false,
      submissions: true, // Completed katas only
      ratingHistory: false,
      contests: false,
      verification: true,
      partialData: true,
      rateLimitDelayMs: this.rateLimitDelayMs,
      supportsIncrementalSync: true,
    };
  }

  normalizeHandle(handle) {
    const clean = super.normalizeHandle(handle);
    if (!/^[a-zA-Z0-9_.-]{2,64}$/.test(clean)) {
      throw new InvalidHandleError(
        this.platformName,
        clean,
        'Invalid Codewars handle format.'
      );
    }
    return clean;
  }

  async verifyOwnership(handle, challengeCode) {
    void challengeCode;
    return { verified: false, canonicalHandle: this.normalizeHandle(handle) };
  }

  async fetchProfile(handle) {
    const cleanHandle = this.normalizeHandle(handle);
    const payload = await this.client.get(`users/${encodeURIComponent(cleanHandle)}`, {
      mapHttpError: (err) => {
        if (err.response?.status === 404) {
          return new InvalidHandleError(this.platformName, cleanHandle, 'Codewars user profile not found.');
        }
        return null;
      },
    });

    if (payload && typeof payload === 'object' && payload.success === false && /not found/i.test(String(payload.reason || ''))) {
      throw new InvalidHandleError(this.platformName, cleanHandle, 'Codewars user profile not found.');
    }

    if (!payload || typeof payload !== 'object' || typeof payload.username !== 'string') {
      throw new MalformedResponseError(this.platformName, 'Codewars API returned an invalid user profile payload.');
    }

    const overall = payload.ranks?.overall;
    const rankName = typeof overall?.name === 'string' && overall.name.trim() ? overall.name.trim() : null;
    const score = typeof overall?.score === 'number' ? overall.score : null;
    const honor = typeof payload.honor === 'number' ? payload.honor : null;

    return {
      platform: this.platformName,
      handle: payload.username,
      canonicalHandle: payload.username,
      displayName: typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : null,
      rating: score ?? honor,
      rank: rankName,
      profileUrl: `https://www.codewars.com/users/${encodeURIComponent(payload.username)}`,
      fetchedAt: new Date(),
      operationalState: 'partial_data',
      metadata: {
        honor,
        totalCompleted: payload.codeChallenges?.totalCompleted ?? null,
      },
    };
  }

  async fetchSubmissions(handle, since = null) {
    const cleanHandle = this.normalizeHandle(handle);
    const sinceMs = since instanceof Date && !Number.isNaN(since.getTime()) ? since.getTime() : null;

    const seenIds = new Set();
    const normalized = [];

    for (let page = 0; page < this.maxPages; page += 1) {
      const payload = await this.client.get(
        `users/${encodeURIComponent(cleanHandle)}/code-challenges/completed`,
        {
          params: { page },
          mapHttpError: (err) => {
            if (err.response?.status === 404) {
              return new InvalidHandleError(this.platformName, cleanHandle, 'Codewars user profile not found.');
            }
            return null;
          },
        }
      );

      if (!payload || typeof payload !== 'object' || !Array.isArray(payload.data)) {
        throw new MalformedResponseError(
          this.platformName,
          'Expected paginated data array from Codewars completed challenges API.'
        );
      }

      if (payload.data.length === 0) {
        break;
      }

      let reachedOlderThanSince = false;

      for (const item of payload.data) {
        if (!item || typeof item !== 'object' || !item.id || !item.completedAt) {
          continue;
        }

        const submittedAt = new Date(item.completedAt);
        if (Number.isNaN(submittedAt.getTime())) {
          continue;
        }

        if (sinceMs !== null && submittedAt.getTime() <= sinceMs) {
          reachedOlderThanSince = true;
          continue;
        }

        const kataId = String(item.id);
        if (seenIds.has(kataId)) {
          continue;
        }
        seenIds.add(kataId);

        const title = typeof item.name === 'string' && item.name.trim() ? item.name.trim() : kataId;
        const slugOrId = typeof item.slug === 'string' && item.slug.trim() ? item.slug.trim() : kataId;
        const language =
          Array.isArray(item.completedLanguages) && typeof item.completedLanguages[0] === 'string'
            ? item.completedLanguages[0]
            : null;

        normalized.push({
          externalId: kataId,
          platform: this.platformName,
          problemId: kataId,
          title,
          verdict: 'accepted',
          rawVerdict: 'COMPLETED',
          language,
          submittedAt,
          problem: {
            platform: this.platformName,
            problemId: kataId,
            title,
            difficulty: null,
            difficultyRating: null,
            url: `https://www.codewars.com/kata/${encodeURIComponent(slugOrId)}`,
            tags: [],
          },
        });
      }

      const totalPages = typeof payload.totalPages === 'number' ? payload.totalPages : page + 1;
      if (reachedOlderThanSince || page + 1 >= totalPages) {
        break;
      }
    }

    return normalized;
  }

  async fetchRatingHistory(_handle) {
    return [];
  }

  async fetchContests() {
    return [];
  }

  static _resetRateLimitStateForTesting() {
    resetPlatformQueue('codewars');
  }
}

module.exports = CodewarsAdapter;
