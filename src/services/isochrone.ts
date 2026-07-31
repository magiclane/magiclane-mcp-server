/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { IsochroneAPIResponse, IsochroneParameters, IsochroneResponse } from '../schemas/isochrone-parameters.js';
import type { Coordinates, WaypointResponse } from '../schemas/waypoints-parameters.js';
import { fetchApiResponse, wrapError, createErrorResponse } from '../utils/requests.js';
import { sanitizeRoutingType } from '../utils/routing-type.js';
import { isErrorResponse } from '../types/index.js';
import type { ErrorResponse, RenderedFrame } from '../types/index.js';
import { getLocation } from './search.js';
import { getRenderedPath } from './static-map-render.js';
import { API_ENDPOINTS } from '../config/constants.js';

/**
 * Isochrone API request payload structure.
 *
 * The `vehicle` block (when present) carries an optional sub-`profile` for
 * bike/pedestrian, plus dimensions/weight for truck/lorry and a flattened
 * EV block (`range`, `*_soc`, `charger_overhead`) for electric vehicles.
 */
export interface IsochronePayload {
  transport: string;
  type: string;
  departure: [number, number];
  ranges: number[];
  avoid: string[];
  geometry: string;
  locale: string;
  vehicle?: {
    profile?: string;
    mass?: number;
    speed?: number;
    fuel?: string;
    height?: number;
    length?: number;
    width?: number;
    axle?: number;
    range?: number;
    departure_soc?: number;
    chargerArrival_soc?: number;
    chargerDeparture_soc?: number;
    destination_soc?: number;
    charger_overhead?: number;
    plate?: string;
  };
}

/**
 * Builds isochrone API request payload.
 *
 * Transforms user-provided isochrone parameters into the specific JSON structure
 * required by the MagicLane API. When `parameters.vehicle` is present, its
 * dimensions, fuel type, and EV block are flattened onto the `vehicle` payload
 * object that the API expects (matching the shape used by the routing service).
 * The `vehicle` block is omitted entirely when `parameters.vehicle` is undefined.
 *
 * @param {IsochroneParameters} parameters - User-provided isochrone calculation parameters
 * @param {Coordinates} waypoints - Resolved coordinate array for departure point [lon, lat]
 * @returns {IsochronePayload} API-compatible request payload with transport, ranges, geometry, and optional vehicle profile
 * @internal
 */
function buildIsochronePayload(parameters: IsochroneParameters, waypoints: Coordinates): IsochronePayload {
  const v = parameters.vehicle;
  const safeType = sanitizeRoutingType(parameters.type, parameters.transport, v?.profile);
  return {
    transport: parameters.transport,
    type: safeType,
    departure: waypoints,
    ranges: parameters.ranges,
    avoid: parameters.avoid,
    geometry: 'lineString',
    locale: parameters.locale,
    ...(v
      ? {
          vehicle: {
            profile: v.profile,
            mass: v.mass,
            speed: v.speed,
            fuel: v.fuel,
            height: v.height,
            length: v.length,
            width: v.width,
            axle: v.axle,
            range: v.ev?.range,
            departure_soc: v.ev?.departure_soc,
            chargerArrival_soc: v.ev?.chargerArrival_soc,
            chargerDeparture_soc: v.ev?.chargerDeparture_soc,
            destination_soc: v.ev?.destination_soc,
            charger_overhead: v.ev?.charger_overhead,
            plate: v.plate,
          },
        }
      : {}),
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
  const waypoints: WaypointResponse | ErrorResponse = await getLocation(isochroneParams.departure);
  if (!waypoints || isErrorResponse(waypoints)) {
    return waypoints;
  }

  const payload = buildIsochronePayload(isochroneParams, waypoints.coordinates);
  const isochroneResponse = await fetchApiResponse<IsochroneAPIResponse>(API_ENDPOINTS.ISOCHRONE, payload);
  if (isErrorResponse(isochroneResponse)) {
    return wrapError('Isochrone API request failed', isochroneResponse);
  }

  const routesResult: IsochroneResponse[] = isochroneResponse.routes ?? [];
  if (routesResult.length === 0) {
    return createErrorResponse('Unable to compute isochrone using these input parameters.', 404);
  }
  return routesResult[0];
}

/**
 * Generates a visual map frame displaying isochrone polygons for geographical visualization
 *
 * Combines isochrone polygon calculation with map rendering to produce a visual representation
 * of reachability areas. The isochrone is computed once and reused for both the rendered image
 * and the returned {@link IsochroneResponse} details, so callers get the visual and its data
 * from a single call.
 *
 * @param {IsochroneParameters} isochroneParams - Complete isochrone configuration including transport mode and time ranges
 * @param {string} outputFormat - Desired image format for the rendered output ('jpeg', 'png' or 'webp')
 * @returns {Promise<RenderedFrame<IsochroneResponse> | ErrorResponse>} Rendered map frame with isochrone overlay plus isochrone details, or error details if calculation fails
 */
export async function getIsochroneFrame(
  isochroneParams: IsochroneParameters,
  outputFormat: string
): Promise<RenderedFrame<IsochroneResponse> | ErrorResponse> {
  const route = await getIsochroneContent(isochroneParams);
  if (isErrorResponse(route)) {
    return route;
  }

  const waypoints = route.points.coordinates;
  const image = await getRenderedPath(waypoints, outputFormat);
  if (isErrorResponse(image)) {
    return image;
  }

  return { image, info: route };
}
