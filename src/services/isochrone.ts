/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  IsochroneAPIResponse,
  IsochroneParameters,
  IsochroneResponse,
  IsochroneResults,
} from '../schemas/isochrone-parameters.js';
import type { Coordinates, WaypointResponse } from '../schemas/waypoints-parameters.js';
import { fetchApiResponse, wrapError, createErrorResponse } from '../utils/requests.js';
import { isochroneRoutingType } from '../utils/routing-type.js';
import { buildVehiclePayload, type VehiclePayload } from '../utils/vehicle-payload.js';
import { IsochroneEVParametersSchema } from '../schemas/vehicle-parameters.js';

/** The EV fields the Isochrones API accepts: the API rejects the others with HTTP 400. */
const ISOCHRONE_EV_FIELDS = Object.keys(IsochroneEVParametersSchema.shape);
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
 * EV block for electric vehicles: the energy model, battery levels and weather fields
 * (see `IsochroneEVParametersSchema`). Optional fields left unset are dropped when the
 * payload is serialized. The routing-only fields (`plate` and the charging settings)
 * are not sent: the Isochrones API rejects them.
 */
export interface IsochronePayload {
  transport: string;
  type: string;
  departure: [number, number];
  ranges: number[];
  avoid: string[];
  geometry: string;
  locale: string;
  fitness?: number;
  emergency?: boolean;
  avoid_geofence_areas?: string[];
  avoid_geofence_anti_areas?: string[];
  unreliable_maneuver_penalty?: number;
  vehicle?: VehiclePayload;
}

/**
 * Builds isochrone API request payload.
 *
 * Transforms user-provided isochrone parameters into the specific JSON structure
 * required by the MagicLane API. When `parameters.vehicle` is present, its
 * dimensions, fuel type, and EV block are flattened onto the `vehicle` payload
 * object that the API expects (matching the shape used by the routing service).
 * The `vehicle` block is omitted entirely when neither `parameters.vehicle` nor the
 * top-level `profile` shortcut is given.
 *
 * @param {IsochroneParameters} parameters - User-provided isochrone calculation parameters
 * @param {Coordinates} waypoints - Resolved coordinate array for departure point [lon, lat]
 * @returns {IsochronePayload} API-compatible request payload with transport, ranges, geometry, and optional vehicle profile
 * @internal
 */
function buildIsochronePayload(parameters: IsochroneParameters, waypoints: Coordinates): IsochronePayload {
  const v = parameters.vehicle;
  // `vehicle.profile` (when provided) overrides the top-level `profile` shortcut.
  const profile = v?.profile ?? parameters.profile;
  return {
    transport: parameters.transport,
    type: isochroneRoutingType(parameters),
    departure: waypoints,
    ranges: parameters.ranges,
    avoid: parameters.avoid,
    geometry: 'lineString',
    locale: parameters.locale,
    fitness: parameters.fitness_factor,
    emergency: parameters.emergency,
    avoid_geofence_areas: parameters.avoid_geofence_areas,
    avoid_geofence_anti_areas: parameters.avoid_geofence_anti_areas,
    unreliable_maneuver_penalty: parameters.unreliable_maneuver_penalty,
    ...(v || profile
      ? {
          vehicle: buildVehiclePayload(v, profile, ISOCHRONE_EV_FIELDS),
        }
      : {}),
  };
}

/**
 * A reachable area narrower than this, for a range that should reach much further, means the
 * departure sits on a piece of road the vehicle cannot leave: a pedestrian zone, a closed street.
 * The API then answers with the few meters around the point instead of an error.
 */
const ISOLATED_AREA_METERS = 150;

/** Ranges from which an area that small cannot be right, per unit of the routing type. */
const MIN_RANGE_FOR_ISOLATION_CHECK: Record<string, number> = {
  fastest: 300, // seconds: five minutes on foot is already 400 m
  scenic: 300,
  shortest: 500, // meters
  economic: 100, // watt-hours
};

/** How far from the departure the nearby points are tried, in meters, and in which directions. */
const NEARBY_OFFSET_METERS = 250;
const NEARBY_DIRECTIONS: [number, number][] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

const METERS_PER_DEGREE = 111320;

/** The longer side of an area's bounding box, in meters. */
function areaExtentMeters(isochrone: IsochroneResponse): number {
  const coordinates = isochrone.points?.coordinates ?? [];
  if (coordinates.length === 0) return 0;
  const longitudes = coordinates.map((c) => c[0]);
  const latitudes = coordinates.map((c) => c[1]);
  const latitude = (Math.max(...latitudes) + Math.min(...latitudes)) / 2;
  const width =
    (Math.max(...longitudes) - Math.min(...longitudes)) * METERS_PER_DEGREE * Math.cos((latitude * Math.PI) / 180);
  const height = (Math.max(...latitudes) - Math.min(...latitudes)) * METERS_PER_DEGREE;
  return Math.max(width, height);
}

/** The widest area of an answer, in meters. */
const widestExtentMeters = (isochrones: IsochroneResponse[]): number =>
  Math.max(0, ...isochrones.map(areaExtentMeters));

