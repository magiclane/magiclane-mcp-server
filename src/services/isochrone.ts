/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { IsochroneAPIResponse, IsochroneParameters, IsochroneResponse } from '../schemas/isochrone-parameters.js';
import type { Coordinates } from '../schemas/waypoints-parameters.js';
import { fetchApiResponse, wrapError, createErrorResponse } from '../utils/requests.js';
import { isErrorResponse } from '../types/index.js';
import type { ErrorResponse } from '../types/index.js';
import { getCoordinateLocation } from './search.js';
import { getRenderedPath } from './static-map-render.js';
import { API_ENDPOINTS } from '../config/constants.js';

/** Isochrone API request payload structure */
interface IsochronePayload {
  transport: string;
  type: string;
  departure: [number, number];
  ranges: number[];
  avoid: string[];
  geometry: string;
  locale: string;
  debug: boolean;
}

/**
 * Builds isochrone API request payload.
 *
 * Transforms user-provided isochrone parameters into the specific JSON structure
 * required by the MagicLane API. Handles coordinate precedence where provided
 * waypoints override parameters.waypoints if available.
 *
 * @param {IsochroneParameters} parameters - User-provided isochrone calculation parameters
 * @param {Coordinates} waypoints - Resolved coordinate array for departure point [lon, lat]
 * @returns {IsochronePayload} API-compatible request payload with transport, ranges, and geometry settings
 * @internal
 */
function buildIsochronePayload(parameters: IsochroneParameters, waypoints: Coordinates): IsochronePayload {
  return {
    transport: parameters.transport,
    type: parameters.type,
    departure: waypoints,
    ranges: parameters.ranges,
    avoid: parameters.avoid,
    geometry: 'lineString',
    locale: parameters.locale,
    debug: true,
  };
}

/**
 * Main function to calculate isochrone polygons for reachability analysis
 *
 * This function coordinates the entire isochrone calculation process by resolving departure locations,
 * formatting API requests, and returning polygon data for travel time analysis.
 *
 * @param {IsochroneParameters} isochroneParams - Complete isochrone configuration
 * @returns {Promise<IsochroneResponse | ErrorResponse>} Isochrone polygon data or error
 */
export async function getIsochroneContent(
  isochroneParams: IsochroneParameters
): Promise<IsochroneResponse | ErrorResponse> {
  const waypoints: Coordinates | ErrorResponse = await getCoordinateLocation(isochroneParams.departure);
  if (!waypoints || isErrorResponse(waypoints)) {
    return waypoints;
  }

  const payload = buildIsochronePayload(isochroneParams, waypoints);
  const isochroneResponse = await fetchApiResponse<IsochroneAPIResponse>(API_ENDPOINTS.ISOCHRONE, payload);
  if (isErrorResponse(isochroneResponse)) {
    return wrapError('Isochrone API request failed', isochroneResponse);
  }

  const routesResult: IsochroneResponse[] = isochroneResponse.routes ?? [];
  if (routesResult.length === 0) {
    return createErrorResponse('Unable to compute isochrone using these input parameters', 404);
  }

  return routesResult[0];
}

/**
 * Generates a visual map frame displaying isochrone polygons for geographical visualization
 *
 * Combines isochrone polygon calculation with map rendering to produce a visual representation
 * of reachability areas.
 *
 * @param {IsochroneParameters} isochroneParams - Complete isochrone configuration including transport mode and time ranges
 * @param {string} outputFormat - Desired image format for the rendered output ('jpeg', 'png' or 'webp')
 * @returns {Promise<Uint8Array | ErrorResponse>} Rendered map frame with isochrone overlay, or error details if calculation fails
 */
export async function getIsochroneFrame(
  isochroneParams: IsochroneParameters,
  outputFormat: string
): Promise<Uint8Array | ErrorResponse> {
  const route = await getIsochroneContent(isochroneParams);
  if (isErrorResponse(route)) {
    return route;
  }

  const waypoints = route.points.coordinates;
  const renderResult = await getRenderedPath(waypoints, outputFormat);

  return renderResult;
}
