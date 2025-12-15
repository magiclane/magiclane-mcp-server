/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Generic API response interface for flexible data structures.
 *
 * Allows for dynamic property access while maintaining type safety
 * for API responses with unknown or variable structure.
 */
export interface ApiResponse {
  [key: string]: any;
}

/**
 * Standardized error response interface.
 *
 * Defines the structure for error responses throughout the application,
 * ensuring consistent error handling and messaging.
 */
export interface ErrorResponse {
  error: string;
}

/**
 * Type guard function to check if a response is an error response.
 *
 * Safely determines whether an unknown response object contains an error,
 * providing type narrowing for proper error handling in API interactions.
 *
 * @param response - The response object to check
 * @returns True if the response is an ErrorResponse, false otherwise
 */
export function isErrorResponse(response: unknown): response is ErrorResponse {
  return (
    typeof response === 'object' &&
    response !== null &&
    'error' in response &&
    typeof (response as ErrorResponse).error === 'string'
  );
}
