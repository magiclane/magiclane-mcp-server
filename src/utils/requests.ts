/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import 'dotenv/config';
import type { ErrorResponse } from '../types/index.js';

/**
 * Resolves the default request timeout in milliseconds.
 *
 * Honors the `HTTP_TIMEOUT_SECONDS` environment variable (also validated by the
 * config module) and falls back to 30 seconds. Read per call - not at module load -
 * so tests and long-lived processes see environment changes, and deliberately read
 * from `process.env` rather than the config module to avoid triggering full
 * environment validation on import in contexts that only need HTTP helpers.
 */
function defaultTimeoutMs(): number {
  const seconds = Number(process.env.HTTP_TIMEOUT_SECONDS);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 30000;
}

/**
 * Wraps an error with a contextual prefix for consistent error messaging.
 *
 * Preserves the original error message and status code while adding operation-specific
 * context. Use this to build error chains that help trace the failure path through
 * multiple service layers.
 *
 * @param {string} prefix - Context prefix describing the operation that failed (e.g., "Failed to calculate route")
 * @param {ErrorResponse} err - The original error response containing message and status code
 * @returns {ErrorResponse} New ErrorResponse with combined message: "prefix: original_message"
 */
export function wrapError(prefix: string, err: ErrorResponse): ErrorResponse {
  return { error: `${prefix}: ${err.error}`, status_code: err.status_code || 500 };
}

/**
 * Handles all error types from fetch requests and returns standardized ErrorResponse.
 *
 * This function categorizes errors into:
 * - Timeout errors (AbortError)
 * - Connection errors (ECONNREFUSED, connection failures)
 * - Generic unexpected errors
 *
 * @param {unknown} err - The value caught from a fetch request (usually an Error, but
 *   anything can be thrown - non-Error values are stringified defensively)
 * @returns {ErrorResponse} Standardized error response with appropriate error message
 */
export function handleFetchError(err: unknown): ErrorResponse {
  const name = err instanceof Error ? err.name : '';
  const message = err instanceof Error ? err.message : String(err);

  if (name === 'AbortError') {
    return createErrorResponse('Request timed out', 408);
  }

  // Node fetch connection errors surface as TypeError
  if (message && /ECONNREFUSED|connect ECONNREFUSED|fetch failed/i.test(message)) {
    return createErrorResponse('Connection to the server failed', 503);
  }

  return createErrorResponse(`Unexpected error: ${message}`, 500);
}

/**
 * Creates a new ErrorResponse with a message and HTTP status code.
 *
 * Use this to generate standardized error responses for validation failures,
 * business logic errors, or any application-specific error conditions. Follows
 * HTTP status code conventions for consistent error categorization.
 *
 * @param {string} error_message - Human-readable error message describing what went wrong
 * @param {number} status_code - HTTP status code (400 for client errors, 404 for not found, 500 for server errors, etc.)
 * @returns {ErrorResponse} New error response object with standardized structure
 */
export function createErrorResponse(error_message: string, status_code: number): ErrorResponse {
  return { error: `${error_message}`, status_code: status_code };
}

/**
 * Parses a fetch response body as JSON, tolerant of empty bodies and a leading BOM.
 *
 * Reads the body as text (rather than using `res.json()` directly) so that a leading
 * byte-order mark is stripped and an empty body resolves to an empty object instead
 * of throwing an opaque JSON parse error.
 *
 * @param {{ text(): Promise<string> }} res - Fetch response (or compatible object exposing text())
 * @returns {Promise<T>} Parsed JSON payload
 */
async function parseJsonResponse<T>(res: { text(): Promise<string> }): Promise<T> {
  let text = await res.text();
  if (text.charCodeAt(0) === 0xfeff) {
    text = text.slice(1);
  }
  text = text.trim();
  return (text === '' ? {} : JSON.parse(text)) as T;
}

/**
 * Performs HTTP POST request to MagicLane API with JSON response handling.
 *
 * Executes a POST request using the native fetch API with automatic authentication
 * (API key injection) and JSON serialization of the payload. An AbortController
 * enforces a request timeout that can be overridden per call via `customTimeout`.
 *
 * @param {string} url - The API endpoint URL (use constants from API_ENDPOINTS)
 * @param {object} payload - The request payload data (will be serialized as JSON)
 * @param {number} [customTimeout] - Optional request timeout in milliseconds (defaults to 30000)
 * @returns {Promise<T | ErrorResponse>} Promise resolving to parsed API response data or standardized error
 */
