/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { GeometryFormat } from '../types/enums.js';
import {
  TransportType,
  RoutingType,
  AvoidableFeature,
  DetailsLevel,
  RouteOutputFormat,
  RouteSectionType,
} from '../types/enums.js';
import type { Coordinates, WaypointResponse } from './waypoints-parameters.js';
import {
  CoordinatesSchema,
  RoutingStopParametersSchema,
  WaypointLocationSchema,
  WaypointResponseSchema,
} from './waypoints-parameters.js';
import { VehicleSpecSchema } from './vehicle-parameters.js';
import { stripDescriptions } from '../utils/strip-descriptions.js';
import { INPUT_LIMITS, ROUTING_DEFAULTS, ROUTING_LIMITS } from '../config/constants.js';
import { PublicTransportInfoSchema, RouteSectionsSchema, RouteSegmentSchema } from './route-details-parameters.js';
import type { PublicTransportInfo, RouteSections, RouteSegment } from './route-details-parameters.js';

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
    'Transport mode used to compute the route. Exactly one of: ' +
      '"car" (passenger car, default; supports type="fastest"|"shortest"|"scenic"), ' +
      '"lorry" or "truck" (heavy goods vehicle — set the `vehicle` field with dimensions/weight; ' +
      'supports type="fastest"|"shortest"|"scenic"), ' +
      '"pedestrian" (walking; supports type="fastest"|"shortest"), ' +
      '"bike" (bicycle — use `fitness_factor` and `vehicle.profile`; supports type="fastest"|"shortest"; ' +
      'type="economic" REQUIRES an eBike `vehicle.profile` (pedelec/spedelec variant); type="scenic" is NOT supported), ' +
      '"public" (public transport: bus/train/tram; supports type="fastest"|"shortest").'
  ),

  type: RoutingType.default(ROUTING_DEFAULTS.TYPE).describe(
    'Route optimization objective. Exactly one of: ' +
      '"fastest" (minimize travel time, default; valid for all transport modes). ' +
      '"shortest" (minimize distance; valid for all transport modes). ' +
      '"economic" (minimize energy use; VALID ONLY for e-bikes — requires transport="bike" AND ' +
      '`vehicle.profile` set to one of the eBike sub-profiles: ' +
      '"road_pedelec", "cross_pedelec", "city_pedelec", "mountain_pedelec" ' +
      '(or the "_spedelec" 45 km/h variants). Do NOT use for cars, trucks, regular bikes, or pedestrians). ' +
      '"scenic" (prefer scenic roads at the cost of travel time; valid ONLY for motorized transports: ' +
      'car and truck/lorry. For bike, pedestrian, and public it is silently coerced to "fastest" — ' +
      'use "fastest" there and tune `fitness_factor`/`vehicle.profile` for bikes instead).'
  ),

  origin: WaypointLocationSchema.describe(
    'Route start point. Provide `coordinates` (longitude, latitude) when known - preferred for accuracy. ' +
      'Otherwise provide `location` to resolve the start from a place name or address.'
  ),

  destination: WaypointLocationSchema.describe(
    'Route end point. Provide `coordinates` (longitude, latitude) when known - preferred for accuracy. ' +
      'Otherwise provide `location` to resolve the end from a place name or address.'
  ),

  avoid: z
    .array(AvoidableFeature)
    .max(INPUT_LIMITS.MAX_LIST_VALUES)
    .default(ROUTING_DEFAULTS.AVOID as [])
    .describe(
      'Road features to exclude from the route. Array of zero or more of: ' +
        '"highway" (motorways), "toll" (toll roads), "ferry", "unpaved" (dirt/gravel), ' +
        '"turnaround" (U-turns), "traffic" (heavy-traffic segments), "roadblocks" (closures, best effort), ' +
        '"immutable_roadblocks" (permanent closures; an error instead of a fallback when no route avoids them). ' +
        'Empty array (default) means avoid nothing. Adding entries may significantly increase travel time or fail to find a route.'
    ),

  details: DetailsLevel.default(ROUTING_DEFAULTS.DETAILS_LEVEL).describe(
    'Response verbosity. Exactly one of: ' +
      '"full": turn-by-turn instructions and the stops of public transport legs (default; use when guiding ' +
      'the user). "path" or "timedistance": totals, energy, charging stops, fares and legs without the ' +
      'instructions (much smaller; use for ETAs, comparisons and short summaries).'
  ),

  // Optional rather than defaulted: left out means "instructions", the result as it always was.
  route_format: RouteOutputFormat.optional().describe(
    'How the result describes the path of the route. Exactly one of: ' +
      '"instructions" (default): turn-by-turn instructions, as set by `details`; no geometry. ' +
      '"points": the route line as `points`, a list of [longitude, latitude] pairs (large for a long route). ' +
      '"polyline": the route line as `polyline`, one encoded polyline string (precision 5, latitude first; ' +
      'about a quarter of the size of "points"). ' +
      '"points" and "polyline" replace the instructions and are given for the alternatives too. Use them only ' +
      'when the user needs the geometry itself (to export it, or to draw or process it elsewhere).'
  ),

  number_of_routes: z
    .number()
    .int()
    .min(1)
    .max(ROUTING_LIMITS.MAX_PUBLIC_ALTERNATIVES + 1)
    .default(ROUTING_DEFAULTS.NUMBER_OF_ROUTES)
    .describe(
      'Number of routes to compute, the recommended primary route included; the others are returned as ' +
        '`alternatives` (totals, fare and legs, no turn-by-turn instructions). Range: 1-3 for car/truck/bike/pedestrian; 1-10 for transport="public". Default 1. ' +
        'Alternatives exist only for a route with exactly 2 waypoints (no intermediate stops). ' +
        'Use >1 only when the user explicitly wants alternatives.'
    ),

  fitness_factor: z
    .number()
    .min(0)
    .max(1)
    .default(ROUTING_DEFAULTS.FITNESS_FACTOR)
    .describe(
      'Effort tolerance for bike and pedestrian routing, in [0.0, 1.0]. ' +
        '0.0 = avoid steep climbs and long routes (low fitness); ' +
        '1.0 = accept steep/hard terrain (high fitness). Default 0.5. ' +
        'Ignored for car/truck/public.'
    ),

  intermediate_waypoints: z
    .array(RoutingStopParametersSchema)
    .max(INPUT_LIMITS.MAX_INTERMEDIATE_WAYPOINTS)
    .default([])
    .describe(
      'Ordered list of stops between origin and destination, excluding origin and destination themselves. ' +
        'Order in the array defines visit order for fixed stops. ' +
        'Each entry has a `type` discriminator - see RoutingStopParametersSchema for the per-type rules ' +
        '("coordinates", "address", "reference_poi", or "along_route_poi"). ' +
        'Default empty array (no intermediate stops).'
    ),

  emergency: z
    .boolean()
    .default(ROUTING_DEFAULTS.EMERGENCY)
    .describe(
      'Enable emergency-vehicle routing. When true, the engine relaxes certain traffic restrictions ' +
        '(e.g. one-way streets, restricted zones) that apply to emergency services. Default false. ' +
        'Set to true ONLY for ambulance/fire/police use cases.'
    ),

  locale: z
    .string()
    .default(ROUTING_DEFAULTS.LOCALE)
    .describe(
      'ISO 639-2 / ISO 639-3 language code for turn-by-turn instruction text (e.g. "en", "de", "fr", "es"). ' +
        'Default "en". Does not affect routing, only instruction language.'
    ),

  sections: z
    .array(RouteSectionType)
    .max(RouteSectionType.options.length)
    .optional()
    .describe(
      'Route sections to return: "surface" (road surface), "road_class", "speed_limit", "country" ' +
        '(border crossings), "restrictions" (stretches the vehicle is not allowed on, or where an EV battery ' +
        'goes below its limits). Omit when not needed.'
    ),

  vehicle: VehicleSpecSchema.optional().describe(
    'Vehicle profile used for restrictions and energy modelling. ' +
      'REQUIRED for transport="truck"/"lorry" (dimensions/weight to avoid restricted roads). ' +
      'REQUIRED for electric vehicles (set `vehicle.fuel="electric"` and `vehicle.ev` for charging-aware routing). ' +
      'OPTIONAL for car/bike/pedestrian - defaults apply if omitted.'
  ),
});

