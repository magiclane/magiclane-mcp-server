/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { RoundTripParameters } from '../schemas/round-trip-parameters.js';
import { createErrorResponse, fetchApiResponse, wrapError } from '../utils/requests.js';
import { routingTypeNote, sanitizeRoutingType } from '../utils/routing-type.js';
import { buildVehiclePayload, type VehiclePayload } from '../utils/vehicle-payload.js';
import { isErrorResponse } from '../types/index.js';
import type { ErrorResponse, RenderedFrame } from '../types/index.js';
import { farFromReferenceNote, getLocation } from './search.js';
import { getRenderedPath } from './static-map-render.js';
import { buildRouteInstructionsSummary } from './routing.js';
import { GeometryFormat } from '../types/enums.js';
import { API_ENDPOINTS } from '../config/constants.js';
import type {
  RouteResponse,
  RoutingAPIResponse,
  RoutingResponse,
  RoutingResult,
} from '../schemas/routing-parameters.js';
import type { Coordinates, WaypointResponse } from '../schemas/waypoints-parameters.js';

/**
 * API request payload structure for round-trip routing.
 *
 * `profile` is the resolved sub-profile shortcut (top-level `profile`, possibly
 * overridden by `vehicle.profile`). The optional `vehicle` block additionally
 * carries dimensions/weight for truck/lorry. Electric vehicles are not offered for round
 * trips (the API rejects them), so there is no EV block.
 */
interface RoundTripPayload {
  transport: string;
  type: string;
  waypoints: Coordinates[];
  avoid: string[];
  profile?: string;
  locale: string;
  geometry: string;
  departure_time: number;
  roundtrip: {
    range: number;
    random: number;
  };
  vehicle?: VehiclePayload;
}

/**
 * Builds round-trip API request payload.
 *
 * Transforms user-provided round-trip parameters into the specific JSON structure
 * required by the MagicLane API for round-trip route calculation. The API calculates
 * a circular route that returns to the starting point within the specified time range.
 *
 * Profile resolution: when `parameters.vehicle.profile` is provided it overrides the
 * top-level `parameters.profile`; the resolved value is sent as the top-level
 * `profile` payload field. When `parameters.vehicle` is present, its dimensions,
 * and fuel type are also sent on the `vehicle` payload object
 * (same shape as routing). The `vehicle` block is omitted when `parameters.vehicle`
 * is undefined.
 *
 * @param {RoundTripParameters} parameters - User-provided round-trip calculation parameters
 * @param {Coordinates} waypoints - Resolved coordinate array for starting point [lon, lat]
 * @returns {RoundTripPayload} API-compatible request payload with transport, range, route settings, and optional vehicle profile
 * @internal
 */
function buildRoundTripPayload(parameters: RoundTripParameters, waypoints: Coordinates): RoundTripPayload {
  const v = parameters.vehicle;
  // `vehicle.profile` (when provided) overrides the top-level `profile`.
  const resolvedProfile = v?.profile ?? parameters.profile;
  const safeType = sanitizeRoutingType(parameters.type, parameters.transport, resolvedProfile);
  return {
    transport: parameters.transport,
    type: safeType,
    waypoints: [waypoints],
    avoid: parameters.avoid,
    profile: resolvedProfile,
    locale: parameters.locale,
    geometry: String(GeometryFormat.enum.lineString),
    departure_time: parameters.departure_time,
    roundtrip: {
      range: parameters.range,
      random: parameters.random_seed,
    },
    ...(v
      ? {
          vehicle: buildVehiclePayload(v),
        }
      : {}),
  };
}

/**
 * Calculates raw round-trip route data for API responses
 *
 * Resolves starting location coordinates and calculates a circular route that returns
 * to the origin within the specified time or distance range. Returns the raw routing
 * API response without additional processing or formatting.
 *
 * @param {RoundTripParameters} roundTripParams - Complete round-trip configuration including transport mode and range
 * @returns {Promise<RouteResponse | ErrorResponse>} Raw routing API response with route data or error details
 */
export async function getRoundTripApiResponse(
  roundTripParams: RoundTripParameters
): Promise<RoutingResult | ErrorResponse> {
  const waypoints: WaypointResponse | ErrorResponse = await getLocation(roundTripParams.departure);

  if (isErrorResponse(waypoints)) {
    return wrapError('Unable to resolve departure location for round-trip route.', waypoints);
  }

  const payload = buildRoundTripPayload(roundTripParams, waypoints.coordinates);
  const routingResult = await fetchApiResponse<RoutingAPIResponse>(API_ENDPOINTS.ROUTING, payload);
  if (isErrorResponse(routingResult)) {
    return routingResult;
  }

  const routesResult: RouteResponse[] = routingResult.routes ?? [];
  if (routesResult.length === 0) {
    return createErrorResponse('Unable to compute round trip route using these input parameters.', 404);
  }

  return { route: routesResult[0], waypoints: [waypoints] };
}

/**
 * Generates formatted round-trip route with turn-by-turn instructions and summary
 *
 * Calculates a circular round-trip route and formats it into a structured response containing
 * waypoints, turn-by-turn navigation instructions, distance, time, and route summary information.
 * The route starts and ends at the same location within the specified time or distance range.
 *
 * @param {RoundTripParameters} roundTripParams - Complete round-trip configuration including transport mode and range
 * @returns {Promise<RoutingResponse | ErrorResponse>} Formatted route response with instructions and summary, or error details
 */
