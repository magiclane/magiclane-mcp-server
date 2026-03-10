/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Standardized error response interface.
 *
 * Defines the structure for error responses throughout the application,
 * ensuring consistent error handling and messaging across all services.
 * Used for both internal errors and external API error propagation.
 */
export interface ErrorResponse {
  error: string;
  status_code: number;
}

/**
 * Type guard to check if a response is an error response.
 *
 * Safely determines whether an unknown response object is an ErrorResponse,
 * enabling type narrowing for proper error handling. Uses duck typing to check
 * for required error properties without requiring explicit type assertions.
 *
 * @param {unknown} response - The response object to check (can be any type)
 * @returns {boolean} True if the response is a valid ErrorResponse with non-empty error string
 */
export function isErrorResponse(response: unknown): response is ErrorResponse {
  try {
    return (
      typeof response === 'object' &&
      response !== null &&
      'error' in response &&
      typeof response.error === 'string' &&
      response.error.length > 0
    );
  } catch {
    return false;
  }
}
