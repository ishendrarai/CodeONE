/**
 * src/integrations/adapters/atcoderAdapter.js
 * Layer: Integrations / Adapters
 * Responsibility: Priority 2 Third-party API adapter for AtCoder (via AtCoder Problems / kenkoooo API).
 * Policy & Pacing: Enforces >=1500ms serialized delay between calls and Accept-Encoding: gzip;
 *                  reports 'partial_data' because contest rating history is not sourced here.
 * Interaction: Injected into syncService and platformAccountService via adapter registry.
 */

const PlatformAdapter = require('./PlatformAdapter');
const { AdapterHttpClient, resetPlatformQueue } = require('./httpClient');
const { InvalidHandleError, MalformedResponseError } = require('./errors');

const DEFAULT_BASE_URL = 'https://kenkoooo.com/atcoder/atcoder-api/v3';
const DEFAULT_CONTESTS_URL = 'https://kenkoooo.com/atcoder/resources/contests.json';
const DEFAULT_RATE_LIMIT_DELAY_MS = 1500;
const DEFAULT_TIMEOUT_MS = 5000;
const ATCODER_PAGE_SIZE = 500;
const DEFAULT_MAX_PAGES = 20;

function mapVerdict(result) {
  switch (String(result || '').toUpperCase()) {
    case 'AC':
      return 'accepted';
    case 'WA':
      return 'wrong_answer';
    case 'TLE':
      return 'time_limit_exceeded';
    case 'MLE':
      return 'memory_limit_exceeded';
    case 'RE':
      return 'runtime_error';
    case 'CE':
      return 'compilation_error';
    default:
      return 'other';
  }
}

class AtCoderAdapter extends PlatformAdapter {
  constructor(options = {}) {
    super('atcoder');
    this.baseUrl = (options.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.contestsUrl = options.contestsUrl || DEFAULT_CONTESTS_URL;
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
      defaultHeaders: { 'Accept-Encoding': 'gzip' },
    });
  }

  capabilities() {
    return {
      profile: true,
      ownershipChallenge: false,
      submissions: true,
      ratingHistory: false, // Third-party API provides partial/stats data only
      contests: true,
      verification: true,
      partialData: true,
      rateLimitDelayMs: this.rateLimitDelayMs,
      supportsIncrementalSync: true,
    };
  }

  normalizeHandle(handle) {
    const clean = super.normalizeHandle(handle);
    if (!/^[a-zA-Z0-9_]{2,32}$/.test(clean)) {
      throw new InvalidHandleError(
        this.platformName,
        clean,
        'Invalid AtCoder handle format.'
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
    const payload = await this.client.get('user/ac_rank', {
      params: { user: cleanHandle },
      mapHttpError: (err) => {
        if (err.response?.status === 404) {
          return new InvalidHandleError(this.platformName, cleanHandle, 'AtCoder user profile not found.');
        }
        return null;
      },
    });

    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new MalformedResponseError(this.platformName, 'AtCoder API returned an invalid profile payload.');
    }

    const acCount = typeof payload.count === 'number' ? payload.count : null;
    const acRank = typeof payload.rank === 'number' ? payload.rank : null;

    return {
      platform: this.platformName,
      handle: cleanHandle,
      canonicalHandle: cleanHandle,
      rating: null,
      rank: acRank !== null ? `AC Rank #${acRank}` : null,
      profileUrl: `https://atcoder.jp/users/${encodeURIComponent(cleanHandle)}`,
      fetchedAt: new Date(),
      operationalState: 'partial_data',
      metadata: {
        acCount,
        acRank,
      },
    };
  }

  async fetchSubmissions(handle, since = null) {
    const cleanHandle = this.normalizeHandle(handle);
    const sinceMs = since instanceof Date && !Number.isNaN(since.getTime()) ? since.getTime() : null;
    let fromSecond = sinceMs !== null ? Math.max(0, Math.floor(sinceMs / 1000)) : 0;

    const seenIds = new Set();
    const normalized = [];

    for (let page = 0; page < this.maxPages; page += 1) {
      const batch = await this.client.get('user/submissions', {
        params: { user: cleanHandle, from_second: fromSecond },
        mapHttpError: (err) => {
          if (err.response?.status === 404) {
            return new InvalidHandleError(this.platformName, cleanHandle, 'AtCoder user not found.');
          }
          return null;
        },
      });

      if (!Array.isArray(batch)) {
        throw new MalformedResponseError(this.platformName, 'Expected array in AtCoder user/submissions result.');
      }

      if (batch.length === 0) {
        break;
      }

      let maxEpoch = fromSecond;
      for (const sub of batch) {
        if (!sub || typeof sub !== 'object' || sub.id == null || !sub.problem_id) {
          continue;
        }
        if (typeof sub.epoch_second !== 'number' || Number.isNaN(sub.epoch_second)) {
          continue;
        }
        if (sub.epoch_second > maxEpoch) {
          maxEpoch = sub.epoch_second;
        }

        const externalId = String(sub.id);
        if (seenIds.has(externalId)) {
          continue;
        }
        seenIds.add(externalId);

        const submittedAt = new Date(sub.epoch_second * 1000);
        if (Number.isNaN(submittedAt.getTime())) {
          continue;
        }
        if (sinceMs !== null && submittedAt.getTime() <= sinceMs) {
          continue;
        }

        const problemId = String(sub.problem_id);
        const contestId = typeof sub.contest_id === 'string' && sub.contest_id ? sub.contest_id : 'unknown';
        const url =
          contestId !== 'unknown'
            ? `https://atcoder.jp/contests/${encodeURIComponent(contestId)}/tasks/${encodeURIComponent(problemId)}`
            : `https://atcoder.jp/tasks/${encodeURIComponent(problemId)}`;

        normalized.push({
          externalId,
          platform: this.platformName,
          problemId,
          title: problemId,
          verdict: mapVerdict(sub.result),
          rawVerdict: typeof sub.result === 'string' ? sub.result : 'UNKNOWN',
          language: typeof sub.language === 'string' && sub.language.trim() ? sub.language : null,
          submittedAt,
          problem: {
            platform: this.platformName,
            problemId,
            title: problemId,
            difficulty: null,
            difficultyRating: null,
            url,
            tags: [],
          },
        });
      }

      if (batch.length < ATCODER_PAGE_SIZE || maxEpoch < fromSecond) {
        break;
      }
      const nextFromSecond = maxEpoch + 1;
      if (nextFromSecond <= fromSecond) {
        break;
      }
      fromSecond = nextFromSecond;
    }

    return normalized;
  }

  async fetchRatingHistory(_handle) {
    return [];
  }

  async fetchContests() {
    const payload = await this.client.get(this.contestsUrl);
    if (!Array.isArray(payload)) {
      throw new MalformedResponseError(this.platformName, 'Expected array in AtCoder contests result.');
    }

    return payload
      .filter((c) => c && typeof c === 'object' && c.id != null && typeof c.start_epoch_second === 'number')
      .map((c) => ({
        externalId: String(c.id),
        platform: this.platformName,
        name: typeof c.title === 'string' && c.title ? c.title : `AtCoder Contest ${c.id}`,
        startTime: new Date(c.start_epoch_second * 1000),
        durationSeconds: typeof c.duration_second === 'number' ? c.duration_second : 0,
        url: `https://atcoder.jp/contests/${encodeURIComponent(c.id)}`,
        source: 'atcoder_problems',
      }));
  }

  static _resetRateLimitStateForTesting() {
    resetPlatformQueue('atcoder');
  }
}

module.exports = AtCoderAdapter;
