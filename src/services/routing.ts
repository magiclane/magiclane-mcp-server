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
  RouteSummary,
} from '../schemas/routing-parameters.js';
import { createErrorResponse, fetchApiResponse, wrapError } from '../utils/requests.js';
import { routingTypeNote, sanitizeRoutingType } from '../utils/routing-type.js';
import { encodePolyline } from '../utils/polyline.js';
import { buildVehiclePayload, type VehiclePayload } from '../utils/vehicle-payload.js';
import { getStopsAlongRouteSearch } from './search-along-route.js';
import { farFromReferenceNote, getFirstSearchResult } from './search.js';
import { isErrorResponse } from '../types/index.js';
import type { ErrorResponse, RenderedFrame } from '../types/index.js';
import { getRenderedPath } from './static-map-render.js';
import type { Coordinates, WaypointResponse } from '../schemas/waypoints-parameters.js';
import { API_ENDPOINTS, ROUTING_LIMITS } from '../config/constants.js';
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
  sections?: string[];
  vehicle: VehiclePayload;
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
    // The API computes at most 9 alternatives for public transport and 2 for the other modes.
    alternatives: Math.min(
      parameters.number_of_routes - 1,
      parameters.transport === 'public' ? ROUTING_LIMITS.MAX_PUBLIC_ALTERNATIVES : ROUTING_LIMITS.MAX_ALTERNATIVES
    ),
    fitness: parameters.fitness_factor,
    geometry: geometryFormat,
    emergency: parameters.emergency,
    locale: parameters.locale,
    sections: parameters.sections,
    vehicle: buildVehiclePayload(parameters.vehicle),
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
      point.type === WaypointType.enum.along_route_poi ||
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
 * Converts one route of the API to the summary the tools return.
 *
 * Distance becomes kilometers and time hours. Instructions keep the maneuver, its texts and
 * the battery levels, without the positional fields (id stays; heading, point, street,
 * distance, time go). The EV energy, segments (charging stops), public transport data and
 * sections are passed on as the API gives them.
 *
 * A brief summary (an alternative route, or `details` other than "full") leaves out the
 * turn-by-turn instructions and the stops of the public transport legs: they make up most
 * of a result, and ten public transport options with all of them overflow a client's limit.
 *
 * With a `routeFormat` of "points" or "polyline" the route line replaces the instructions: as
 * [longitude, latitude] pairs, or as one encoded polyline (precision 5, latitude first).
 *
 * @param {RouteResponse} route - One route of the routing API answer
 * @param {boolean} brief - Leave out the instructions and the transit stops
 * @param {string} routeFormat - "instructions" (default), "points" or "polyline"
 * @returns {RouteSummary} The route summary
 */