export async function fetchApiResponse<T>(
  url: string,
  payload: object,
  customTimeout?: number
): Promise<T | ErrorResponse> {
  if (!process.env.MAGICLANE_API_KEY) {
    return createErrorResponse('MAGICLANE_API_KEY not set', 500);
  }

  const controller = new AbortController();
  const timeoutMs = customTimeout ?? defaultTimeoutMs();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: process.env.MAGICLANE_API_KEY,
        Accept: 'application/json, text/plain, */*',
        'Content-Type': 'application/json',
        'User-Agent': 'typescript-client/1.0.0',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!res.ok) {
      return createErrorResponse(`HTTP error: ${res.status} ${res.statusText}`, res.status);
    }

    return await parseJsonResponse<T>(res);
  } catch (err) {
    return handleFetchError(err);
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Performs HTTP GET request to MagicLane API with JSON response handling.
 *
 * Executes a GET request using the native fetch API with automatic authentication.
 * Typically used for status checks, data retrieval, and polling operations that
 * don't require a request body. Uses an AbortController to enforce a timeout.
 *
 * @param {string} url - The API endpoint URL (use constants from API_ENDPOINTS)
 * @returns {Promise<T | ErrorResponse>} Promise resolving to parsed API response data or standardized error
 */
export async function fetchGetApiResponse<T>(url: string): Promise<T | ErrorResponse> {
  if (!process.env.MAGICLANE_API_KEY) {
    return createErrorResponse('MAGICLANE_API_KEY not set', 500);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), defaultTimeoutMs());

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: process.env.MAGICLANE_API_KEY,
        Accept: 'application/json, text/plain, */*',
        'User-Agent': 'typescript-client/1.0.0',
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      return createErrorResponse(`HTTP error: ${res.status} ${res.statusText}`, res.status);
    }

    return await parseJsonResponse<T>(res);
  } catch (err) {
    return handleFetchError(err);
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Performs HTTP POST request to MagicLane API with binary response handling.
 *
 * Executes a POST request configured to receive binary data instead of JSON.
 * Uses the native fetch API for authentication and payload serialization.
 * Specifically designed for map rendering, image generation, and other binary
 * content endpoints.
 *
 * @param {string} url - The API endpoint URL (typically map rendering endpoints)
 * @param {object} payload - The request payload data (map parameters, styling options, etc.)
 * @returns {Promise<Uint8Array | ErrorResponse>} Promise resolving to binary image data as Uint8Array, or standardized error
 */
export async function fetchImageBuffer(url: string, payload: object): Promise<Uint8Array | ErrorResponse> {
  if (!process.env.MAGICLANE_API_KEY) {
    return createErrorResponse('MAGICLANE_API_KEY not set', 500);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), defaultTimeoutMs());

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: process.env.MAGICLANE_API_KEY,
        Accept: 'application/json, text/plain, */*',
        'Content-Type': 'application/json',
        'User-Agent': 'typescript-client/1.0.0',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!res.ok) {
      return createErrorResponse(`HTTP error: ${res.status} ${res.statusText}`, res.status);
    }

    const buffer = await res.arrayBuffer();
    return new Uint8Array(buffer);
  } catch (err) {
    return handleFetchError(err);
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Performs HTTP GET request that returns binary data.
 *
 * Executes a GET request using the native fetch API and returns the response body
 * as raw bytes. Intended for endpoints that authenticate via the URL (e.g. a query
 * token) and serve binary payloads such as vector tiles (MVT). No Authorization
 * header is injected — authentication is expected to be carried in the URL.
 *
 * @param {string} url - The fully-formed endpoint URL, including any auth query parameters
 * @returns {Promise<Uint8Array | ErrorResponse>} Promise resolving to binary data as Uint8Array, or standardized error
 */
export async function fetchGetImageBuffer(url: string): Promise<Uint8Array | ErrorResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), defaultTimeoutMs());

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': 'typescript-client/1.0.0',
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      return createErrorResponse(`HTTP error: ${res.status} ${res.statusText}`, res.status);
    }

    const buffer = await res.arrayBuffer();
    return new Uint8Array(buffer);
  } catch (err) {
    return handleFetchError(err);
  } finally {
    clearTimeout(timeout);
  }
}
