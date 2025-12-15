/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { RoutingAPIResponse, RoutingParameters, RoutingResponse } from '../schemas/routing-parameters.js';
import type { WaypointResponse } from '../schemas/search-parameters.js';
import { fetchApiResponse, wrapError } from '../utils/requests.js';
import { getStopsAlongRouteSearch } from './search-along-route.js';
import { getFirstSearchResult } from './search.js';
import { isErrorResponse } from '../types/index.js';
import type { ErrorResponse } from '../types/index.js';
import { getRenderedFrame } from './map-rendering.js';
import type { AxiosResponse } from 'axios';

/**
 * Base URL for the MagicLane routing API service
 * @constant {string}
 */
const ML_ROUTING_URL = 'https://api.magiclane.net/api/v1/routing';

/** Geometry format types for route responses */
type GeometryFormat = 'lineString' | 'polyline';

/** Instruction structure from the routing API */
interface APIInstruction {
  id: number;
  distance: number;
  time: number;
  point: number;
  heading: number;
  turn: string;
  follow: string;
  street: string[];
}

/** API request payload structure */
interface RoutingPayload {
  transport: string;
  type: string;
  waypoints: [number, number][];
  avoid: string[];
  alternatives: number;
  terrain: boolean;
  fitness: number;
  accurate_approach: boolean;
  geometry: GeometryFormat;
  emergency: boolean;
  locale: string;
  departure_time: number;
  debug: boolean;
}

/**
 * Extracts coordinate pairs from waypoint objects for API consumption
 *
 * @param {WaypointResponse[]} waypoints - Array of waypoint objects containing coordinates
 * @returns {[number, number][]} Array of coordinate pairs [longitude, latitude]
 */
function extractCoordinates(waypoints: WaypointResponse[]): [number, number][] {
  return waypoints.map((waypoint) => [waypoint.coordinates.longitude, waypoint.coordinates.latitude]);
}

/**
 * Converts routing parameters and waypoints to the API request payload format
 *
 * @param {RoutingParameters} parameters - Routing configuration parameters
 * @param {WaypointResponse[]} waypoints - Array of waypoint objects
 * @param {GeometryFormat} geometry - Geometry format for the response ('polyline' | 'lineString')
 * @returns {RoutingPayload} API-compatible request payload
 */
function convertParamsToJson(
  parameters: RoutingParameters,
  waypoints: WaypointResponse[],
  geometry: GeometryFormat
): RoutingPayload {
  return {
    transport: parameters.transport,
    type: parameters.type,
    waypoints: extractCoordinates(waypoints),
    avoid: parameters.avoid,
    alternatives:
      parameters.transport === 'public'
        ? Math.min(parameters.number_of_routes - 1 || 0, 10)
        : Math.min(parameters.number_of_routes - 1 || 0, 2),
    terrain: parameters.terrain,
    fitness: parameters.fitness,
    accurate_approach: parameters.accurate_approach,
    geometry: geometry,
    emergency: parameters.emergency,
    locale: parameters.locale,
    departure_time: parameters.departure_time,
    debug: true,
  };
}

/**
 * Resolves routing parameters to concrete waypoints by converting location names to coordinates
 *
 * This function processes the from_location, to_location, and intermediate waypoints from the
 * routing parameters. For location names, it performs geocoding to get coordinates.
 *
 * @param {RoutingParameters} routingParams - The routing parameters containing locations and coordinates
 * @returns {Promise<WaypointResponse[] | ErrorResponse>} Array of resolved waypoints or error
 */
async function getWaypoints(routingParams: RoutingParameters): Promise<WaypointResponse[] | ErrorResponse> {
  const waypoints: WaypointResponse[] = [];
  const referenceLocationMap: Record<string, [number, number]> = {};

  if (!routingParams.origin.coordinates) {
    const fromLocationParams = routingParams.origin.location;
    if (fromLocationParams?.text) {
      const fromLocationInfo: WaypointResponse | ErrorResponse = await getFirstSearchResult(
        fromLocationParams,
        referenceLocationMap
      );
      if (isErrorResponse(fromLocationInfo)) {
        return wrapError('Unable to resolve start location', fromLocationInfo);
      }
      fromLocationInfo.name = fromLocationParams?.text || fromLocationInfo.name;
      waypoints.push(fromLocationInfo);
    }
  } else {
    waypoints.push({ coordinates: routingParams.origin.coordinates } as WaypointResponse);
  }

  for (const point of routingParams.intermediate_waypoints) {
    if (point.location?.text && !point.location?.poi_categories) {
      const intermediatePointInfo: WaypointResponse | ErrorResponse = await getFirstSearchResult(
        point.location,
        referenceLocationMap
      );
      if (!isErrorResponse(intermediatePointInfo)) {
        waypoints.push(intermediatePointInfo);
      }
    }
  }

  if (!routingParams.destination.coordinates) {
    const toLocationParams = routingParams.destination.location;
    if (toLocationParams?.text) {
      const toLocationInfo: WaypointResponse | ErrorResponse = await getFirstSearchResult(
        toLocationParams,
        referenceLocationMap
      );
      if (isErrorResponse(toLocationInfo)) {
        return wrapError('Unable to resolve destination', toLocationInfo);
      }
      toLocationInfo.name = toLocationParams?.text || toLocationInfo.name;
      waypoints.push(toLocationInfo);
    }
  } else {
    waypoints.push({ coordinates: routingParams.destination.coordinates } as WaypointResponse);
  }

  return waypoints;
}

