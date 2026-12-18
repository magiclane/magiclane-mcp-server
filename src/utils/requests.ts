/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import 'dotenv/config';
import type { ErrorResponse } from '../types/index.js';
import { API_ENDPOINTS, HTTP_CONFIG } from '../config/constants.js';
import { NAME, VERSION } from '../version.js';

/** Identifies this server to the Magic Lane API, e.g. `@magiclane/mcp-server/2.0.0`. */
const USER_AGENT = `${NAME}/${VERSION}`;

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

/** Longest upstream error detail passed on, in characters. */
const MAX_ERROR_DETAIL = 300;

/**
 * Pulls a short, readable reason out of an error response body, so the API's own message (for
 * example which parameter it rejected) reaches the model instead of a bare status line.
 *
 * Takes the first text field among `message`, `error`, `Error`, `detail`, `error_description` and
 * `title` (also inside an `error` object) from a JSON body, or the body itself when it is plain
 * text. HTML pages are skipped. The API key is never echoed back, and the result is cut to
 * {@link MAX_ERROR_DETAIL} characters.
 *
 * @param text - The response body
 * @returns The reason, or an empty string when there is none worth showing
 */
export function describeErrorBody(text: string): string {
  const body = text.trim();
  if (body === '' || body.startsWith('<')) return '';

  let detail = body;
  try {
    const json = JSON.parse(body) as unknown;
    const pick = (value: unknown): string | undefined => {
      if (!value || typeof value !== 'object') return undefined;
      const record = value as Record<string, unknown>;
      // The routing APIs answer { error: { code, reason, details } }: the reason, then what was wrong.
      if (typeof record.reason === 'string' && record.reason) {
        return typeof record.details === 'string' && record.details
          ? `${record.reason}: ${record.details}`
          : record.reason;
      }
      for (const key of ['message', 'error', 'Error', 'detail', 'error_description', 'title']) {
        if (typeof record[key] === 'string' && record[key]) return record[key];
      }
      return pick(record.error);
    };
    detail = pick(json) ?? (typeof json === 'string' ? json : '');
  } catch {
    // Not JSON: the text itself is the reason.
  }

  const key = process.env.MAGICLANE_API_KEY;
  if (key) detail = detail.split(key).join('***');
  detail = detail.replace(/\s+/g, ' ').trim();
  return detail.length > MAX_ERROR_DETAIL ? `${detail.slice(0, MAX_ERROR_DETAIL - 1)}…` : detail;
}

/**
 * Requests that change something on the server. They are repeated only when the first attempt
 * certainly never reached it (connection refused, name not resolved), never on a busy or
 * gateway answer, which might have been sent after the change was made.
 */
const CHANGING_ENDPOINTS: ReadonlySet<string> = new Set([
  API_ENDPOINTS.GEOFENCE.ADD_AREA,
  API_ENDPOINTS.GEOFENCE.UPDATE_AREA,
  API_ENDPOINTS.GEOFENCE.DELETE_AREAS,
  API_ENDPOINTS.FLEET_MANAGEMENT.OPTIMIZE,
]);

/** HTTP methods the Magic Lane API is called with. */
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

/** Error codes of a request that never reached the server. */
const NOT_SENT_CODES = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN']);

/** The outcome of one attempt, with what is needed to decide on another. */
interface Attempt<T> {
  result: T | ErrorResponse;
  /** HTTP status of an error answer */
  status?: number;
  /** The request failed before any answer: 'not-sent' when it certainly never reached the server */
  failure?: 'not-sent' | 'other';
  /** Wait asked for by a Retry-After header, in ms */
  retryAfterMs?: number;
}

/** Reads a Retry-After header given in seconds; HTTP dates are not used by the API. */
function retryAfterMs(res: Response): number | undefined {
  const seconds = Number(res.headers?.get?.('retry-after'));
  return Number.isFinite(seconds) && seconds >= 0
    ? Math.min(seconds * 1000, HTTP_CONFIG.RETRY.MAX_DELAY_MS)
    : undefined;
}

/**
 * Sends one request to the Magic Lane API, retrying it when that is safe (see HTTP_CONFIG.RETRY),
 * and reads the answer with `read`. All exported request helpers go through here.
 *
 * @param url - The endpoint
 * @param init - Method, extra headers and body
 * @param read - Reads a successful response
 * @param timeoutMs - Time allowed per attempt
 */
