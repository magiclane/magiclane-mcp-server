/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { AxiosRequestConfig, AxiosResponse, AxiosError } from 'axios';
import axios from 'axios';
import { logger } from './logger.js';
import { config } from '../config/env.js';
import { VERSION, NAME } from '../version.js';
import { HTTP_CONFIG } from '../config/constants.js';

/**
 * Request context passed through the HTTP pipeline.
 *
 * Contains metadata about the current HTTP request that is shared across
 * all middleware policies for tracking, logging, and retry decisions.
 */
export interface RequestContext {
  url: string;
  config: AxiosRequestConfig;
  attempt: number;
  startTime: number;
}

/**
 * Policy interface for HTTP middleware.
 *
 * Defines the contract for HTTP pipeline middleware that can intercept and modify
 * requests, responses, or handle errors. Policies are executed in order and can
 * short-circuit the pipeline by returning specific values.
 */
export interface HttpPolicy {
  name: string;

  /**
   * Process request before sending.
   *
   * Called before the HTTP request is sent, allowing modification of headers,
   * URL, or other request configuration.
   *
   * @param {RequestContext} context - Current request context with metadata
   * @returns {Promise<AxiosRequestConfig | void>} Modified config to use, or void to keep original config
   */
  onRequest?(context: RequestContext): Promise<AxiosRequestConfig | void>;

  /**
   * Process response after receiving.
   *
   * Called after a successful HTTP response is received, allowing response
   * transformation or validation.
   *
   * @param {AxiosResponse} response - The received HTTP response
   * @param {RequestContext} context - Current request context with metadata
   * @returns {Promise<AxiosResponse | void>} Modified response to use, or void to keep original response
   */
  onResponse?(response: AxiosResponse, context: RequestContext): Promise<AxiosResponse | void>;

  /**
   * Handle errors and optionally retry.
   *
   * Called when a request fails, allowing custom error handling and retry logic.
   * Return true to retry the request, false to propagate the error.
   *
   * @param {AxiosError} error - The error that occurred
   * @param {RequestContext} context - Current request context with metadata
   * @returns {Promise<boolean>} True to retry the request, false to propagate error
   */
  onError?(error: AxiosError, context: RequestContext): Promise<boolean>;
}
/**
 * Authentication policy - injects API key and user agent headers.
 *
 * Automatically adds the MagicLane API key from environment configuration and
 * a user agent identifier to all outgoing requests for authentication and tracking.
 */
export class AuthPolicy implements HttpPolicy {
  readonly name = 'AuthPolicy';
  private apiKey: string;

  constructor(apiKey?: string) {
    this.apiKey = apiKey ?? config.MAGICLANE_API_KEY;
  }

  async onRequest(context: RequestContext): Promise<AxiosRequestConfig> {
    context.config.headers = {
      ...context.config.headers,
      Authorization: this.apiKey,
      'User-Agent': `${NAME}/${VERSION}`,
    };

    return context.config;
  }
}

/**
 * Retry policy - automatically retries failed requests with exponential backoff.
 *
 * Implements intelligent retry logic for transient failures (timeouts, connection errors,
 * and specific HTTP status codes like 429, 500, 502, 503, 504). Uses exponential backoff
 * to avoid overwhelming the server and respects Retry-After headers for rate limiting.
 */
export class RetryPolicy implements HttpPolicy {
  readonly name = 'RetryPolicy';

  constructor(
    private options: {
      maxRetries?: number;
      retryableStatusCodes?: number[];
      retryDelay?: number;
      backoffMultiplier?: number;
    } = {}
  ) {
    this.options = {
      maxRetries: HTTP_CONFIG.RETRY.MAX_ATTEMPTS,
      retryableStatusCodes: [...HTTP_CONFIG.RETRY.RETRYABLE_STATUS_CODES],
      retryDelay: HTTP_CONFIG.RETRY.INITIAL_DELAY_MS,
      backoffMultiplier: HTTP_CONFIG.RETRY.BACKOFF_MULTIPLIER,
      ...options,
    };
  }