/**
 * Calculates a route with intermediate stops and optimizes stop placement along the route
 *
 * This function takes the resolved waypoints and calculates an actual route, then finds
 * optimal positions for intermediate stops based on POI categories specified in the parameters.
 *
 * @param {RoutingParameters} routingParams - Routing parameters including intermediate stop preferences
 * @param {WaypointResponse[]} waypoints - Array of resolved waypoints (start, fixed and the end points)
 * @returns {Promise<WaypointResponse[] | ErrorResponse>} Route with optimized intermediate stops or error
 */
async function getRouteIntermediateStops(
  routingParams: RoutingParameters,
  waypoints: WaypointResponse[]
): Promise<WaypointResponse[] | ErrorResponse> {
  const payload = convertParamsToJson(routingParams, waypoints, 'polyline');
  const routingResult = await fetchApiResponse(ML_ROUTING_URL, payload);

  if (isErrorResponse(routingResult)) {
    return wrapError('Route calculation failed', routingResult);
  }

  if (routingResult.routes.length === 0) {
    return { error: 'No route found between these locations' };
  }

  const route: RoutingAPIResponse = routingResult.routes[0];

  const intermediateLocations = await getStopsAlongRouteSearch(
    routingParams.intermediate_waypoints,
    route.points.polyline,
    waypoints
  );
  if (isErrorResponse(intermediateLocations)) {
    return wrapError('Unable to find stops along route', intermediateLocations);
  }

  const routePoints = [waypoints[0], ...intermediateLocations, waypoints[waypoints.length - 1]];
  return routePoints;
}

/**
 * Processes route data to create a standardized route indication object
 *
 * Transforms raw route data from the API into a more user-friendly format with
 * distance, time, simplified instructions, and waypoint information.
 *
 * @param {RoutingAPIResponse[]} routes - Array of route objects from the routing API
 * @param {WaypointResponse[]} waypoints - Array of waypoints for this route
 * @returns {RoutingResponse | ErrorResponse} Standardized route object with instructions and metadata
 */
function buildRouteInstructionsSummary(
  routes: RoutingAPIResponse[],
  waypoints: WaypointResponse[]
): RoutingResponse | ErrorResponse {
  if (isErrorResponse(routes) || !Array.isArray(routes) || routes.length === 0) {
    return { error: 'Unable to make a route between these locations.' } as ErrorResponse;
  }

  const route: RoutingResponse = {
    distance: routes[0].distance / 1000,
    time: routes[0].time / 3600,
    instructions: [],
    waypoints: waypoints,
  };

  if (!routes[0].instructions || routes[0].instructions.length === 0) {
    return route;
  }

  route.instructions = routes[0].instructions.map((instruction: APIInstruction) => ({
    turn: instruction.turn,
    follow: instruction.follow,
  }));

  return route;
}

/**
 * Determines the optimal route path considering intermediate waypoints and stops
 *
 * This function coordinates the routing process by first resolving all waypoints,
 * then determining if intermediate stops need to be calculated along the route.
 *
 * @param {RoutingParameters} routingParams - Complete routing parameters
 * @returns {Promise<WaypointResponse[] | ErrorResponse>} Route path data or error
 */
async function getRoutePath(routingParams: RoutingParameters): Promise<WaypointResponse[] | ErrorResponse> {
  const waypoints = await getWaypoints(routingParams);
  if (isErrorResponse(waypoints)) {
    return waypoints;
  }

  if (waypoints.length === routingParams.intermediate_waypoints.length + 2) {
    return waypoints;
  }

  const routeIntermediateResult = await getRouteIntermediateStops(routingParams, waypoints);
  return routeIntermediateResult;
}

/**
 * Main function to get detailed routing information including waypoints and instructions
 *
 * This is the primary routing function that calculates a complete route with all details.
 * It can return either the raw coordinate path or a full route with turn-by-turn instructions.
 *
 * @param {RoutingParameters} routingParams - Complete routing configuration
 * @param {boolean} [indications=true] - Whether to include turn-by-turn instructions
 * @returns {Promise<RoutingResponse | number[][] | ErrorResponse>} Complete route data or error
 */
export async function getRoutingDetails(
  routingParams: RoutingParameters,
  indications: boolean = true
): Promise<RoutingResponse | number[][] | ErrorResponse> {
  const waypoints = await getRoutePath(routingParams);

  if (isErrorResponse(waypoints)) {
    return waypoints;
  }

  const payload = convertParamsToJson(routingParams, waypoints, 'lineString');
  const routingResult = await fetchApiResponse(ML_ROUTING_URL, payload);
  if (isErrorResponse(routingResult)) {
    return routingResult;
  }

  if (!indications) {
    return routingResult.routes[0].points.coordinates;
  }

  return buildRouteInstructionsSummary(routingResult.routes, waypoints);
}

/**
 * Generates a visual map image of the calculated route
 *
 * This function creates a rendered image of the route path with automatically calculated
 * dimensions based on the route's aspect ratio. The image size scales proportionally
 * between minimum (800x600) and maximum (1080x720) dimensions based on route geography.
 *
 * @param {RoutingParameters} routingParams - Routing parameters for the route to visualize
 * @returns {Promise<AxiosResponse | ErrorResponse>} Image buffer data or error response
 */
export async function getRoutingFrame(routingParams: RoutingParameters): Promise<AxiosResponse | ErrorResponse> {
  const waypoints = await getRoutingDetails(routingParams, false);

  if (isErrorResponse(waypoints) || !Array.isArray(waypoints)) {
    return waypoints as ErrorResponse;
  }

  const renderResult = await getRenderedFrame(waypoints);

  return renderResult;
}
