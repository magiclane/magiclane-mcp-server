/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import 'dotenv/config';
import type { AxiosError } from 'axios';
import type { ErrorResponse } from '../types/index.js';
import { httpPipeline } from './httpPipeline.js';
import { config } from '../config/env.js';
import { ERROR_CONFIG } from '../config/constants.js';

/**
 * Type guard to check if an error is an AxiosError.
 *
 * Validates whether an unknown error object is a genuine Axios HTTP error,
 * enabling safe access to Axios-specific error properties like response,
 * request, and error codes.
 *
 * @param {unknown} error - Unknown error object to check
 * @returns {boolean} True if the error is an AxiosError, false otherwise
 *
 * @internal
 */
function isAxiosError(error: unknown): error is AxiosError {
  return (
    typeof error === 'object' &&
    error !== null &&
    'isAxiosError' in error &&
    (error as AxiosError).isAxiosError === true
  );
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
 * Creates a new ErrorResponse with a message and HTTP status code.
 *
 * Use this to generate standardized error responses for validation failures,
 * business logic errors, or any application-specific error conditions. Follows
 * HTTP status code conventions for consistent error categorization.
 *
 * @param {string} message - Human-readable error message describing what went wrong
 * @param {number} statusCode - HTTP status code (400 for client errors, 404 for not found, 500 for server errors, etc.)
 * @returns {ErrorResponse} New error response object with standardized structure
 */
export function createErrorResponse(message: string, statusCode: number): ErrorResponse {
  return { error: message, status_code: statusCode };
}

/**
 * Handles Axios errors and returns a standardized ErrorResponse.
 *
 * Categorizes HTTP errors by type (timeout, connection refused, HTTP status codes, network errors)
 * and transforms them into consistent ErrorResponse objects. Truncates lengthy error details
 * to prevent log overflow while preserving essential debugging information.
 *
 * @param {unknown} error - Unknown error object, typically from an Axios request
 * @returns {ErrorResponse} Standardized ErrorResponse with categorized error message and appropriate status code
 *
 * @internal
 */
function handleAxiosError(error: unknown): ErrorResponse {
  if (isAxiosError(error)) {
    if (error.code === 'ECONNABORTED') {
      return createErrorResponse(`Request timed out after ${config.HTTP_TIMEOUT_SECONDS} seconds`, 408);
    }
    if (error.code === 'ECONNREFUSED') {
      return createErrorResponse('Connection to the server failed - service may be unavailable', 503);
    }
    if (error.response) {
      const { status, statusText, data } = error.response;
      let details: string;
      if (!data) {
        details = 'No details';
      } else if (typeof data === 'string') {
        details = data;
      } else if (typeof data === 'object') {
        if (data instanceof Uint8Array || data instanceof ArrayBuffer) {
          details = new TextDecoder().decode(data);
        } else {
          details = 'error' in data ? JSON.stringify(data.error) : JSON.stringify(data);
        }
      } else {
        details = String(data);
      }
      const truncatedDetails =
        details.length > ERROR_CONFIG.MAX_DETAILS_LENGTH
          ? details.slice(0, ERROR_CONFIG.MAX_DETAILS_LENGTH) + ERROR_CONFIG.TRUNCATION_SUFFIX
          : details;
      return createErrorResponse(`HTTP ${status} ${statusText}: ${truncatedDetails}`, status);
    }
    if (error.request) {
      return createErrorResponse(`Network error: No response received - ${error.message}`, 503);
    }
    return createErrorResponse(`Request error: ${error.message}`, 500);
  }
  return createErrorResponse(`Unexpected error: ${String(error)}`, 500);
}

/**
 * Performs HTTP POST request to MagicLane API with JSON response handling.
 *
 * Executes a POST request through the HTTP pipeline, which automatically handles:
 * - Authentication (API key injection)
 * - Retry logic with exponential backoff
 * - Request/response logging
 * - Timeout management
 *
 * @param {string} url - The API endpoint URL (use constants from API_ENDPOINTS)
 * @param {object} payload - The request payload data (will be serialized as JSON)
 * @returns {Promise<T | ErrorResponse>} Promise resolving to parsed API response data or standardized error
 */
export async function fetchApiResponse<T>(url: string, payload: object): Promise<T | ErrorResponse> {
  try {
    const response = await httpPipeline.post(url, payload, {
      headers: {
        'Content-Type': 'application/json',
      },
      timeout: config.HTTP_TIMEOUT_SECONDS * 1000, // Convert seconds to milliseconds
    });

    return response.data as T;
  } catch (error: unknown) {
    return handleAxiosError(error);
  }
}

/**
 * Performs HTTP GET request to MagicLane API with JSON response handling.
 *
 * Executes a GET request through the HTTP pipeline with automatic authentication,
 * retries, and logging. Typically used for status checks, data retrieval, and
 * polling operations that don't require a request body.
 *
 * @param {string} url - The API endpoint URL (use constants from API_ENDPOINTS)
 * @returns {Promise<T | ErrorResponse>} Promise resolving to parsed API response data or standardized error
 */
export async function fetchGetApiResponse<T>(url: string): Promise<T | ErrorResponse> {
  try {
    const response = await httpPipeline.get(url, {
      headers: {
        'Content-Type': 'application/json',
      },
      timeout: config.HTTP_TIMEOUT_SECONDS * 1000, // Convert seconds to milliseconds
    });

    return response.data as T;
  } catch (error: unknown) {
    return handleAxiosError(error);
  }
}

/**
 * Performs HTTP POST request to MagicLane API with binary response handling.
 *
 * Executes a POST request configured to receive binary data (ArrayBuffer) instead of JSON.
 * Uses the HTTP pipeline for authentication, retries, and logging. Specifically designed
 * for map rendering, image generation, and other binary content endpoints.
 *
 * @param {string} url - The API endpoint URL (typically map rendering endpoints)
 * @param {object} payload - The request payload data (map parameters, styling options, etc.)
 * @returns {Promise<Uint8Array | ErrorResponse>} Promise resolving to binary image data as Uint8Array, or standardized error
 */
export async function fetchImageBuffer(url: string, payload: object): Promise<Uint8Array | ErrorResponse> {
  try {
    const response = await httpPipeline.post(url, payload, {
      headers: {
        'Content-Type': 'application/json',
      },
      timeout: config.HTTP_TIMEOUT_SECONDS * 1000, // Convert seconds to milliseconds
      responseType: 'arraybuffer',
    });

    return new Uint8Array(response.data);
  } catch (error: unknown) {
    return handleAxiosError(error);
  }
}