  async onError(error: AxiosError, context: RequestContext): Promise<boolean> {
    const { maxRetries, retryableStatusCodes, retryDelay, backoffMultiplier } = this.options;

    // Don't retry if max attempts reached or options are invalid
    if (!maxRetries || !retryableStatusCodes || !retryDelay || !backoffMultiplier) {
      return false;
    }

    if (context.attempt >= maxRetries) {
      logger.warn(`Max retries (${maxRetries}) reached for ${context.url}`);
      return false;
    }

    // Check if error is retryable
    const shouldRetry =
      error.code === 'ECONNABORTED' ||
      error.code === 'ECONNREFUSED' ||
      error.code === 'ETIMEDOUT' ||
      (error.response && retryableStatusCodes.includes(error.response.status));

    if (!shouldRetry) {
      return false;
    }

    // Calculate delay with exponential backoff
    const baseDelayMs = retryDelay;
    const calculatedDelayMs = baseDelayMs * Math.pow(backoffMultiplier, context.attempt - 1);

    // Check for Retry-After header (rate limiting)
    const retryAfterHeader = error.response?.headers['retry-after'];
    const delayMs = retryAfterHeader ? parseInt(retryAfterHeader) * 1000 : calculatedDelayMs;

    logger.info(
      `Retrying ${context.url} (attempt ${context.attempt}/${maxRetries}) after ${delayMs}ms - ` +
        `Status: ${error.response?.status || error.code}`
    );

    await this.sleep(delayMs);
    return true;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

/**
 * Logging policy - logs request and response details for debugging.
 *
 * Captures request initiation, successful responses, and errors with timing information.
 * Logs include HTTP method, URL, status code, and request duration for performance monitoring.
 */
export class LoggingPolicy implements HttpPolicy {
  readonly name = 'LoggingPolicy';

  async onRequest(context: RequestContext): Promise<void> {
    logger.debug(`[${context.attempt}] ${context.config.method?.toUpperCase()} ${context.url}`);
  }

  async onResponse(response: AxiosResponse, context: RequestContext): Promise<void> {
    const duration = Date.now() - context.startTime;
    logger.debug(`[${context.attempt}] ${response.status} ${context.url} (${duration}ms)`);
  }

  async onError(error: AxiosError, context: RequestContext): Promise<boolean> {
    const duration = Date.now() - context.startTime;
    logger.error(
      `[${context.attempt}] ${error.response?.status || error.code} ${context.url} (${duration}ms) - ${error.message}`
    );
    return false;
  }
}

/**
 * HTTP Pipeline - manages request execution through a chain of policies
 */
export class HttpPipeline {
  private policies: HttpPolicy[] = [];

  /**
   * Add a policy to the pipeline
   */
  use(policy: HttpPolicy): this {
    this.policies.push(policy);
    logger.debug(`Registered HTTP policy: ${policy.name}`);
    return this;
  }

  /**
   * Execute request through the pipeline
   */
  async fetch(url: string, config: AxiosRequestConfig = {}): Promise<AxiosResponse> {
    const context: RequestContext = {
      url,
      config: { ...config },
      attempt: 1,
      startTime: Date.now(),
    };

    // Execute request with retry logic
    while (true) {
      try {
        // Apply onRequest policies
        for (const policy of this.policies) {
          if (policy.onRequest) {
            const modifiedConfig = await policy.onRequest(context);
            if (modifiedConfig) {
              context.config = modifiedConfig;
            }
          }
        }

        // Make the actual request
        const response = await axios(url, context.config);

        // Apply onResponse policies
        let finalResponse = response;
        for (const policy of this.policies) {
          if (policy.onResponse) {
            const modifiedResponse = await policy.onResponse(finalResponse, context);
            if (modifiedResponse) {
              finalResponse = modifiedResponse;
            }
          }
        }

        return finalResponse;
      } catch (error) {
        if (!axios.isAxiosError(error)) {
          throw error;
        }

        // Apply onError policies to determine if we should retry
        let shouldRetry = false;
        for (const policy of this.policies) {
          if (policy.onError) {
            const retry = await policy.onError(error, context);
            shouldRetry = shouldRetry || retry;
          }
        }

        if (!shouldRetry) {
          throw error;
        }

        // Increment attempt counter and retry
        context.attempt++;
        context.startTime = Date.now();
      }
    }
  }

  /**
   * Convenience method for GET requests
   */
  async get(url: string, config?: AxiosRequestConfig): Promise<AxiosResponse> {
    return this.fetch(url, { ...config, method: 'GET' });
  }

  /**
   * Convenience method for POST requests
   */
  async post(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<AxiosResponse> {
    return this.fetch(url, { ...config, method: 'POST', data });
  }
}

/**
 * Singleton HTTP pipeline instance with default policies
 */
export const httpPipeline = new HttpPipeline()
  .use(new LoggingPolicy())
  .use(new AuthPolicy())
  .use(
    new RetryPolicy({
      maxRetries: 3,
      retryDelay: 1000,
      backoffMultiplier: 2,
    })
  );
