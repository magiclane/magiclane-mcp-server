/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { TransportType, RoutingType, AvoidableFeature, DetailsLevel, GeometryType } from '../types/enums.js';
import { RoutingStopParametersSchema, WaypointInputSchema } from './routing-stops-parameters.js';

import { z } from 'zod';
import { WaypointResponseSchema } from './search-parameters.js';

// Input routing schema

/**
 * Main routing parameters schema for route planning requests.
 *
 * Validates and structures all parameters needed for routing calculations,
 * including transport mode, optimization type, start/end locations,
 * intermediate waypoints, and various routing preferences.
 */
export const RoutingParametersSchema = z.object({
  transport: TransportType.default('car').describe(
    "Mode of transport for routing. Options are: 'car', 'lorry'/'truck', 'pedestrian', 'bike', \
              'public' for public transport"
  ),

  type: RoutingType.default('fastest').describe(
    "Route optimization strategy: 'fastest', 'shortest', 'eco', or 'scenic'"
  ),

  origin: WaypointInputSchema.describe('Starting point: coordinates [longitude, latitude] or search by address/name'),

  destination: WaypointInputSchema.describe('End point: coordinates [longitude, latitude] or search by address/name'),

  avoid: z.array(AvoidableFeature).default([]).describe(
    "List of route elements to avoid. Examples include 'highway', 'toll', 'ferry', 'unpaved', \
              'turnaround', 'traffic', 'roadblocks'"
  ),

  details: DetailsLevel.default('full').describe(
    "Level of detail in route response: 'full' - path and instructions, 'path' - path only, \
               'timedistance' - time and distance only"
  ),

  number_of_routes: z.number().default(1).describe(
    'Number of alternative routes to return. Minimum 1 and maximum 3 for car/truck/bike, \
              maximum 11 for public transport'
  ),

  terrain: z
    .boolean()
    .default(false)
    .describe('Include terrain profile in the response (elevations at 30m resolution)'),

  fitness: z.number().default(0.5).describe(
    'Fitness factor for bike and pedestrian routing, value between [0.0 - 1.0] \
              which affects route selection based on physical difficulty and terrain'
  ),

  intermediate_waypoints: z.array(RoutingStopParametersSchema).default([]).describe(
    'Ordered list of intermediate waypoints along the route, excluding the start and end points. \
              The order is important and follows the specified preferences'
  ),

  accurate_approach: z
    .boolean()
    .default(false)
    .describe('If true, approach intermediate and final destinations according to driving side region, default false'),

  emergency: z
    .boolean()
    .default(false)
    .describe('Emergency vehicle routing mode, certain traffic restrictions for emergency, default false'),

  locale: z.string().default('en').describe("ISO 3166-1 language code for route instructions. Default 'en'"),

  departure_time: z
    .number()
    .default(0)
    .describe('Departure time as Unix epoch timestamp in seconds. If 0, current time is used'),
});

/**
 * Type definition for validated routing parameters.
 * Inferred from the RoutingParametersSchema for type safety.
 */
export type RoutingParameters = z.infer<typeof RoutingParametersSchema>;

// Output routing response schema

/**
 * Schema for individual turn-by-turn navigation instructions.
 *
 * Provides detailed guidance for each turn or maneuver along the route,
 * including distance, timing, heading, and descriptive text.
 */
const InstructionSchema = z.object({
  id: z.number().describe('Unique turn identifier corresponding to turn event enumeration'),

  distance: z.number().describe('Cumulative distance from route start to this instruction point, measured in meters'),

  time: z.number().describe('Cumulative travel time from route start to this instruction point, measured in seconds'),

  point: z.number().describe('Index reference to the corresponding point in the route geometry'),

  heading: z.number().describe('Compass heading for the turn or maneuver, expressed in degrees from north'),

  turn: z.string().describe('Primary turn instruction text in a human-readable format'),

  follow: z.string().describe('Follow-up instruction for continued navigation'),

  street: z
    .array(z.string())
    .describe(
      'Array of street names relevant to this instruction, including current street and destination street names'
    ),
});

const PointsSchema = z.object({
  type: GeometryType.describe('Defines the encoding representation of the route geometry type: polyline or lineString'),

  polyline: z.string().default('').describe('Google polyline encoded route geometry string'),

  coordinates: z
    .array(z.array(z.number()))
    .optional()
    .describe('Raw coordinate array with elevation data [longitude, latitude, altitude]'),
});

// Output waypoint schema

/**
 * Main routing response schema containing complete route information.
 *
 * Comprehensive route data including distance, time, geometry, and
 * optional turn-by-turn navigation instructions.
 */
export const RoutingAPIResponseSchema = z.object({
  distance: z.number().describe('Total route distance in meters'),

  time: z.number().describe('Total route travel time in seconds'),

  points: PointsSchema.describe(
    'Route geometry and coordinate information, containing the spatial path data and optional navigation points'
  ),

  instructions: z
    .array(InstructionSchema)
    .optional()
    .describe('Turn-by-turn navigation instructions, providing detailed route guidance'),
});

/**
 * Schema for simplified turn-by-turn navigation instructions in responses.
 *
 * Provides essential guidance for each turn or maneuver along the route,
 * containing only the turn instruction and follow-up guidance text.
 */
const SimplifiedInstructionSchema = z.object({
  turn: z.string().describe('Primary turn instruction text in a human-readable format'),

  follow: z.string().describe('Follow-up instruction for continued navigation'),
});

/**
 * Main routing response schema containing complete route information.
 *
 * Comprehensive route data including distance, time, geometry, and
 * optional turn-by-turn navigation instructions.
 */
export const RoutingResponseSchema = z.object({
  distance: z.number().describe('Total route distance in meters'),

  time: z.number().describe('Total route travel time in seconds'),

  instructions: z
    .array(SimplifiedInstructionSchema)
    .optional()
    .describe('Turn-by-turn navigation instructions, providing detailed route guidance'),

  waypoints: z
    .array(WaypointResponseSchema)
    .describe('Array of waypoints along the route including start, intermediate, and end points'),
});

/**
 * Type definition for validated the Rest API routing response data.
 * Inferred from the RoutingAPIResponseSchema for type safety.
 */
export type RoutingAPIResponse = z.infer<typeof RoutingAPIResponseSchema>;

/**
 * Type definition for validated the routing response data.
 * Inferred from the RoutingResponseSchema for type safety.
 */
export type RoutingResponse = z.infer<typeof RoutingResponseSchema>;
