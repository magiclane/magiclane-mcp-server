/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { TransportType, RoutingType, AvoidableFeature } from '../types/enums.js';
import { WaypointLocationSchema } from './waypoints-parameters.js';
import { ISOCHRONE_DEFAULTS, ROUTING_DEFAULTS } from '../config/constants.js';
import { z } from 'zod';

/**
 * Main isochrone parameters schema for travel time/distance area calculations.
 *
 * Validates and structures parameters needed for isochrone analysis, including
 * transport mode, calculation type, origin point, range values, and routing preferences.
 * Isochrones represent areas reachable within specified time or distance limits.
 *
 */
export const IsochroneParametersSchema = z.object({
  transport: TransportType.default(ISOCHRONE_DEFAULTS.TRANSPORT).describe('Mode of transport for routing'),

  type: RoutingType.default(ISOCHRONE_DEFAULTS.TYPE).describe(
    "Isochrones calculation methodology: 'fastest' (time-based), 'shortest' (distance-based), 'economic' or 'scenic'"
  ),

  departure: WaypointLocationSchema.describe(
    'Origin departure location point: reference location or coordinate[longitude, latitude]'
  ),

  ranges: z
    .array(z.number().positive('Range values must be positive'))
    .min(1, 'At least one range value is required')
    .describe("List of ranges to calculate: 'meters' if `type` is 'shortest' or 'seconds' if 'type' is 'fastest'"),

  avoid: z
    .array(AvoidableFeature)
    .default(ROUTING_DEFAULTS.AVOID as [])
    .describe(
      "List of route elements to avoid. Examples include 'highway', 'toll', 'ferry', 'unpaved', 'turnaround', 'traffic', 'roadblocks'"
    ),

  locale: z
    .string()
    .default(ISOCHRONE_DEFAULTS.LOCALE)
    .describe("ISO 3166-1 language code for route instructions. Default 'en'"),
});

/**
 * Type definition for validated isochrone parameters.
 * Inferred from the IsochroneParametersSchema for type safety.
 */
export type IsochroneParameters = z.infer<typeof IsochroneParametersSchema>;

/**
 * Interface for isochrone area geometry representation.
 *
 * Defines the spatial representation of reachable areas, supporting both
 * encoded polyline format and raw coordinate arrays for boundary definition.
 */
export interface IsochronePoints {
  /** Geometry encoding format type: polyline or lineString */
  type: 'polyline' | 'lineString';
  /** Google polyline encoded isochrone boundary string */
  polyline: string;
  /** Raw coordinate [longitude, latitude, altitude] array, defining the isochrone boundary */
  coordinates: number[][];
}

/**
 * Isochrone response interface containing calculated reachable areas.
 *
 * Comprehensive isochrone data including area metrics, bounding box,
 * and geometric representation of areas reachable within specified limits.
 */
export interface IsochroneResponse {
  /** Maximum distance covered within the isochrone area in meters */
  distance: number;
  /** Maximum travel time within the isochrone area in seconds */
  time: number;
  /** Bounding box [min_longitude, min_latitude, max_longitude, max_latitude] */
  bbox: number[];
  /** The result area, contains boundary coordinates defining the isochrone polygon */
  points: IsochronePoints;
}

/**
 * Isochrone API response interface containing calculated reachable areas.
 *
 * Comprehensive isochrone data including area metrics, bounding box,
 * and geometric representation of areas reachable within specified limits.
 */
export interface IsochroneAPIResponse {
  routes: IsochroneResponse[];
}
