/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { StopPreference } from '../types/enums.js';
import { SearchParametersSchema } from './search-parameters.js';

import { z } from 'zod';

/**
 * Waypoint location schema for route planning.
 *
 * IMPORTANT: At least one of 'coordinates' or 'location' must be provided.
 * You can provide either one or both, but not neither.
 */
export const WaypointInputSchema = z
  .object({
    coordinates: z
      .object({
        longitude: z.number().min(-180).max(180).describe('Longitude coordinate'),
        latitude: z.number().min(-90).max(90).describe('Latitude coordinate'),
      })
      .optional()
      .describe(
        'PREFERRED: Precise waypoint coordinates [longitude, latitude]. \
               Longitude must be between -180 and 180, latitude must be between -90 and 90. \
               Either this OR location must be provided.'
      ),

    location: SearchParametersSchema.optional().describe(
      'Location search parameters for finding the waypoint by name or address. \
               Either this OR coordinates must be provided.'
    ),
  })
  .refine((data) => data.coordinates !== undefined || data.location !== undefined, {
    message: "Either 'coordinates' or 'location' must be provided",
    path: ['coordinates', 'location'],
  });

/**
 * Schema for intermediate stop parameters in routing calculations.
 *
 * Defines parameters for waypoints along a route, including location specification,
 * placement preferences, mandatory classification, and deviation constraints.
 * Enables flexible route optimization with customizable stop requirements.
 */
export const RoutingStopParametersSchema = z.object({
  location: SearchParametersSchema.describe(
    'Location specification for the routing stop, can be address, coordinates, or POI category'
  ),

  location_preference: StopPreference.default('no matter').describe(
    "The preferred stop location along the route can be specified as: 'close to destination', 'close to departure', \
              'midpoint of the route', 'static location' or 'no matter'. Use 'close to departure' if is urgent."
  ),

  is_mandatory: z
    .boolean()
    .default(true)
    .describe('Mandatory stop classification flag, specify if the stop is mandatory along the route or optional'),

  max_deviation: z
    .number()
    .default(500)
    .describe('Maximum allowed deviation in meters from the route to include this stop. Default is 500 meters.'),
});

/**
 * Type definition for validated routing stop parameters.
 * Inferred from the RoutingStopParametersSchema for type safety.
 */
export type StopRoutingParameters = z.infer<typeof RoutingStopParametersSchema>;
