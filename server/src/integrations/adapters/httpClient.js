/**
 * src/integrations/adapters/httpClient.js
 * Layer: Integrations / Adapters
 * Responsibility: Shared serialized HTTP client providing per-platform rate-limit pacing,
 *                 request timeouts, bounded exponential backoff with jitter, and standardized
 *                 PlatformAdapterError mapping for external platform connectors.
 */

const axios = require('axios');
const {
  RateLimitError,
  SourceUnavailableError,
  TimeoutError,
  InvalidHandleError,
} = require('./errors');

const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_RATE_LIMIT_DELAY_MS = 1000;
const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_RETRY_BASE_DELAY_MS = 500;
const DEFAULT_MAX_RETRY_DELAY_MS = 8000;

// Module-level queues keyed by platformName so independent adapters stay isolated
// while concurrent requests to the same upstream platform honor its pacing delay.
const platformQueues = new Map();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getQueueState(platformName) {
  if (!platformQueues.has(platformName)) {
    platformQueues.set(platformName, { queue: Promise.resolve(), lastRequestAt: 0 });
  }
  return platformQueues.get(platformName);
}

function resetPlatformQueue(platformName) {
  if (platformName) {
    platformQueues.set(platformName, { queue: Promise.resolve(), lastRequestAt: 0 });
  } else {
    platformQueues.clear();
  }
}

class AdapterHttpClient {
  constructor(options = {}) {
    this.platformName = options.platformName || 'unknown';
    this.baseUrl = (options.baseUrl || '').replace(/\/+$/, '');
    this.httpClient = options.httpClient || axios;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.rateLimitDelayMs = options.rateLimitDelayMs ?? DEFAULT_RATE_LIMIT_DELAY_MS;
    this.maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
    this.retryBaseDelayMs = options.retryBaseDelayMs ?? DEFAULT_RETRY_BASE_DELAY_MS;
    this.maxRetryDelayMs = options.maxRetryDelayMs ?? DEFAULT_MAX_RETRY_DELAY_MS;
    this.defaultHeaders = options.defaultHeaders || {};
    this.randomFn = options.randomFn || Math.random;
  }

  _calculateBackoffDelayMs(attempt, err) {
    const rateLimitFloor = err instanceof RateLimitError ? err.retryAfterMs || 0 : 0;
    const base = Math.max(this.retryBaseDelayMs, rateLimitFloor);
    const exponential = base * Math.pow(2, attempt);
    const capped = Math.min(exponential, this.maxRetryDelayMs);
    const jitterFactor = 0.5 + this.randomFn() * 0.5;
    return Math.round(capped * jitterFactor);
  }

  _enqueueOnce(url, requestConfig, mapHttpError) {
    const state = getQueueState(this.platformName);
    const task = state.queue.then(async () => {
      const now = Date.now();
      const elapsed = now - state.lastRequestAt;
      if (state.lastRequestAt > 0 && elapsed < this.rateLimitDelayMs) {
        await sleep(this.rateLimitDelayMs - elapsed);
      }
      state.lastRequestAt = Date.now();
      return this._executeGet(url, requestConfig, mapHttpError);
    });

    state.queue = task.catch(() => {});
    return task;
  }

  async _executeGet(url, requestConfig, mapHttpError) {
    try {
      const response = await this.httpClient.get(url, requestConfig);
      return response?.data;
    } catch (err) {
      if (typeof mapHttpError === 'function') {
        const mapped = mapHttpError(err);
        if (mapped) throw mapped;
      }

      if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT' || /timeout/i.test(err.message || '')) {
        throw new TimeoutError(this.platformName, this.timeoutMs, `${this.platformName} API request timed out.`);
      }

      const status = err.response?.status;
      if (status === 429) {
        const retryAfterHeader = err.response?.headers?.['retry-after'];
        const parsedSeconds = Number(retryAfterHeader);
        const retryAfterMs =
          Number.isFinite(parsedSeconds) && parsedSeconds > 0
            ? Math.min(parsedSeconds * 1000, this.maxRetryDelayMs)
            : this.rateLimitDelayMs;
        throw new RateLimitError(this.platformName, `${this.platformName} API rate limit exceeded.`, retryAfterMs);
      }

      if (status === 404) {
        throw new InvalidHandleError(
          this.platformName,
          requestConfig?.params?.user || '',
          `${this.platformName} resource or handle not found.`
        );
      }

      if (status >= 500) {
        throw new SourceUnavailableError(
          this.platformName,
          `${this.platformName} API returned HTTP ${status}.`
        );
      }

      if (status && status >= 400) {
        throw new SourceUnavailableError(
          this.platformName,
          `${this.platformName} API rejected request with HTTP ${status}.`
        );
      }

      throw new SourceUnavailableError(
        this.platformName,
        `Network failure contacting ${this.platformName} API: ${err.message || 'Unknown error'}`
      );
    }
  }

  async get(endpointOrUrl, { params, headers, mapHttpError } = {}) {
    const url = /^https?:\/\//i.test(endpointOrUrl)
      ? endpointOrUrl
      : `${this.baseUrl}/${String(endpointOrUrl).replace(/^\/+/, '')}`;

    const mergedHeaders = { ...this.defaultHeaders, ...headers };
    const requestConfig = {
      timeout: this.timeoutMs,
      ...(params !== undefined ? { params } : {}),
      ...(Object.keys(mergedHeaders).length > 0 ? { headers: mergedHeaders } : {}),
    };

    let lastError;
    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      try {
        return await this._enqueueOnce(url, requestConfig, mapHttpError);
      } catch (err) {
        lastError = err;
        const isRetryable = err instanceof RateLimitError || err instanceof SourceUnavailableError;
        if (!isRetryable || attempt >= this.maxRetries) {
          throw err;
        }
        const backoffMs = this._calculateBackoffDelayMs(attempt, err);
        if (backoffMs > 0) {
          await sleep(backoffMs);
        }
      }
    }

    throw lastError;
  }
}

module.exports = {
  AdapterHttpClient,
  resetPlatformQueue,
};
