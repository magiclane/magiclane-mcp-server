/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { GeometryFormat } from '../types/enums.js';
import { TransportType, RoutingType, AvoidableFeature, DetailsLevel } from '../types/enums.js';
import type { Coordinates, WaypointResponse } from './waypoints-parameters.js';
import { RoutingStopParametersSchema, WaypointLocationSchema } from './waypoints-parameters.js';
import { VehicleSpecSchema } from './vehicle-parameters.js';
import { ROUTING_DEFAULTS } from '../config/constants.js';

import { z } from 'zod';

// Input routing schema

/**
 * Main routing parameters schema for route planning requests.
 *
 * Validates and structures all parameters needed for routing calculations,
 * including transport mode, optimization type, start/end locations,
 * intermediate waypoints, and various routing preferences.
 */
export const RoutingParametersSchema = z.object({
  transport: TransportType.default(ROUTING_DEFAULTS.TRANSPORT).describe(
    "Mode of transport for routing. Options are: 'car', 'lorry'/'truck', 'pedestrian', 'bike', \
              'public' for public transport"
  ),

  type: RoutingType.default(ROUTING_DEFAULTS.TYPE).describe(
    "Route optimization strategy: 'fastest', 'shortest', 'economic', or 'scenic'"
  ),

  origin: WaypointLocationSchema.describe(
    'Starting point: coordinates [longitude, latitude] or search by address/name'
  ),

  destination: WaypointLocationSchema.describe(
    'End point: coordinates [longitude, latitude] or search by address/name'
  ),

  avoid: z
    .array(AvoidableFeature)
    .default(ROUTING_DEFAULTS.AVOID as [])
    .describe(
      "List of route elements to avoid. Examples include 'highway', 'toll', 'ferry', 'unpaved', \
              'turnaround', 'traffic', 'roadblocks'"
    ),

  details: DetailsLevel.default(ROUTING_DEFAULTS.DETAILS_LEVEL).describe(
    "Level of detail in route response: 'full' - path and instructions, 'path' - path only, \
               'timedistance' - time and distance only"
  ),

  number_of_routes: z.number().default(ROUTING_DEFAULTS.NUMBER_OF_ROUTES).describe(
    'Number of routes to return. Minimum 1 and maximum 3 for car/truck/bike, maximum 11 \
              for public transport, including the recommended option and alternative routes'
  ),

  fitness_factor: z.number().default(ROUTING_DEFAULTS.FITNESS_FACTOR).describe(
    'Fitness factor for bike and pedestrian routing, value between [0.0 - 1.0] \
              which affects route selection based on physical difficulty and terrain'
  ),

  intermediate_waypoints: z.array(RoutingStopParametersSchema).default([]).describe(
    'Ordered list of intermediate waypoints along the route, excluding the start and end points. \
              The order is important and follows the specified preferences'
  ),

  emergency: z
    .boolean()
    .default(ROUTING_DEFAULTS.EMERGENCY)
    .describe('Emergency vehicle routing mode, certain traffic restrictions for emergency, default false'),

  locale: z
    .string()
    .default(ROUTING_DEFAULTS.LOCALE)
    .describe("ISO 3166-1 language code for route instructions. Default 'en'"),

  vehicle: VehicleSpecSchema.optional().describe(
    'Vehicle characteristics including dimensions, weight, fuel type, and EV-specific parameters for accurate routing'
  ),
});

/**
 * Type definition for validated routing parameters.
 * Inferred from the RoutingParametersSchema for type safety.
 */
export type RoutingParameters = z.infer<typeof RoutingParametersSchema>;
export type WaypointLocationParameters = z.infer<typeof WaypointLocationSchema>;

// Output routing response schema

/**
 * Interface for individual turn-by-turn navigation instructions.
 *
 * Provides detailed guidance for each turn or maneuver along the route,
 * including distance, timing, heading, and descriptive text.
 */
export interface Instruction {
  /** Cumulative distance from route start to this instruction point, measured in meters */
  distance?: number;
  /** Cumulative travel time from route start to this instruction point, measured in seconds */
  time?: number;
  /** Index reference to the corresponding point in the route geometry */
  point?: number;
  /** Compass heading for the turn or maneuver, expressed in degrees from north */
  heading?: number;
  /** Primary turn instruction text in a human-readable format */
  turn: string;
  /** Follow-up instruction for continued navigation */
  follow: string;
  /** Array of street names relevant to this instruction, including current street and destination street names */
  street?: string[];
}

/**
 * Interface for route geometry and coordinate information
 */
export interface Points {
  /** Defines the encoding representation of the route geometry type: polyline or lineString */
  type: z.infer<typeof GeometryFormat>;
  /** Google polyline encoded route geometry string */
  polyline: string;
  /** Raw coordinate array with elevation data [longitude, latitude, altitude] */
  coordinates?: Coordinates[];
}

/**
 * Main routing API response interface containing complete route information.
 *
 * Comprehensive route data including distance, time, geometry, and
 * optional turn-by-turn navigation instructions.
 */
export interface RouteResponse {
  /** Total route distance in meters */
  distance: number;
  /** Total route travel time in seconds */
  time: number;
  /** Bounding box [min_longitude, min_latitude, max_longitude, max_latitude] */
  bbox: number[];
  /** Route geometry and coordinate information, containing the spatial path data and optional navigation points */
  points: Points;
  /** Turn-by-turn navigation instructions, providing detailed route guidance */
  instructions?: Instruction[];
}

/**
 * Main routing API response interface containing complete route information.
 *
 * Comprehensive route data including distance, time, geometry, and
 * optional turn-by-turn navigation instructions.
 */
export interface RoutingAPIResponse {
  routes: RouteResponse[];
}

/**
 * Internal result type for routing API responses
 */
export interface RoutingResult {
  route: RouteResponse;
  waypoints: WaypointResponse[];
}

/**
 * Main routing response interface containing complete route information.
 *
 * Comprehensive route data including distance, time, geometry, and
 * optional turn-by-turn navigation instructions.
 */
export interface RoutingResponse {
  /** Total route distance in meters */
  distance: number;
  /** Total route travel time in seconds */
  time: number;
  /** Turn-by-turn navigation instructions, providing detailed route guidance */
  instructions?: Instruction[];
  /** Array of waypoints (either detailed waypoint objects or coordinate(longitude, latitude) arrays) along the route including start, intermediate, and end points */
  waypoints: (WaypointResponse | Coordinates)[];
}