export async function getRoundTripDetails(
  roundTripParams: RoundTripParameters
): Promise<RoutingResponse | ErrorResponse> {
  const routesResult: RoutingResult | ErrorResponse = await getRoundTripApiResponse(roundTripParams);
  if (isErrorResponse(routesResult)) {
    return routesResult;
  }

  const summary = buildRouteInstructionsSummary(routesResult.route, routesResult.waypoints);
  const notes = roundTripNotes(roundTripParams, summary);
  return notes.length > 0 ? { ...summary, notes } : summary;
}

/** A loop this far from the requested range (as a fraction of it) is reported to the caller. */
const RANGE_TOLERANCE = 0.15;

/**
 * What the caller should know about a loop, beyond the loop itself: a replaced `type`, and
 * a length or duration that misses the requested `range`. The API builds loops from the
 * roads around the start, so the range is a target, not a guarantee.
 *
 * @param roundTripParams - The request
 * @param summary - The loop returned for it (distance in km, time in hours)
 * @returns Notes in plain words; empty when there is nothing to report
 */
function roundTripNotes(roundTripParams: RoundTripParameters, summary: RoutingResponse): string[] {
  const notes: string[] = [];
  const profile = roundTripParams.vehicle?.profile ?? roundTripParams.profile;
  const usedType = sanitizeRoutingType(roundTripParams.type, roundTripParams.transport, profile);
  const typeNote = routingTypeNote(roundTripParams.type, usedType, roundTripParams.transport);
  if (typeNote) notes.push(typeNote);

  const farNote = summary.waypoints[0] && farFromReferenceNote('departure', summary.waypoints[0]);
  if (farNote) notes.push(farNote);

  const byDistance = usedType === 'shortest';
  const asked = byDistance ? roundTripParams.range / 1000 : roundTripParams.range / 60;
  const got = byDistance ? summary.distance : summary.time * 60;
  const difference = (got - asked) / asked;
  if (Math.abs(difference) > RANGE_TOLERANCE) {
    const unit = byDistance ? 'km' : 'min';
    notes.push(
      `the loop is ${got.toFixed(1)} ${unit}, ${Math.round(Math.abs(difference) * 100)}% ` +
        `${difference < 0 ? 'shorter' : 'longer'} than the ${asked.toFixed(1)} ${unit} asked for: the range is a ` +
        'target the API approximates with the roads around the start; another `random_seed` or a slightly ' +
        'different `range` gives a different loop'
    );
  }
  return notes;
}

/**
 * Extracts coordinate path from round-trip route calculation
 *
 * Calculates a circular round-trip route and returns only the geographic coordinate path
 * without formatting or navigation instructions. Useful for map rendering or coordinate-based
 * operations. Returns [longitude, latitude] pairs stripped of altitude information.
 *
 * @param {RoundTripParameters} roundTripParams - Complete round-trip configuration including transport mode and range
 * @returns {Promise<[number, number][] | ErrorResponse>} Array of coordinate pairs [lon, lat] forming the route path, or error details
 */
export async function getRoundTripCoordinates(
  roundTripParams: RoundTripParameters
): Promise<[number, number][] | ErrorResponse> {
  const routesResult: RoutingResult | ErrorResponse = await getRoundTripApiResponse(roundTripParams);
  if (isErrorResponse(routesResult)) {
    return routesResult;
  }

  if (!routesResult.route.points?.coordinates) {
    return createErrorResponse('Round trip coordinates are not available.', 500);
  }

  return routesResult.route.points.coordinates.map((coord: number[]) => [coord[0], coord[1]]);
}

/**
 * Generates a visual map frame displaying round-trip route for geographical visualization
 *
 * Combines round-trip route calculation with map rendering to produce a visual representation
 * of the circular journey path. The rendered map shows the complete route from start point
 * back to the same location. The route is calculated once and reused for both the rendered
 * image and the returned {@link RoutingResponse} details (distance, duration, instructions,
 * waypoints), so callers get the visual and its data from a single call.
 *
 * @param {RoundTripParameters} roundTripParams - Complete round-trip configuration including transport mode and time range
 * @param {string} outputFormat - Desired image format for the rendered output ('jpeg', 'png' or 'webp')
 * @returns {Promise<RenderedFrame<RoutingResponse> | ErrorResponse>} Rendered map frame with round-trip route overlay plus route details, or error details if calculation fails
 */
export async function getRoundTripFrame(
  roundTripParams: RoundTripParameters,
  outputFormat: string
): Promise<RenderedFrame<RoutingResponse> | ErrorResponse> {
  const routesResult: RoutingResult | ErrorResponse = await getRoundTripApiResponse(roundTripParams);
  if (isErrorResponse(routesResult)) {
    return routesResult;
  }

  if (!routesResult.route.points?.coordinates) {
    return createErrorResponse('Round trip coordinates are not available.', 500);
  }

  const coordinates = routesResult.route.points.coordinates.map((coord: number[]) => [coord[0], coord[1]]);
  const image = await getRenderedPath(coordinates, outputFormat);
  if (isErrorResponse(image)) {
    return image;
  }

  const info = buildRouteInstructionsSummary(routesResult.route, routesResult.waypoints);
  return { image, info };
}
