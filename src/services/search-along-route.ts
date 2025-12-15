/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { SearchParameters, WaypointResponse } from '../schemas/search-parameters.js';
import type { StopRoutingParameters } from '../schemas/routing-stops-parameters.js';
import { fetchApiResponse } from '../utils/requests.js';
import { orderStopsViaVRPOptimization } from '../services/stop-optimization.js';
import { isErrorResponse } from '../types/index.js';
import type { ApiResponse, ErrorResponse } from '../types/index.js';

/** MagicLane search API endpoint for location queries */
const ML_SEARCH_URL = 'https://api.magiclane.net/api/v1/locate';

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
 * Converts search parameters to MagicLane API request format.
 *
 * Transforms internal search parameters into the JSON payload format
 * expected by the MagicLane location search API, including polyline
 * constraints and search radius specifications.
 *
 * @param parameters - Search parameters including text, categories, and location
 * @param polyline - Encoded route polyline for spatial constraint
 * @param max_deviation - Maximum search radius in meters from the route
 * @returns Formatted JSON payload for the API request
 */
function convertParamsToJson(
  parameters: SearchParameters,
  polyline: string,
  max_deviation: number
): SearchAlongRoutePayload {
  return {
    locale: parameters.locale,
    text: `${parameters.text}, ${parameters.reference_location.location_text || ''}`,
    categories: parameters.poi_categories ?? [],
    along: {
      polyline: polyline,
      radius: max_deviation,
    },
    limit: 5,
  };
}

/**
 * Searches for stops along a route based on specified parameters.
 *
 * Performs location search within a specified distance from a route polyline,
 * with automatic fallback to expanded search radius if no results are found.
 * Returns waypoint responses or error information.
 *
 * @param searchParam - Stop routing parameters including location and deviation limits
 * @param polyline - Encoded route polyline string for spatial constraint
 * @returns {Promise<WaypointResponse[] | ErrorResponse>} Promise resolving to waypoint array or error response
 */
async function searchPointsOfInterestAlongRoute(
  searchParam: StopRoutingParameters,
  polyline: string
): Promise<WaypointResponse[] | ErrorResponse> {
  let payload = convertParamsToJson(searchParam.location, polyline, searchParam.max_deviation);
  let searchResponseData = await fetchApiResponse(ML_SEARCH_URL, payload);

  // Fallback: Expand search radius if no results found
  if (isErrorResponse(searchResponseData) || searchResponseData.results.length === 0) {
    payload = convertParamsToJson(searchParam.location, polyline, 5000);
    searchResponseData = await fetchApiResponse(ML_SEARCH_URL, payload);
  }

  if (isErrorResponse(searchResponseData) || searchResponseData.results.length === 0) {
    return { error: 'Unable to find stops along route.' } as ErrorResponse;
  }

  const waypointsResults: WaypointResponse[] = searchResponseData.results.map((result: ApiResponse) => ({
    ...result,
    coordinates: Array.isArray(result.coordinates)
      ? { longitude: result.coordinates[0], latitude: result.coordinates[1] }
      : result.coordinates,
  }));
  return waypointsResults;
}

/**
 * Selects the optimal waypoint candidate based on distance criteria.
 *
 * Evaluates search results to find the optimal stop that satisfies distance
 * requirements, preferring stops that are positioned after a minimum distance
 * threshold along the route.
 *
 * @param candidateStops - Array of potential waypoint candidates from search
 * @param minimumDistance - Minimum distance threshold for stop placement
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
 * @param intermediateStopParameters - Array of stop parameters defining search criteria
 * @param routePolyline - Encoded route polyline for spatial constraints
 * @param waypoints - Existing waypoints for route optimization context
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
    // Skip invalid or incomplete stop parameters
    if (
      !intermediatePoint.location ||
      (!intermediatePoint.location.poi_categories && !intermediatePoint.location.target)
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

  // Use VRP optimization for multiple waypoints
  if (waypoints.length > 2) return orderStopsViaVRPOptimization(optimizedStops, waypoints);

  optimizedStops.sort((a, b) => (a.distance || 0) - (b.distance || 0));
  return optimizedStops;
}