/**
 * Type definition for validated routing parameters.
 * Inferred from the RoutingParametersSchema for type safety.
 */
export type RoutingParameters = z.infer<typeof RoutingParametersSchema>;
export type WaypointLocationParameters = z.infer<typeof WaypointLocationSchema>;

// Output routing response schemas

/**
 * One turn-by-turn navigation instruction.
 *
 * The routing API returns the positional fields (distance, time, point, heading, street);
 * the route summary returned by the tools keeps only the maneuver and its texts.
 */
export const InstructionSchema = z.object({
  id: z.number().optional().describe('Maneuver type identifier'),
  roundabout_exit: z.number().optional().describe('Exit number to take, for roundabout maneuvers'),
  turn: z.string().describe('Turn instruction text in a human-readable format'),
  follow: z.string().optional().describe('Follow-up instruction for the stretch after the turn'),
  distance: z.number().optional().describe('Cumulative distance from route start to this instruction, in meters'),
  time: z.number().optional().describe('Cumulative travel time from route start to this instruction, in seconds'),
  point: z.number().optional().describe('Index of the corresponding point in the route geometry'),
  heading: z.number().optional().describe('Compass heading of the maneuver, in degrees from north'),
  street: z.array(z.string()).optional().describe('Street names relevant to this instruction'),
  beginSoC: z.number().optional().describe('Battery state of charge at this instruction, 0-1 (EV and e-bike routes)'),
  endSoC: z.number().optional().describe('Battery state of charge at the next instruction, 0-1 (EV and e-bike routes)'),
  chargeTime: z
    .number()
    .optional()
    .describe('Charging time in seconds, on the instruction entering a charging station'),
});