async function send<T>(
  url: string,
  init: { method: HttpMethod; body?: string; headers?: Record<string, string> },
  read: (res: Response) => Promise<T>,
  timeoutMs: number
): Promise<T | ErrorResponse> {
  const apiKey = process.env.MAGICLANE_API_KEY;
  if (!apiKey) {
    return createErrorResponse('MAGICLANE_API_KEY not set', 500);
  }

  const { MAX_ATTEMPTS, INITIAL_DELAY_MS, BACKOFF_MULTIPLIER, RETRYABLE_STATUS_CODES } = HTTP_CONFIG.RETRY;
  const repeatable = init.method === 'GET' || !CHANGING_ENDPOINTS.has(url);

  for (let attempt = 1; ; attempt++) {
    const outcome = await attemptOnce(url, init, apiKey, read, timeoutMs);
    const retry =
      attempt < MAX_ATTEMPTS &&
      (outcome.failure === 'not-sent' ||
        (repeatable &&
          (outcome.failure === 'other' ||
            (outcome.status !== undefined && (RETRYABLE_STATUS_CODES as readonly number[]).includes(outcome.status)))));
    if (!retry) return outcome.result;
    const delay = outcome.retryAfterMs ?? INITIAL_DELAY_MS * BACKOFF_MULTIPLIER ** (attempt - 1);
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}

/** One attempt of {@link send}, with its own timeout. */
async function attemptOnce<T>(
  url: string,
  init: { method: HttpMethod; body?: string; headers?: Record<string, string> },
  apiKey: string,
  read: (res: Response) => Promise<T>,
  timeoutMs: number
): Promise<Attempt<T>> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: init.method,
      headers: {
        Authorization: apiKey,
        Accept: 'application/json, text/plain, */*',
        'User-Agent': USER_AGENT,
        ...init.headers,
      },
      body: init.body,
      signal: controller.signal,
    });

    if (!res.ok) {
      let detail = '';
      try {
        detail = describeErrorBody(await res.text());
      } catch {
        // No readable body: the status line alone.
      }
      return {
        result: createErrorResponse(
          `HTTP error: ${res.status} ${res.statusText}${detail ? ` - ${detail}` : ''}`,
          res.status
        ),
        status: res.status,
        retryAfterMs: retryAfterMs(res),
      };
    }

    return { result: await read(res) };
  } catch (err) {
    const result = handleFetchError(err);
    if (result.status_code !== 503) return { result };
    const code = (err as { cause?: { code?: unknown } } | null)?.cause?.code;
    return { result, failure: typeof code === 'string' && NOT_SENT_CODES.has(code) ? 'not-sent' : 'other' };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Performs an HTTP request with a JSON body (POST by default) to the MagicLane API.
 *
 * Sends the payload as JSON with the API key, under a per-attempt timeout that can be
 * overridden per call via `customTimeout`, and retries when that is safe (see {@link send}).
 *
 * @param {string} url - The API endpoint URL (use constants from API_ENDPOINTS)
 * @param {object} payload - The request payload data (will be serialized as JSON)
 * @param {number} [customTimeout] - Optional request timeout in milliseconds (defaults to 30000)
 * @param {'POST' | 'PUT' | 'DELETE'} [method] - HTTP method, POST unless the endpoint documents another
 * @returns {Promise<T | ErrorResponse>} Promise resolving to parsed API response data or standardized error
 */
export async function fetchApiResponse<T>(
  url: string,
  payload: object,
  customTimeout?: number,
  method: Exclude<HttpMethod, 'GET'> = 'POST'
): Promise<T | ErrorResponse> {
  return send(
    url,
    { method, body: JSON.stringify(payload), headers: { 'Content-Type': 'application/json' } },
    (res) => parseJsonResponse<T>(res),
    customTimeout ?? defaultTimeoutMs()
  );
}

/**
 * Performs HTTP GET request to MagicLane API with JSON response handling.
 *
 * Used for status checks and polling; retried like {@link fetchApiResponse}.
 *
 * @param {string} url - The API endpoint URL (use constants from API_ENDPOINTS)
 * @returns {Promise<T | ErrorResponse>} Promise resolving to parsed API response data or standardized error
 */
export async function fetchGetApiResponse<T>(url: string): Promise<T | ErrorResponse> {
  return send(url, { method: 'GET' }, (res) => parseJsonResponse<T>(res), defaultTimeoutMs());
}

/**
 * Performs HTTP POST request to MagicLane API with binary response handling.
 *
 * For map rendering and other endpoints that answer with image bytes.
 *
 * @param {string} url - The API endpoint URL (typically map rendering endpoints)
 * @param {object} payload - The request payload data (map parameters, styling options, etc.)
 * @returns {Promise<Uint8Array | ErrorResponse>} Promise resolving to binary image data as Uint8Array, or standardized error
 */
export async function fetchImageBuffer(url: string, payload: object): Promise<Uint8Array | ErrorResponse> {
  return send(
    url,
    { method: 'POST', body: JSON.stringify(payload), headers: { 'Content-Type': 'application/json' } },
    async (res) => new Uint8Array(await res.arrayBuffer()),
    defaultTimeoutMs()
  );
}
