/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */
import type {
  Instruction,
  RouteResponse,
  RoutingAPIResponse,
  RoutingParameters,
  RoutingResponse,
  RoutingResult,
} from '../schemas/routing-parameters.js';
import { createErrorResponse, fetchApiResponse, wrapError } from '../utils/requests.js';
import { sanitizeRoutingType } from '../utils/routing-type.js';
import { getStopsAlongRouteSearch } from './search-along-route.js';
import { getFirstSearchResult } from './search.js';
import { isErrorResponse } from '../types/index.js';
import type { ErrorResponse, RenderedFrame } from '../types/index.js';
import { getRenderedPath } from './static-map-render.js';
import type { Coordinates, WaypointResponse } from '../schemas/waypoints-parameters.js';
import { API_ENDPOINTS } from '../config/constants.js';
import { WaypointType, type GeometryFormat } from '../types/enums.js';
import type { z } from 'zod';

/** API request payload structure */
export interface RoutingPayload {
  transport: string;
  type: string;
  waypoints: Coordinates[];
  avoid: string[];
  alternatives: number;
  fitness: number;
  geometry: z.infer<typeof GeometryFormat>;
  emergency: boolean;
  locale: string;
  vehicle: {
    profile?: string;
    mass?: number;
    speed?: number;
    fuel?: string;
    charger_ports?: string[];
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
 * Converts routing parameters and waypoints to API request payload format.
 *
 * Transforms typed routing parameters into the JSON structure expected by
 * the MagicLane Routing API, including transport mode, waypoints, vehicle
 * specifications, and optimization preferences.
 *
 * @param {RoutingParameters} parameters - Routing configuration parameters
 * @param {WaypointResponse[]} waypoints - Array of resolved waypoint locations
 * @param {z.infer<typeof GeometryFormat>} geometryFormat - Response geometry format ('polyline' | 'lineString')
 * @returns {RoutingPayload} API-compatible request payload object
 * @internal
 */
function buildRoutingPayload(
  parameters: RoutingParameters,
  waypoints: WaypointResponse[],
  geometryFormat: z.infer<typeof GeometryFormat>
): RoutingPayload {
  const safeType = sanitizeRoutingType(parameters.type, parameters.transport, parameters.vehicle?.profile);
  return {
    transport: parameters.transport,
    type: safeType,
    waypoints: waypoints.map((waypoint) => waypoint.coordinates),
    avoid: parameters.avoid,
    alternatives:
      parameters.transport === 'public'
        ? Math.min(parameters.number_of_routes - 1, 10)
        : Math.min(parameters.number_of_routes - 1, 2),
    fitness: parameters.fitness_factor,
    geometry: geometryFormat,
    emergency: parameters.emergency,
    locale: parameters.locale,
    vehicle: {
      profile: parameters.vehicle?.profile,
      mass: parameters.vehicle?.mass,
      speed: parameters.vehicle?.speed,
      fuel: parameters.vehicle?.fuel,
      charger_ports: parameters.vehicle?.ev?.charger_ports,
      height: parameters.vehicle?.height,
      length: parameters.vehicle?.length,
      width: parameters.vehicle?.width,
      axle: parameters.vehicle?.axle,
      range: parameters.vehicle?.ev?.range,
      departure_soc: parameters.vehicle?.ev?.departure_soc,
      chargerArrival_soc: parameters.vehicle?.ev?.chargerArrival_soc,
      chargerDeparture_soc: parameters.vehicle?.ev?.chargerDeparture_soc,
      destination_soc: parameters.vehicle?.ev?.destination_soc,
      charger_overhead: parameters.vehicle?.ev?.charger_overhead,
      plate: parameters.vehicle?.plate,
    },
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
async function getStaticWaypoints(routingParams: RoutingParameters): Promise<WaypointResponse[] | ErrorResponse> {
  const waypoints: WaypointResponse[] = [];
  const referenceLocationMap: Record<string, Coordinates> = {};

  if (!routingParams.origin?.coordinates) {
    const fromLocationParams = routingParams.origin?.location;
    if (fromLocationParams?.text) {
      const fromLocationInfo: WaypointResponse | ErrorResponse = await getFirstSearchResult(
        fromLocationParams,
        referenceLocationMap
      );
      if (isErrorResponse(fromLocationInfo)) {
        return wrapError('Unable to resolve start location', fromLocationInfo);
      }
      fromLocationInfo.name = fromLocationParams.text;
      waypoints.push(fromLocationInfo);
    }
  } else {
    const coordinates = routingParams.origin.coordinates;
    waypoints.push({
      coordinates: [coordinates.longitude, coordinates.latitude],
      name: 'Input origin coordinates',
    } as WaypointResponse);
  }

  for (const point of routingParams.intermediate_waypoints) {
    if (
      point.type === WaypointType.Enum.along_route_poi ||
      (!point.waypoint?.coordinates && !point.waypoint?.location)
    ) {
      continue;
    }
    if (point.waypoint?.coordinates) {
      waypoints.push({
        coordinates: [point.waypoint.coordinates.longitude, point.waypoint.coordinates.latitude],
        name: 'Input waypoint coordinates',
      } as WaypointResponse);
    } else {
      // The `continue` guard above guarantees a location is present whenever no
      // coordinates were supplied, so the former `else if (point.waypoint?.location)`
      // had an unreachable false branch. A plain `else` keeps behaviour identical
      // while removing the dead (uncoverable) branch.
      const intermediatePointInfo: WaypointResponse | ErrorResponse = await getFirstSearchResult(
        point.waypoint.location!,
        referenceLocationMap
      );
      if (!isErrorResponse(intermediatePointInfo)) {
        waypoints.push(intermediatePointInfo);
      }
    }
  }

  if (!routingParams.destination.coordinates) {
    const toLocationParams = routingParams.destination?.location;
    if (toLocationParams?.text) {
      const toLocationInfo: WaypointResponse | ErrorResponse = await getFirstSearchResult(
        toLocationParams,
        referenceLocationMap
      );
      if (isErrorResponse(toLocationInfo)) {
        return wrapError('Unable to resolve destination', toLocationInfo);
      }
      toLocationInfo.name = toLocationParams.text;
      waypoints.push(toLocationInfo);
    }
  } else {
    const coordinates = routingParams.destination.coordinates;
    waypoints.push({
      coordinates: [coordinates.longitude, coordinates.latitude],
      name: 'Input destination coordinates',
    } as WaypointResponse);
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
  const payload = buildRoutingPayload(routingParams, waypoints, 'polyline');
  const routingResult = await fetchApiResponse<RoutingAPIResponse>(API_ENDPOINTS.ROUTING, payload);

  if (isErrorResponse(routingResult)) {
    return wrapError('Route calculation failed', routingResult);
  }

  if (!routingResult.routes || routingResult.routes.length === 0) {
    return createErrorResponse('Unable to find a route between these locations.', 404);
  }

  const route: RouteResponse = routingResult.routes[0];
  const intermediateLocations = await getStopsAlongRouteSearch(
    routingParams.intermediate_waypoints,
    route.points.polyline,
    route.distance,
    waypoints
  );
  if (isErrorResponse(intermediateLocations)) {
    return wrapError('Unable to find stops along route', intermediateLocations);
  }

  const routePoints = [waypoints[0], ...intermediateLocations, waypoints[waypoints.length - 1]];

  return routePoints.filter((wp, idx, arr) => {
    if (idx === 0) return true;
    const [prevLon, prevLat] = arr[idx - 1].coordinates;
    const [curLon, curLat] = wp.coordinates;
    return prevLon !== curLon || prevLat !== curLat;
  });
}

/**
 * Processes route data to create a standardized route indication object.
 *
 * Transforms raw route data from the API into a more user-friendly format.
 * Converts distance from meters to kilometers and time from seconds to hours.
 * Simplifies instructions by removing technical fields (id, heading, point, street, distance, time).
 *
 * @param {RoutingAPIResponse} route - Route object from the routing API
 * @param {WaypointResponse[] | [number, number][]} waypoints - Array of waypoint objects or coordinate pairs for this route
 * @returns {RoutingResponse} Standardized route object with instructions and metadata
 */
export function buildRouteInstructionsSummary(
  route: RouteResponse,
  waypoints: WaypointResponse[] | [number, number][]
): RoutingResponse {
  const routeResult: RoutingResponse = {
    distance: route.distance / 1000,
    time: route.time / 3600,
    instructions: [] as Instruction[],
    waypoints: waypoints,
  };

  if (!route.instructions || route.instructions.length === 0) {
    return routeResult;
  }

  routeResult.instructions = route.instructions.map((instruction: Instruction) => {
    const {
      heading: _heading,
      point: _point,
      street: _street,
      distance: _distance,
      time: _time,
      ...rest
    } = instruction;
    return rest;
  });

  return routeResult;
}

/**
 * Calculates the optimal route considering intermediate waypoints and stops.
 *
 * Coordinates the routing process by first resolving all waypoints. If not all intermediate
 * waypoints were resolved (e.g., POI searches required), calculates the route with stop
 * optimization. Then performs the final routing calculation and returns the complete route data.
 *
 * @param {RoutingParameters} routingParams - Complete routing parameters
 * @returns {Promise<RoutingResult | ErrorResponse>} Route data with waypoints or error
 */
export async function getRoutingApiResponse(routingParams: RoutingParameters): Promise<RoutingResult | ErrorResponse> {
  let waypoints: WaypointResponse[] | ErrorResponse = await getStaticWaypoints(routingParams);
  if (isErrorResponse(waypoints)) {
    return waypoints;
  }

  if (waypoints.length !== routingParams.intermediate_waypoints.length + 2) {
    const routeIntermediateResult = await getRouteIntermediateStops(routingParams, waypoints);
    if (isErrorResponse(routeIntermediateResult)) {
      return routeIntermediateResult;
    }
    waypoints = routeIntermediateResult;
  }

  const payload = buildRoutingPayload(routingParams, waypoints, 'lineString');
  const routingResult = await fetchApiResponse<RoutingAPIResponse>(API_ENDPOINTS.ROUTING, payload);
  if (isErrorResponse(routingResult)) {
    return routingResult;
  }

  const routesData: RoutingAPIResponse = routingResult;
  if (routesData.routes.length === 0) {
    return createErrorResponse('Unable to compute route using these input parameters.', 500);
  }

  return { route: routesData.routes[0], waypoints } as RoutingResult;
}

/**
 * Calculates a complete route with formatted turn-by-turn instructions and metadata.
 *
 * This is the primary routing function that generates a full route with waypoints,
 * distance, time, and detailed navigation instructions in a user-friendly format.
 *
 * @param {RoutingParameters} routingParams - Complete routing configuration
 * @returns {Promise<RoutingResponse | ErrorResponse>} Complete route data with instructions or error
 */
export async function getRoutingDetails(routingParams: RoutingParameters): Promise<RoutingResponse | ErrorResponse> {
  const result = await getRoutingApiResponse(routingParams);

  if (isErrorResponse(result)) {
    return result;
  }

  return buildRouteInstructionsSummary(result.route, result.waypoints);
}

/**
 * Extracts the coordinate path from a calculated route.
 *
 * Calculates the route and returns only the array of [longitude, latitude] coordinates
 * representing the route path. Useful for map rendering or geometric operations without
 * the full instruction details.
 *
 * @param {RoutingParameters} routingParams - Complete routing configuration
 * @returns {Promise<[number, number][] | ErrorResponse>} Array of coordinate pairs or error
 */
export async function getRoutingCoordinates(
  routingParams: RoutingParameters
): Promise<[number, number][] | ErrorResponse> {
  const result = await getRoutingApiResponse(routingParams);
  if (isErrorResponse(result)) {
    return result;
  }

  if (!result.route.points?.coordinates) {
    return createErrorResponse('Routing coordinates are not available.', 500);
  }

  return result.route.points.coordinates.map((coord: number[]) => [coord[0], coord[1]]);
}

/**
 * Generates a visual map image of the calculated route
 *
 * This function creates a rendered image of the route path with automatically calculated
 * dimensions based on the route's aspect ratio. The image size scales proportionally
 * between minimum (800x600) and maximum (1080x720) dimensions based on route geography.
 *
 * The route is calculated once and reused for both the rendered image and the
 * returned {@link RoutingResponse} details (turn-by-turn instructions, distance,
 * duration, waypoints), so callers get the visual and its data from a single call.
 *
 * @param {RoutingParameters} routingParams - Routing parameters for the route to visualize
 * @param {string} outputFormat - Desired image format for the rendered output ('jpeg', 'png' or 'webp')
 * @returns {Promise<RenderedFrame<RoutingResponse> | ErrorResponse>} Rendered map frame with route overlay plus route details, or error details if calculation fails
 */
export async function getRoutingFrame(
  routingParams: RoutingParameters,
  outputFormat: string
): Promise<RenderedFrame<RoutingResponse> | ErrorResponse> {
  const result = await getRoutingApiResponse(routingParams);
  if (isErrorResponse(result)) {
    return result;
  }

  if (!result.route.points?.coordinates) {
    return createErrorResponse('Routing coordinates are not available.', 500);
  }

  const coordinates = result.route.points.coordinates.map((coord: number[]) => [coord[0], coord[1]]);
  const image = await getRenderedPath(coordinates, outputFormat);
  if (isErrorResponse(image)) {
    return image;
  }

  const info = buildRouteInstructionsSummary(result.route, result.waypoints);
  return { image, info };
}