export type Instruction = z.infer<typeof InstructionSchema>;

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
  /** Energy used driving in Wh (EV routes) */
  consumedEnergy?: number;
  /** Average consumption in Wh/km (EV routes) */
  averageConsumption?: number;
  /** Route parts between waypoints, public transport legs and charging stops */
  segments?: RouteSegment[];
  /** Public transport fare and legs (public transport routes) */
  pt?: PublicTransportInfo;
  /** Requested route sections */
  sections?: RouteSections;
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
  /** The alternative routes the API returned after the main one */
  alternatives?: RouteResponse[];
}

/**
 * One route as the tools return it: totals in km and hours, the instructions and the
 * route data the API adds (EV energy and charging stops, public transport, sections).
 */
export const RouteSummarySchema = z.object({
  distance: z.number().describe('Total route distance in kilometers'),
  time: z.number().describe('Total route travel time in hours'),
  instructions: z.array(InstructionSchema).optional().describe('Turn-by-turn navigation instructions'),
  points: z
    .array(CoordinatesSchema)
    .optional()
    .describe('Only with route_format="points": the route line as [longitude, latitude] pairs, in travel order'),
  polyline: z
    .string()
    .optional()
    .describe(
      'Only with route_format="polyline": the route line as an encoded polyline (Google algorithm, ' +
        'precision 5, latitude before longitude)'
    ),
  consumedEnergy: z
    .number()
    .optional()
    .describe('Energy used driving in Wh (EV routes): battery lost plus energy charged; negative downhill'),
  averageConsumption: z.number().optional().describe('Average consumption in Wh/km (EV routes)'),
  // The nested route data is published without its field descriptions (see stripDescriptions):
  // it repeats in three tools' output schemas and would otherwise grow tools/list by about 75 KB.
  segments: z
    .array(stripDescriptions(RouteSegmentSchema))
    .optional()
    .describe('Route parts between waypoints, public transport legs and charging stops (meters, seconds)'),
  pt: stripDescriptions(PublicTransportInfoSchema).optional().describe('Public transport fare, frequency and legs'),
  sections: stripDescriptions(RouteSectionsSchema).optional().describe('Requested route sections'),
});

export type RouteSummary = z.infer<typeof RouteSummarySchema>;

/**
 * Route summary returned by the route_planner and round_trip tools, and as the details
 * behind a rendered route map: the main route, its waypoints and any alternatives.
 */
export const RoutingResponseSchema = RouteSummarySchema.extend({
  notes: z
    .array(z.string())
    .optional()
    .describe(
      'Things to tell the user about this result: a `type` that was replaced, charging planned at AC power, ' +
        'a loop that misses the requested length. Absent when there is nothing to report'
    ),
  alternatives: z
    .array(stripDescriptions(RouteSummarySchema))
    .optional()
    .describe(
      'Alternative routes after the main one, when `number_of_routes` asked for them: totals, energy, fare ' +
        'and legs, without turn-by-turn instructions; with `route_format` "points" or "polyline" also their line'
    ),
  waypoints: z
    .array(z.union([WaypointResponseSchema, CoordinatesSchema]))
    .describe(
      'Start, intermediate and end points of the route, each a resolved location or a [longitude, latitude] pair'
    ),
});

export type RoutingResponse = z.infer<typeof RoutingResponseSchema>;