function summarizeRoute(
  route: RouteResponse,
  brief = false,
  routeFormat: RoutingParameters['route_format'] = 'instructions'
): RouteSummary {
  const summary: RouteSummary = {
    distance: route.distance / 1000,
    time: route.time / 3600,
  };
  if (routeFormat !== 'instructions') {
    // Rounded to 5 decimals (about 1 m), the precision of the encoded polyline.
    const line = (route.points?.coordinates ?? []).map((c): Coordinates => [
      Math.round(c[0] * 1e5) / 1e5,
      Math.round(c[1] * 1e5) / 1e5,
    ]);
    if (routeFormat === 'points') summary.points = line;
    else summary.polyline = encodePolyline(line.map(([longitude, latitude]) => [latitude, longitude]));
  } else if (!brief) {
    summary.instructions = (route.instructions ?? []).map((instruction: Instruction) => {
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
  }
  if (route.consumedEnergy !== undefined) summary.consumedEnergy = route.consumedEnergy;
  if (route.averageConsumption !== undefined) summary.averageConsumption = route.averageConsumption;
  if (route.segments) summary.segments = route.segments;
  if (route.pt) {
    summary.pt =
      brief && route.pt.legs ? { ...route.pt, legs: route.pt.legs.map(({ stops: _stops, ...leg }) => leg) } : route.pt;
  }
  if (route.sections) summary.sections = route.sections;
  return summary;
}

/**
 * Processes route data to create a standardized route indication object.
 *
 * Transforms raw route data from the API into a more user-friendly format (see
 * {@link summarizeRoute}), with the route's waypoints and, when the API returned them,
 * its alternative routes. Alternatives are always brief (totals, energy, fare and legs,
 * no turn-by-turn instructions); the main route is brief unless `details` is "full".
 *
 * @param {RouteResponse} route - The main route from the routing API
 * @param {WaypointResponse[] | [number, number][]} waypoints - Array of waypoint objects or coordinate pairs for this route
 * @param {RouteResponse[]} alternatives - The alternative routes after the main one, if any
 * @param {string} details - The requested level of detail; "full" includes the instructions
 * @param {string} routeFormat - "instructions" (default), or "points" / "polyline" to return the
 *   line of every route instead of the instructions
 * @returns {RoutingResponse} Standardized route object with instructions and metadata
 */
export function buildRouteInstructionsSummary(
  route: RouteResponse,
  waypoints: WaypointResponse[] | [number, number][],
  alternatives: RouteResponse[] = [],
  details: RoutingParameters['details'] = 'full',
  routeFormat: RoutingParameters['route_format'] = 'instructions'
): RoutingResponse {
  return {
    ...summarizeRoute(route, details !== 'full', routeFormat),
    ...(alternatives.length > 0 && {
      alternatives: alternatives.map((alternative) => summarizeRoute(alternative, true, routeFormat)),
    }),
    waypoints,
  };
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

  const [route, ...alternatives] = routesData.routes;
  return { route, waypoints, ...(alternatives.length > 0 && { alternatives }) };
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

  const summary = buildRouteInstructionsSummary(
    result.route,
    result.waypoints,
    result.alternatives,
    routingParams.details,
    routingParams.route_format
  );
  const notes = routingNotes(routingParams, summary);
  return notes.length > 0 ? { ...summary, notes } : summary;
}

/**
 * What the caller should know about how a route was calculated, beyond the route itself.
 *
 * @param routingParams - The request
 * @param summary - The route returned for it
 * @returns Notes in plain words; empty when there is nothing to report
 */
function routingNotes(routingParams: RoutingParameters, summary: RoutingResponse): string[] {
  const notes: string[] = [];
  const vehicle = routingParams.vehicle;
  const typeNote = routingTypeNote(
    routingParams.type,
    sanitizeRoutingType(routingParams.type, routingParams.transport, vehicle?.profile),
    routingParams.transport
  );
  if (typeNote) notes.push(typeNote);

  const ends: [string, RoutingResponse['waypoints'][number] | undefined][] = [
    ['origin', summary.waypoints[0]],
    ['destination', summary.waypoints[summary.waypoints.length - 1]],
  ];
  for (const [role, place] of ends) {
    const farNote = place && farFromReferenceNote(role, place);
    if (farNote) notes.push(farNote);
  }

  // Without the vehicle's DC power the API plans every stop at the AC power, 11 kW by
  // default, also at a fast charger: hours per stop instead of minutes.
  const charges = summary.segments?.some((segment) => segment.chargingStop !== undefined) ?? false;
  if (charges && vehicle?.ev && vehicle.ev.dc_max_power === undefined) {
    notes.push(
      'vehicle.ev.dc_max_power was not given, so the charging stops are planned at the AC charge power ' +
        '(ac_max_power, 11 kW by default) even at fast chargers: give dc_max_power (in watts) for realistic ' +
        'charging and arrival times'
    );
  }
  return notes;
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

  const info = buildRouteInstructionsSummary(
    result.route,
    result.waypoints,
    result.alternatives,
    undefined,
    routingParams.route_format
  );
  return { image, info };
}
