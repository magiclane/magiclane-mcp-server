/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { StopPreference } from '../types/enums.js';
import { SearchParametersSchema } from './search-parameters.js';
import { GEO_LIMITS, ROUTING_DEFAULTS, WAYPOINT_DEFAULTS } from '../config/constants.js';

import { z } from 'zod';

// Input waypoint schema

/**
 * Waypoint location schema for route planning.
 *
 * IMPORTANT: At least one of 'coordinates' or 'location' must be provided.
 * You can provide either one or both, but not neither.
 */
export const WaypointLocationSchema = z
  .object({
    coordinates: z
      .object({
        longitude: z
          .number()
          .min(GEO_LIMITS.LONGITUDE.MIN)
          .max(GEO_LIMITS.LONGITUDE.MAX)
          .describe('Longitude coordinate'),
        latitude: z.number().min(GEO_LIMITS.LATITUDE.MIN).max(GEO_LIMITS.LATITUDE.MAX).describe('Latitude coordinate'),
      })
      .optional()
      .describe(
        'Precise waypoint coordinates [longitude, latitude]. \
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
  waypoint: WaypointLocationSchema.describe(
    'Location specification for the routing stop, can be address, coordinates, or POI category'
  ),

  location_preference: StopPreference.default(WAYPOINT_DEFAULTS.STOP_PREFERENCE).describe(
    "The preferred stop location along the route can be specified as: 'close to destination', 'close to departure', \
              'midpoint of the route', 'static location' or 'no matter'. Use 'close to departure' if is urgent."
  ),

  is_mandatory: z
    .boolean()
    .default(WAYPOINT_DEFAULTS.IS_MANDATORY)
    .describe('Mandatory stop classification flag, specify if the stop is mandatory along the route or optional'),

  max_deviation: z
    .number()
    .positive()
    .default(ROUTING_DEFAULTS.MAX_DEVIATION_METERS)
    .describe('Maximum allowed deviation in meters from the route to include this stop. Default is 500 meters.'),
});

/**
 * Type definition for validated routing stop parameters.
 * Inferred from the RoutingStopParametersSchema for type safety.
 */
export type StopRoutingParameters = z.infer<typeof RoutingStopParametersSchema>;
export type WaypointLocationParameters = z.infer<typeof WaypointLocationSchema>;

// Output waypoint schema

/**
 * Interface for geographic coordinates
 *
 * Represents a point on Earth's surface using longitude and latitude.
 */
export type Coordinates = [number, number];

/**
 * Type definition for address information in search responses
 *
 * Provides detailed address breakdown including building details,
 * street information, and administrative divisions.
 */
export interface Address {
  /** Name of the street or road */
  street_name?: string;
  /** Street number or house number */
  street_number?: string;
  /** Postal code or ZIP code */
  postal_code?: string;
  /** Settlement or neighborhood name */
  settlement?: string;
  /** City or municipality name */
  city?: string;
  /** County or administrative district */
  county?: string;
  /** State or province name */
  state?: string;
  /** Country name */
  country?: string;
  /** ISO country code (e.g., 'US', 'CA', 'GB') */
  country_code?: string;
  /** State or province abbreviation code */
  state_code?: string;
}

/**
 * Interface for contact information in search results
 *
 * Contains optional contact details for businesses and POIs
 * including phone, website, and email information.
 */
export interface Contact {
  /** List of contact phone numbers of the location */
  Phone?: string[];
  /** List of website URLs of the location */
  URL?: string[];
  /** List of email addresses of the location */
  Email?: string[];
}

/**
 * Comprehensive interface for search response data
 *
 * Defines the structure of individual search results including
 * location details, contact information, and metadata.
 */
export interface WaypointResponse {
  /** Location coordinates [longitude, latitude] */
  coordinates: [number, number];
  /** Place entrance coordinates [longitude, latitude] */
  entrance?: [number, number];
  /** Location name */
  name: string;
  /** Native location name */
  native_name?: string;
  /** Location description */
  description?: string;
  /** Address components */
  address?: Address;
  /** Contact information */
  contact?: Contact;
  /** Distance from reference location in meters */
  distance?: number;
}

export interface SearchAPIResponse {
  results: WaypointResponse[];
}
