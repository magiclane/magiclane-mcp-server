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
import { StopPreference, TargetType, WaypointType } from '../types/enums.js';
import { API_ENDPOINTS, SEARCH_ALONG_ROUTE_CONFIG } from '../config/constants.js';
import { extractSubPolyline } from '../utils/polyline.js';
import { withPlaceName } from './search.js';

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
 * @param {SearchParameters} parameters - Search parameters including text, categories, and location
 * @param {string} polyline - Encoded route polyline for spatial constraint
 * @param {number} maxDeviation - Maximum search radius in meters from the route
 * @returns {SearchAlongRoutePayload} Formatted JSON payload for the API request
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
    limit: SEARCH_ALONG_ROUTE_CONFIG.RESULT_LIMIT,
  };
}

/**
 * Computes the target distance along the route for a stop based on its preference.
 *
 * @param {StopRoutingParameters} stop - Stop parameters with placement preference
 * @param {number} routeDistance - Total route distance in meters
 * @param {number} cumulativeDistance - Current cumulative distance from prior stops
 * @returns {number} Target distance in meters along the route
 */
function computeTargetDistance(stop: StopRoutingParameters, routeDistance: number, cumulativeDistance: number): number {
  if (stop.location_poi_preference === StopPreference.enum['midpoint of the route']) {
    return routeDistance * 0.45;
  }

  if (stop.location_poi_preference === StopPreference.enum['after some distance from departure']) {
    return stop.location_poi_distance || cumulativeDistance;
  }

  return cumulativeDistance;
}

/**
 * Searches for POIs within a distance window along a route.
 *
 * Extracts a sub-polyline around the target distance and searches within it.
 * If no results are found, progressively widens the search window before
 * falling back to the full polyline with expanded radius.
 *
 * @param {StopRoutingParameters} searchParam - Stop routing parameters
 * @param {string} routePolyline - Full encoded route polyline
 * @param {number} routeDistance - Total route distance in meters
 * @param {number} targetDistance - Target distance along the route in meters
 * @returns {Promise<WaypointResponse[] | ErrorResponse>} Waypoint array or error
 */
async function searchPointsOfInterestAlongRoute(
  searchParam: StopRoutingParameters,
  routePolyline: string,
  routeDistance: number,
  targetDistance: number
): Promise<WaypointResponse[] | ErrorResponse> {
  if (!searchParam.waypoint.location) {
    return createErrorResponse('Invalid search parameters: Missing location information.', 400);
  }

  const hasTargetPreference =
    searchParam.location_poi_preference === StopPreference.enum['midpoint of the route'] ||
    searchParam.location_poi_preference === StopPreference.enum['after some distance from departure'];

  if (hasTargetPreference && routeDistance > 0) {
    const initialWindow = routeDistance * SEARCH_ALONG_ROUTE_CONFIG.WINDOW_RATIO;
    const searchPolyline = extractSubPolyline(
      routePolyline,
      targetDistance - initialWindow,
      targetDistance + initialWindow
    );

    let payload = buildSearchAlongRoutePayload(
      searchParam.waypoint.location,
      searchPolyline,
      searchParam.max_poi_deviation
    );
    let response = await fetchApiResponse<SearchAPIResponse>(API_ENDPOINTS.SEARCH, payload);
    if (!isErrorResponse(response) && Array.isArray(response.results) && response.results.length > 0) {
      return response.results.map(withPlaceName);
    }

    const widerWindow = routeDistance * SEARCH_ALONG_ROUTE_CONFIG.FALLBACK_WINDOW_RATIO;
    const widerPolyline = extractSubPolyline(routePolyline, targetDistance - widerWindow, targetDistance + widerWindow);

    payload = buildSearchAlongRoutePayload(searchParam.waypoint.location, widerPolyline, searchParam.max_poi_deviation);
    response = await fetchApiResponse<SearchAPIResponse>(API_ENDPOINTS.SEARCH, payload);
    if (!isErrorResponse(response) && Array.isArray(response.results) && response.results.length > 0) {
      return response.results.map(withPlaceName);
    }
  }

  // Full-polyline search (for "no matter" preference, or as final fallback)
  let payload = buildSearchAlongRoutePayload(
    searchParam.waypoint.location,
    routePolyline,
    searchParam.max_poi_deviation
  );
  let searchResponseData = await fetchApiResponse<SearchAPIResponse>(API_ENDPOINTS.SEARCH, payload);

  if (
    isErrorResponse(searchResponseData) ||
    !Array.isArray(searchResponseData.results) ||
    searchResponseData.results.length === 0
  ) {
    payload = buildSearchAlongRoutePayload(
      searchParam.waypoint.location,
      routePolyline,
      SEARCH_ALONG_ROUTE_CONFIG.FALLBACK_EXPANDED_RADIUS
    );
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

  return searchResponseData.results.map(withPlaceName);
}

/**
 * Selects the optimal waypoint candidate based on distance criteria.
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
 * @param {number} routeDistance - Total route distance in meters
 * @param {WaypointResponse[]} waypoints - Existing waypoints for route optimization context
 * @returns {Promise<WaypointResponse[] | ErrorResponse>} Promise resolving to optimized array of waypoint stops
 */
export async function getStopsAlongRouteSearch(
  intermediateStopParameters: StopRoutingParameters[],
  routePolyline: string,
  routeDistance: number,
  waypoints: WaypointResponse[]
): Promise<WaypointResponse[] | ErrorResponse> {
  const optimizedStops: WaypointResponse[] = [];

  let cumulativeDistance = 0;
  for (const intermediatePoint of intermediateStopParameters) {
    if (
      intermediatePoint.type !== WaypointType.enum['along_route_poi'] ||
      !intermediatePoint.waypoint ||
      (intermediatePoint.waypoint.location?.target === TargetType.enum.pois &&
        !intermediatePoint.waypoint.location?.poi_categories)
    ) {
      continue;
    }

    const targetDistance = computeTargetDistance(intermediatePoint, routeDistance, cumulativeDistance);

    const stopsInfo = await searchPointsOfInterestAlongRoute(
      intermediatePoint,
      routePolyline,
      routeDistance,
      targetDistance
    );

    if (!isErrorResponse(stopsInfo)) {
      if (intermediatePoint.location_poi_preference === StopPreference.enum['midpoint of the route']) {
        cumulativeDistance = routeDistance * 0.45;
      } else if (
        intermediatePoint.location_poi_preference === StopPreference.enum['after some distance from departure']
      ) {
        cumulativeDistance = intermediatePoint.location_poi_distance || cumulativeDistance;
      }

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