/** The point `meters` away from `origin` in a direction given as [east, north]. */
function offsetPoint(origin: Coordinates, [east, north]: [number, number], meters: number): Coordinates {
  const metersPerDegreeLongitude = METERS_PER_DEGREE * Math.cos((origin[1] * Math.PI) / 180);
  return [
    Math.round((origin[0] + (east * meters) / metersPerDegreeLongitude) * 1e6) / 1e6,
    Math.round((origin[1] + (north * meters) / METERS_PER_DEGREE) * 1e6) / 1e6,
  ];
}

/** Requests the isochrones of one payload; an answer without any area is an error. */
async function requestIsochrones(payload: IsochronePayload): Promise<IsochroneResponse[] | ErrorResponse> {
  const response = await fetchApiResponse<IsochroneAPIResponse>(API_ENDPOINTS.ISOCHRONE, payload);
  if (isErrorResponse(response)) {
    return wrapError('Isochrone API request failed', response);
  }
  const isochrones = response.routes ?? [];
  if (isochrones.length === 0) {
    return createErrorResponse('Unable to compute isochrone using these input parameters.', 404);
  }
  return isochrones;
}

/**
 * Main function to calculate isochrone polygons for reachability analysis
 *
 * This function coordinates the entire isochrone calculation process by resolving departure locations,
 * formatting API requests, and returning polygon data for travel time analysis.
 *
 * When the departure lies on a road the transport mode cannot leave (the centre point of a city
 * is often in its pedestrian zone), the API answers with an area a few meters wide. That answer
 * is detected by its size, the areas are computed again from four points 250 m around the
 * departure, and the widest of those is returned with a `note` and the `departure` used. When no
 * nearby point does better, the small areas are returned with a note saying why.
 *
 * @param {IsochroneParameters} isochroneParams - Complete isochrone configuration
 * @returns {Promise<IsochroneResults | ErrorResponse>} Every isochrone (one per range, in the order of
 *   `ranges`), or an error
 */
export async function getIsochroneContent(
  isochroneParams: IsochroneParameters
): Promise<IsochroneResults | ErrorResponse> {
  const waypoints: WaypointResponse | ErrorResponse = await getLocation(isochroneParams.departure);
  if (!waypoints || isErrorResponse(waypoints)) {
    return waypoints;
  }

  const payload = buildIsochronePayload(isochroneParams, waypoints.coordinates);
  const isochrones = await requestIsochrones(payload);
  if (isErrorResponse(isochrones)) {
    return isochrones;
  }

  const minRange = MIN_RANGE_FOR_ISOLATION_CHECK[payload.type];
  const extent = widestExtentMeters(isochrones);
  const isolated = minRange !== undefined && Math.max(...payload.ranges) >= minRange && extent < ISOLATED_AREA_METERS;
  if (!isolated) {
    return { isochrones };
  }

  const nearby = await Promise.all(
    NEARBY_DIRECTIONS.map(async (direction) => {
      const departure = offsetPoint(payload.departure, direction, NEARBY_OFFSET_METERS);
      const result = await requestIsochrones({ ...payload, departure });
      return isErrorResponse(result)
        ? undefined
        : { departure, isochrones: result, extent: widestExtentMeters(result) };
    })
  );
  const best = nearby.filter((candidate) => candidate !== undefined).sort((a, b) => b.extent - a.extent)[0];
  if (best && best.extent >= ISOLATED_AREA_METERS) {
    return {
      isochrones: best.isochrones,
      departure: best.departure,
      note:
        `The departure lies on a road that "${payload.transport}" cannot leave (for example a pedestrian zone), ` +
        `so the areas were computed from a point ${NEARBY_OFFSET_METERS} m away: ` +
        `${best.departure[1]}, ${best.departure[0]} (latitude, longitude).`,
    };
  }
  return {
    isochrones,
    note:
      `The reachable area is only about ${Math.round(extent)} m wide: the departure probably lies on a road ` +
      `that "${payload.transport}" cannot leave (for example a pedestrian zone or a closed street). ` +
      'Try a departure on a nearby open road.',
  };
}

/**
 * Generates a visual map frame displaying the reachable area for geographical visualization
 *
 * The static renderer draws one outline, so the image shows the outermost isochrone (the
 * largest range); the returned details carry every isochrone of the request. The
 * isochrones are computed once and reused for both the image and the details.
 *
 * @param {IsochroneParameters} isochroneParams - Complete isochrone configuration including transport mode and ranges
 * @param {string} outputFormat - Desired image format for the rendered output ('jpeg', 'png' or 'webp')
 * @returns {Promise<RenderedFrame<IsochroneResults> | ErrorResponse>} Rendered map frame plus every isochrone, or error details if calculation fails
 */
export async function getIsochroneFrame(
  isochroneParams: IsochroneParameters,
  outputFormat: string
): Promise<RenderedFrame<IsochroneResults> | ErrorResponse> {
  const result = await getIsochroneContent(isochroneParams);
  if (isErrorResponse(result)) {
    return result;
  }

  // getIsochroneContent never returns an empty list.
  const outermost = result.isochrones.reduce((a, b) => (b.distance > a.distance ? b : a));
  const image = await getRenderedPath(outermost.points.coordinates, outputFormat);
  if (isErrorResponse(image)) {
    return image;
  }

  return { image, info: result };
}
