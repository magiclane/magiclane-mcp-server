/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { TransportType, RoutingType, AvoidableFeature } from '../types/enums.js';
import { SearchParametersSchema } from './search-parameters.js';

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
  transport: TransportType.default('car').describe('Mode of transport for routing'),

  type: RoutingType.default('fastest').describe(
    "Isochrones calculation methodology: 'fastest' (time-based) or 'shortest' (distance-based)"
  ),

  departure: SearchParametersSchema.describe(
    'Origin departure location point: reference location or coordinate[longitude, latitude]'
  ),

  ranges: z
    .array(z.number().positive('Range values must be positive'))
    .min(1, 'At least one range value is required')
    .describe("List of ranges to calculate: 'meters' if `type` is 'shortest' or 'seconds' if 'type' is 'fastest'"),

  avoid: z
    .array(AvoidableFeature)
    .default([])
    .describe(
      "List of route elements to avoid. Examples include 'highway', 'toll', 'ferry', 'unpaved', 'turnaround', 'traffic', 'roadblocks'"
    ),

  fitness: z.number().default(0.5).describe('Fitness factor for bike and pedestrian routing [0.0 - 1.0]'),

  emergency: z
    .boolean()
    .default(false)
    .describe('Emergency vehicle routing mode disables some restrictions, default false'),

  locale: z.string().default('en').describe("ISO 3166-1 language code for route instructions. Default 'en'"),

  should_render_polygons: z
    .boolean()
    .default(false)
    .describe('Flag to indicate if isochrone polygons should be rendered in the response. Default is false'),
});

/**
 * Type definition for validated isochrone parameters.
 * Inferred from the IsochroneParametersSchema for type safety.
 */
export type IsochroneParameters = z.infer<typeof IsochroneParametersSchema>;

/**
 * Schema for isochrone area geometry representation.
 *
 * Defines the spatial representation of reachable areas, supporting both
 * encoded polyline format and raw coordinate arrays for boundary definition.
 */
const IsochronePointsSchema = z.object({
  type: z.enum(['polyline', 'lineString']).describe('Geometry encoding format type: polyline or lineString'),

  polyline: z.string().describe('Google polyline encoded isochrone boundary string'),

  coordinates: z
    .array(z.array(z.number()))
    .describe('Raw coordinate [longitude, latitude, altitude] array, defining the isochrone boundary'),
});

/**
 * Main isochrone response schema containing calculated reachable areas.
 *
 * Comprehensive isochrone data including area metrics, bounding box,
 * and geometric representation of areas reachable within specified limits.
 */
export const IsochroneResponseSchema = z.object({
  distance: z.number().describe('Maximum distance covered within the isochrone area in meters'),

  time: z.number().describe('Maximum travel time within the isochrone area in seconds'),

  bbox: z
    .array(z.number())
    .min(4)
    .max(4)
    .describe('Bounding box [min_longitude, min_latitude, max_longitude, max_latitude]'),

  points: IsochronePointsSchema.describe(
    'The result area, contains boundary coordinates defining the isochrone polygon'
  ),
});

/**
 * Type definition for validated isochrone response data.
 * Inferred from the IsochroneResponseSchema for type safety.
 */
export type IsochroneResponse = z.infer<typeof IsochroneResponseSchema>;
