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
  return (
    typeof response === 'object' &&
    response !== null &&
    'error' in response &&
    typeof response.error === 'string' &&
    response.error.length > 0
  );
}

/**
 * A rendered map frame paired with the structured data used to produce it.
 *
 * Rendering services return this so a single call yields both the visual output
 * (the image bytes for the static map, or overlay data for the interactive map)
 * and the accompanying route / round-trip / isochrone details. Tools can then
 * expose both the visual and the JSON summary in one response, removing the need
 * to separately invoke the route/round-trip/isochrone tools just to obtain the
 * numeric details behind the map.
 *
 * @template TInfo - Shape of the structured details (e.g. RoutingResponse, IsochroneResponse)
 */
export interface RenderedFrame<TInfo = unknown> {
  /** Rendered map image bytes. */
  image: Uint8Array;
  /** Structured route / round-trip / isochrone details behind the rendered frame. */
  info: TInfo;
}
