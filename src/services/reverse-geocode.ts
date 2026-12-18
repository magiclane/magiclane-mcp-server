/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ReverseGeocodeParameters } from '../schemas/reverse-geocode-parameters.js';
import type { SearchAPIResponse, WaypointResponse } from '../schemas/waypoints-parameters.js';
import { createErrorResponse, fetchApiResponse, wrapError } from '../utils/requests.js';
import { isErrorResponse } from '../types/index.js';
import type { ErrorResponse } from '../types/index.js';
import { API_ENDPOINTS } from '../config/constants.js';
// search.ts does not import this file (it asks the API for a point's address itself), so there is no cycle.
import { getCoordinateLocation, withPlaceName } from './search.js';

/**
 * Reverse geocode API request payload interface
 */
interface ReverseGeocodeApiPayload {
  at?: [number, number];
  locale?: string;
  in?: {
    polygon?: { polyline?: string; coords?: number[][] };
    circle?: { center: [number, number]; radius: number };
    bbox?: { east: number; west: number; south: number; north: number };
  };
  along?: {
    polyline?: string;
    coords?: number[][];
    radius?: number;
  };
  limit?: number;
}

/**
 * Builds reverse geocode API request payload.
 *
 * Transforms internal reverse geocode parameters into the JSON payload format
 * expected by the MagicLane reverse geocoding API:
 * - a polygon is an object, `{ coords }` (from `coordinates`) or `{ polyline }`;
 * - a circle needs its center as `[longitude, latitude]`, so a center given as a
 *   place name is resolved first.
 *
 * @param {ReverseGeocodeParameters} parameters - Structured reverse geocode parameters
 * @returns {Promise<ReverseGeocodeApiPayload | ErrorResponse>} The payload, or an error when the circle center cannot be resolved
 * @internal
 */
async function buildReverseGeocodePayload(
  parameters: ReverseGeocodeParameters
): Promise<ReverseGeocodeApiPayload | ErrorResponse> {
  const area = parameters.insideArea;

  let circle: { center: [number, number]; radius: number } | undefined;
  if (area?.circle) {
    const center = await getCoordinateLocation(area.circle.center);
    if (isErrorResponse(center)) {
      return wrapError('Unable to resolve the center of the circle', center);
    }
    circle = { center, radius: area.circle.radius };
  }

  // `coordinates` wins when both are given: it needs no decoding and is what the caller typed.
  const polygon = area?.polygon
    ? area.polygon.coordinates
      ? { coords: area.polygon.coordinates }
      : { polyline: area.polygon.polyline }
    : undefined;

  return {
    at: parameters.coordinates ? [parameters.coordinates.longitude, parameters.coordinates.latitude] : undefined,
    locale: parameters.locale,
    in: area ? { polygon, circle, bbox: area.bbox } : undefined,
    along: parameters.along
      ? {
          polyline: parameters.along.polyline,
          coords: parameters.along.coordinates,
          radius: parameters.along.radius,
        }
      : undefined,
    limit: parameters.limit,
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

  const payload = await buildReverseGeocodePayload(parameters);
  if (isErrorResponse(payload)) {
    return payload;
  }
  const requestResponse = await fetchApiResponse<SearchAPIResponse>(API_ENDPOINTS.REVERSE_GEOCODE, payload);
  if (isErrorResponse(requestResponse)) {
    return requestResponse;
  }

  const waypointResults: WaypointResponse[] = withoutDuplicates((requestResponse.results ?? []).map(withPlaceName));
  if (waypointResults.length === 0) {
    return createErrorResponse('No address found for the specified location.', 404);
  }

  return waypointResults;
}

/**
 * Drops the repeats of a place. The API lists some places several times (a landmark once per
 * data source, a few meters apart), which fills the answer of an area query with copies.
 * Two results are the same place when they share name, category and address and lie within
 * about 100 m of each other; the first (nearest) one is kept.
 *
 * @param places - Results in the API's order
 * @returns The results without the repeats, order kept
 */
function withoutDuplicates(places: WaypointResponse[]): WaypointResponse[] {
  const seen = new Set<string>();
  return places.filter((place) => {
    const [longitude, latitude] = place.coordinates;
    const key = JSON.stringify([
      place.name.trim().toLowerCase(),
      place.category ?? '',
      place.address ?? {},
      longitude.toFixed(3),
      latitude.toFixed(3),
    ]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
