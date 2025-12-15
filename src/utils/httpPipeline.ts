/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { AxiosRequestConfig, AxiosResponse, AxiosError } from 'axios';
import axios from 'axios';
import { logger } from './logger.js';
import { config } from '../config/env.js';

/**
 * Request context passed through the pipeline
 */
export interface RequestContext {
  url: string;
  config: AxiosRequestConfig;
  attempt: number;
  startTime: number;
}

/**
 * Policy interface for HTTP middleware
 */
export interface HttpPolicy {
  name: string;
  /**
   * Process request before sending
   * @returns Modified config or undefined to skip modification
   */
  onRequest?(context: RequestContext): Promise<AxiosRequestConfig | void>;

  /**
   * Process response after receiving
   * @returns Modified response or undefined to skip modification
   */
  onResponse?(response: AxiosResponse, context: RequestContext): Promise<AxiosResponse | void>;

  /**
   * Handle errors and optionally retry
   * @returns true to retry, false to propagate error
   */
  onError?(error: AxiosError, context: RequestContext): Promise<boolean>;
}
/**
 * Authentication policy - injects API key header
 */
export class AuthPolicy implements HttpPolicy {
  readonly name = 'AuthPolicy';

  constructor(private apiKey?: string) {
    this.apiKey = apiKey || config.MAGICLANE_API_KEY;
  }

  async onRequest(context: RequestContext): Promise<AxiosRequestConfig> {
    context.config.headers = {
      ...context.config.headers,
      Authorization: this.apiKey,
      'User-Agent': 'magiclane-mcp/1.0.0',
    };

    return context.config;
  }
}

/**
 * Retry policy - automatically retries failed requests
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
      maxRetries: 3,
      retryableStatusCodes: [408, 429, 500, 502, 503, 504],
      retryDelay: 1000,
      backoffMultiplier: 2,
      ...options,
    };
  }

  async onError(error: AxiosError, context: RequestContext): Promise<boolean> {
    const maxRetries = this.options.maxRetries!;
    const retryableStatusCodes = this.options.retryableStatusCodes!;

    // Don't retry if max attempts reached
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
    const baseDelay = this.options.retryDelay!;
    const delay = baseDelay * Math.pow(this.options.backoffMultiplier!, context.attempt - 1);

    // Check for Retry-After header (rate limiting)
    const retryAfter = error.response?.headers['retry-after'];
    const waitTime = retryAfter ? parseInt(retryAfter) * 1000 : delay;

    logger.info(
      `Retrying ${context.url} (attempt ${context.attempt}/${maxRetries}) after ${waitTime}ms - ` +
        `Status: ${error.response?.status || error.code}`
    );

    await this.sleep(waitTime);
    return true;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

/**
 * Logging policy - logs request/response details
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
    return false; // Don't handle, let other policies decide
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
