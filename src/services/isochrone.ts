/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { IsochroneParameters, IsochroneResponse } from '../schemas/isochrone-parameters.js';
import { fetchApiResponse, wrapError } from '../utils/requests.js';
import { isErrorResponse } from '../types/index.js';
import type { ErrorResponse } from '../types/index.js';
import { getSearchContent } from './search.js';
import type { WaypointResponse } from '../schemas/search-parameters.js';
import { getRenderedFrame } from './map-rendering.js';
import type { AxiosResponse } from 'axios';

/**
 * Base URL for the MagicLane isochrone API
 */
const ML_ISOCHRONE_URL = 'https://api.magiclane.net/api/v1/isochrones';

/** Isochrone API request payload structure */
interface IsochronePayload {
  transport: string;
  type: string;
  departure: number[];
  ranges: number[];
  avoid: string[];
  fitness: number;
  geometry: string;
  emergency: boolean;
  locale: string;
  debug: boolean;
}

/**
 * Converts isochrone parameters to Magic Lane Isochrone Rest API request payload format
 *
 * Transforms user-provided isochrone parameters into the specific JSON structure
 * required by the Magic Lane API. Handles coordinate precedence where provided
 * waypoints override parameters.waypoints if available.
 *
 * @param {IsochroneParameters} parameters - User-provided isochrone calculation parameters
 * @param {number[]} waypoints - Resolved coordinate array for departure point [lon, lat]
 * @returns {IsochronePayload} API-compatible request payload with transport, ranges, and geometry settings
 */
function convertParamsToJson(parameters: IsochroneParameters, waypoints: number[]): IsochronePayload {
  return {
    transport: parameters.transport,
    type: parameters.type,
    departure: waypoints.length > 0 ? waypoints : [],
    ranges: parameters.ranges,
    avoid: parameters.avoid,
    fitness: parameters.fitness,
    geometry: 'lineString',
    emergency: parameters.emergency,
    locale: parameters.locale,
    debug: true,
  };
}

/**
 * Resolves departure location to coordinates for isochrone calculation
 *
 * Handles both coordinate input and text-based location names by performing
 * geocoding when necessary. Returns the coordinate pair for the departure point.
 *
 * @param {IsochroneParameters} isochroneParams - Parameters containing departure location
 * @returns {Promise<number[] | ErrorResponse>} Coordinate array or error
 *
 */
async function getCoordinateLocation(isochroneParams: IsochroneParameters): Promise<number[] | ErrorResponse> {
  if (isochroneParams.departure.reference_location.coordinates) {
    return [
      isochroneParams.departure.reference_location.coordinates.longitude,
      isochroneParams.departure.reference_location.coordinates.latitude,
    ];
  }

  if (isochroneParams.departure?.text) {
    const departureInfosList: WaypointResponse[] | ErrorResponse = await getSearchContent(isochroneParams.departure);
    if (isErrorResponse(departureInfosList)) {
      return wrapError('Unable to resolve departure location', departureInfosList);
    }

    if (departureInfosList.length === 0) {
      return { error: 'Departure location not found.' };
    }

    return [departureInfosList[0].coordinates.longitude, departureInfosList[0].coordinates.latitude];
  }

  return { error: 'Departure location not specified - provide coordinates or location text' };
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
  const waypoints = await getCoordinateLocation(isochroneParams);
  if (isErrorResponse(waypoints)) {
    return waypoints;
  }
  if (waypoints.length === 0) {
    return { error: 'Departure location could not be resolved to coordinates' };
  }

  const payload = convertParamsToJson(isochroneParams, waypoints);
  const isochroneResponse = await fetchApiResponse(ML_ISOCHRONE_URL, payload);
  if (isErrorResponse(isochroneResponse)) {
    return wrapError('Isochrone API request failed', isochroneResponse);
  }

  const routes: IsochroneResponse[] = isochroneResponse.routes ?? [];
  if (!routes || routes.length === 0) {
    return { error: 'No isochrone data returned for this location and parameters' };
  }

  return routes[0];
}

/**
 * Generates a visual map frame displaying isochrone polygons for geographical visualization
 *
 * Combines isochrone polygon calculation with map rendering to produce a visual representation
 * of reachability areas.
 *
 * @param {IsochroneParameters} isochroneParams - Complete isochrone configuration including transport mode and time ranges
 * @returns {Promise<AxiosResponse | ErrorResponse>} Rendered map frame with isochrone overlay, or error details if calculation fails
 */
export async function getIsochroneFrame(isochroneParams: IsochroneParameters): Promise<AxiosResponse | ErrorResponse> {
  const route = await getIsochroneContent(isochroneParams);
  if (isErrorResponse(route)) {
    return route;
  }

  const waypoints = route.points.coordinates;
  const renderResult = await getRenderedFrame(waypoints);

  return renderResult;
}
