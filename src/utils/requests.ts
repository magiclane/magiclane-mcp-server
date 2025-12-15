/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import 'dotenv/config';
import type { AxiosError, AxiosResponse } from 'axios';
import type { ApiResponse, ErrorResponse } from '../types/index.js';
import { httpPipeline } from './httpPipeline.js';
import { config } from '../config/env.js';

/**
 * Type guard to check if an error is an AxiosError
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
 * Use this to preserve upstream error context while adding operation context.
 *
 * @param {string} prefix - Context prefix describing the operation that failed
 * @param {ErrorResponse} err - The original error response
 * @returns {ErrorResponse} Wrapped error with combined message
 */
export function wrapError(prefix: string, err: ErrorResponse): ErrorResponse {
  return { error: `${prefix}: ${err.error}` };
}

/**
 * Handles Axios errors and returns a standardized ErrorResponse with detailed info
 */
function handleAxiosError(error: unknown): ErrorResponse {
  if (isAxiosError(error)) {
    if (error.code === 'ECONNABORTED') {
      return { error: `Request timed out after ${config.HTTP_TIMEOUT_SECONDS} seconds` };
    }
    if (error.code === 'ECONNREFUSED') {
      return { error: 'Connection to the server failed - service may be unavailable' };
    }
    if (error.response) {
      const { status, statusText, data } = error.response;
      const details = typeof data === 'string' ? data : data ? JSON.stringify(data) : 'No details';
      const truncatedDetails = details.length > 500 ? details.slice(0, 500) + '...' : details;
      return { error: `HTTP ${status} ${statusText}: ${truncatedDetails}` };
    }
    if (error.request) {
      return { error: `Network error: No response received - ${error.message}` };
    }
    return { error: `Request error: ${error.message}` };
  }
  return { error: `Unexpected error: ${String(error)}` };
}

/**
 * Performs HTTP POST request to MagicLane API with JSON response handling.
 *
 * Uses the HTTP pipeline for automatic retries, authentication, and logging.
 * Handles various error scenarios including network failures, timeouts, and
 * server errors with appropriate categorization.
 *
 * @param {string} url - The API endpoint URL to request
 * @param {object} payload - The request payload data
 * @returns {Promise<ApiResponse | ErrorResponse>} Promise resolving to API response or error
 */
export async function fetchApiResponse(url: string, payload: object): Promise<ApiResponse | ErrorResponse> {
  try {
    const response = await httpPipeline.post(url, payload, {
      headers: {
        'Content-Type': 'application/json',
      },
      timeout: config.HTTP_TIMEOUT_SECONDS * 1000, // Convert seconds to milliseconds
    });

    return response.data as ApiResponse;
  } catch (error: unknown) {
    return handleAxiosError(error);
  }
}

/**
 * Performs HTTP GET request to MagicLane API with JSON response handling.
 *
 * Uses the HTTP pipeline for automatic retries, authentication, and logging.
 * Typically used for fetching status information, retrieving existing data,
 * or polling operations.
 *
 * @param {string} url - The API endpoint URL to request
 * @returns {Promise<ApiResponse | ErrorResponse>} Promise resolving to API response or error
 */
export async function fetchGetApiResponse(url: string): Promise<ApiResponse | ErrorResponse> {
  try {
    const response = await httpPipeline.get(url, {
      headers: {
        'Content-Type': 'application/json',
      },
      timeout: config.HTTP_TIMEOUT_SECONDS * 1000, // Convert seconds to milliseconds
    });

    return response.data as ApiResponse;
  } catch (error: unknown) {
    return handleAxiosError(error);
  }
}

/**
 * Performs HTTP POST request to MagicLane API with binary response handling.
 *
 * Uses the HTTP pipeline for automatic retries, authentication, and logging.
 * Specifically for binary data responses such as map images, tiles, or other
 * binary content. Handles the response as an ArrayBuffer.
 *
 * @param {string} url - The API endpoint URL to request
 * @param {object} payload - The request payload data
 * @returns {Promise<AxiosResponse | ErrorResponse>} Promise resolving to Axios response with binary data or error
 */
export async function fetchImageBuffer(url: string, payload: object): Promise<AxiosResponse | ErrorResponse> {
  try {
    const response = await httpPipeline.post(url, payload, {
      headers: {
        'Content-Type': 'application/json',
      },
      timeout: config.HTTP_TIMEOUT_SECONDS * 1000, // Convert seconds to milliseconds
      responseType: 'arraybuffer',
    });

    return response;
  } catch (error: unknown) {
    return handleAxiosError(error);
  }
}
