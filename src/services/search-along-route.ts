/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { SearchParameters } from '../schemas/search-parameters.js';
import type { SearchAPIResponse, StopRoutingParameters, WaypointResponse } from '../schemas/waypoints-parameters.js';
import { createErrorResponse, fetchApiResponse, wrapError } from '../utils/requests.js';
import { orderStopsViaVRPOptimization } from '../services/stop-optimization.js';
import { isErrorResponse } from '../types/index.js';
import type { ErrorResponse } from '../types/index.js';
import { TargetType } from '../types/enums.js';
import { API_ENDPOINTS } from '../config/constants.js';

/** Search along route API request payload structure */
interface SearchAlongRoutePayload {
  locale: string;
  text: string;
  categories: string[];
  along: {
    polyline: string;
    radius: number;
  };
  limit: number;
}

/**
 * Builds search-along-route API request payload.
 *
 * Transforms internal search parameters into the JSON payload format
 * expected by the MagicLane location search API, including polyline
 * constraints and search radius specifications.
 *
 * @param {SearchParameters} parameters - Search parameters including text, categories, and location
 * @param {string} polyline - Encoded route polyline for spatial constraint
 * @param {number} maxDeviation - Maximum search radius in meters from the route
 * @returns {SearchAlongRoutePayload} Formatted JSON payload for the API request
 * @internal
 */
function buildSearchAlongRoutePayload(
  parameters: SearchParameters,
  polyline: string,
  maxDeviation: number
): SearchAlongRoutePayload {
  return {
    locale: parameters.locale,
    text: `${parameters.text}, ${parameters.reference_location.location_text || ''}`,
    categories: parameters.poi_categories ?? [],
    along: {
      polyline: polyline,
      radius: maxDeviation,
    },
    limit: 5,
  };
}

/**
 * Searches for POIs along a route based on specified parameters.
 *
 * Performs location search within a specified distance from a route polyline,
 * with automatic fallback to expanded search radius if no results are found.
 * Returns waypoint responses or error information.
 *
 * @param {StopRoutingParameters} searchParam - Stop routing parameters including location and deviation limits
 * @param {string} polyline - Encoded route polyline string for spatial constraint
 * @returns {Promise<WaypointResponse[] | ErrorResponse>} Promise resolving to waypoint array or error response
 */
async function searchPointsOfInterestAlongRoute(
  searchParam: StopRoutingParameters,
  polyline: string
): Promise<WaypointResponse[] | ErrorResponse> {
  if (!searchParam.waypoint.location) {
    return createErrorResponse('Invalid search parameters: Missing location information.', 400);
  }

  let payload = buildSearchAlongRoutePayload(searchParam.waypoint.location, polyline, searchParam.max_deviation);
  let searchResponseData = await fetchApiResponse<SearchAPIResponse>(API_ENDPOINTS.SEARCH, payload);

  // Fallback: Expand search radius if no results found
  if (
    isErrorResponse(searchResponseData) ||
    !Array.isArray(searchResponseData.results) ||
    searchResponseData.results.length === 0
  ) {
    payload = buildSearchAlongRoutePayload(searchParam.waypoint.location, polyline, 5000);
    searchResponseData = await fetchApiResponse<SearchAPIResponse>(API_ENDPOINTS.SEARCH, payload);
  }

  if (isErrorResponse(searchResponseData)) {
    return wrapError('Unable to find stops along route', searchResponseData);
  }

  if (
    !searchResponseData.results ||
    !Array.isArray(searchResponseData.results) ||
    searchResponseData.results.length === 0
  ) {
    return createErrorResponse('No stops found along the route with the given parameters.', 404);
  }

  return searchResponseData.results;
}

/**
 * Selects the optimal waypoint candidate based on distance criteria.
 *
 * Evaluates search results to find the optimal stop that satisfies distance
 * requirements, preferring stops that are positioned after a minimum distance
 * threshold along the route.
 *
 * @param {WaypointResponse[]} candidateStops - Array of potential waypoint candidates from search
 * @param {number} minimumDistance - Minimum distance threshold for stop placement
 * @returns {WaypointResponse} Selected waypoint that best meets the criteria
 */
function selectOptimalWaypointCandidate(candidateStops: WaypointResponse[], minimumDistance: number): WaypointResponse {
  for (const candidate of candidateStops) {
    if (candidate.distance && candidate.distance > minimumDistance) return candidate;
  }
  return candidateStops[candidateStops.length - 1];
}

/**
 * Finds and optimizes stops along a route based on specified parameters.
 *
 * Main service function that processes multiple intermediate stop requests,
 * searches for suitable candidates along the route, and optimizes their
 * ordering using VRP algorithms when multiple waypoints exist.
 *
 * @param {StopRoutingParameters[]} intermediateStopParameters - Array of stop parameters defining search criteria
 * @param {string} routePolyline - Encoded route polyline for spatial constraints
 * @param {WaypointResponse[]} waypoints - Existing waypoints for route optimization context
 * @returns {Promise<WaypointResponse[] | ErrorResponse>} Promise resolving to optimized array of waypoint stops
 */
export async function getStopsAlongRouteSearch(
  intermediateStopParameters: StopRoutingParameters[],
  routePolyline: string,
  waypoints: WaypointResponse[]
): Promise<WaypointResponse[] | ErrorResponse> {
  const optimizedStops: WaypointResponse[] = [];

  let cumulativeDistance = 0;
  for (const intermediatePoint of intermediateStopParameters) {
    if (
      !intermediatePoint.waypoint ||
      (intermediatePoint.waypoint.location?.target === TargetType.Enum.pois &&
        !intermediatePoint.waypoint.location?.poi_categories)
    ) {
      continue;
    }

    const stopsInfo = await searchPointsOfInterestAlongRoute(intermediatePoint, routePolyline);
    if (!isErrorResponse(stopsInfo)) {
      const selectedStop = selectOptimalWaypointCandidate(stopsInfo, cumulativeDistance);
      optimizedStops.push(selectedStop);
      cumulativeDistance = Math.max(cumulativeDistance, selectedStop.distance || 0);
    }
  }

  if (optimizedStops.length === 0) return waypoints.slice(1, -1);

  if (waypoints.length > 2) {
    const optimizedOrder = await orderStopsViaVRPOptimization(optimizedStops, waypoints);
    if (!isErrorResponse(optimizedOrder)) {
      return optimizedOrder;
    }
  }

  optimizedStops.sort((a, b) => (a.distance || 0) - (b.distance || 0));
  return optimizedStops;
}
