/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ReverseGeocodeParameters } from '../schemas/reverse-geocode-parameters.js';
import type { SearchAPIResponse, WaypointResponse } from '../schemas/waypoints-parameters.js';
import { createErrorResponse, fetchApiResponse } from '../utils/requests.js';
import { isErrorResponse } from '../types/index.js';
import type { ErrorResponse } from '../types/index.js';
import { API_ENDPOINTS } from '../config/constants.js';

/**
 * Reverse geocode API request payload interface
 */
interface ReverseGeocodeApiPayload {
  at?: [number, number];
  locale?: string;
  in?: {
    polygon?: string;
    circle?: { center?: [number, number]; radius?: number };
    bbox?: { east: number; west: number; south: number; north: number };
  };
  along?: {
    polyline?: string;
    coords?: number[][];
    radius?: number;
  };
  limit?: number;
  debug: boolean;
}

/**
 * Builds reverse geocode API request payload.
 *
 * Transforms internal reverse geocode parameters into the JSON payload format
 * expected by the MagicLane reverse geocoding API.
 *
 * @param {ReverseGeocodeParameters} parameters - Structured reverse geocode parameters
 * @returns {ReverseGeocodeApiPayload} Formatted JSON payload for the reverse geocode API request
 * @internal
 */
function buildReverseGeocodePayload(parameters: ReverseGeocodeParameters): ReverseGeocodeApiPayload {
  let circlePayload: { center?: [number, number]; radius?: number } | undefined;
  if (parameters.insideArea?.circle) {
    const { center, radius } = parameters.insideArea.circle;
    if (center.coordinates) {
      circlePayload = {
        center: [center.coordinates.longitude, center.coordinates.latitude],
        radius,
      };
    }
  }

  return {
    at: parameters.coordinates ? [parameters.coordinates.longitude, parameters.coordinates.latitude] : undefined,
    locale: parameters.locale,
    in: parameters.insideArea
      ? {
          polygon: parameters.insideArea.polygon?.polyline,
          circle: circlePayload,
          bbox: parameters.insideArea.bbox,
        }
      : undefined,
    along: parameters.along
      ? {
          polyline: parameters.along.polyline,
          coords: parameters.along.coordinates,
          radius: parameters.along.radius,
        }
      : undefined,
    limit: parameters.limit,
    debug: true,
  };
}

/**
 * Performs reverse geocoding to get address details from coordinates or area.
 *
 * Executes reverse geocoding queries using the MagicLane API to convert
 * geographic coordinates or areas into human-readable addresses.
 *
 * Supports three modes:
 * - Point-based: Single coordinate lookup (coordinates)
 * - Area-based: Search within polygon, circle, or bbox (insideArea)
 * - Path-based: Search along a polyline or line with radius (along)
 *
 * @param {ReverseGeocodeParameters} parameters - Reverse geocode parameters with location filter
 * @returns {Promise<WaypointResponse[] | ErrorResponse>} Promise resolving to array of address results or error response
 */
export async function getReverseGeocodeContent(
  parameters: ReverseGeocodeParameters
): Promise<WaypointResponse[] | ErrorResponse> {
  // Validate that at least one location parameter is provided
  if (!parameters.coordinates && !parameters.insideArea && !parameters.along) {
    return createErrorResponse("At least one of 'coordinates', 'insideArea', or 'along' must be provided", 400);
  }

  const payload = buildReverseGeocodePayload(parameters);
  const requestResponse = await fetchApiResponse<SearchAPIResponse>(API_ENDPOINTS.REVERSE_GEOCODE, payload);
  if (isErrorResponse(requestResponse)) {
    return requestResponse;
  }

  const waypointResults: WaypointResponse[] = requestResponse.results ?? [];
  if (waypointResults.length === 0) {
    return createErrorResponse('No address found for the specified location.', 404);
  }

  return waypointResults;
}
