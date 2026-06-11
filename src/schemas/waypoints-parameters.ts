/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { StopPreference, WaypointType } from '../types/enums.js';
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
          .describe('Longitude in decimal degrees, WGS84. Range -180 to 180. East is positive.'),
        latitude: z
          .number()
          .min(GEO_LIMITS.LATITUDE.MIN)
          .max(GEO_LIMITS.LATITUDE.MAX)
          .describe('Latitude in decimal degrees, WGS84. Range -90 to 90. North is positive.'),
      })
      .optional()
      .describe(
        'Exact waypoint position [longitude, latitude] in WGS84. ' +
          'PREFER this over location when coordinates are known - no search step is required, results are deterministic. ' +
          'Provide either this OR location (or both); at least one is required.'
      ),

    location: SearchParametersSchema.optional().describe(
      'Search parameters to resolve the waypoint from a place name, address, or POI query. ' +
        'Use when the exact coordinates are not known. ' +
        'The first ranked search result becomes the waypoint. ' +
        'Provide either this OR coordinates (or both); at least one is required.'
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
 * The `waypoint` field accepts each of the three explicit stop shapes
 * enumerated in `StopWaypointSchema`. POI stops additionally support
 * optional positional constraints (distance / duration windows and an
 * `after_stop_id` ordering reference) - see fields below.
 */
export const RoutingStopParametersSchema = z.object({
  type: WaypointType.describe(
    'Discriminator for the stop shape. One of: ' +
      '"coordinates": fixed point given by longitude/latitude (no search). ' +
      '"address": resolved from a free-text place/address query via `waypoint.location`. ' +
      '"reference_poi": POI resolved near a reference location via `waypoint.location` (target="pois"). ' +
      '"along_route_poi": POI category search performed along the calculated route corridor. ' +
      'Choose "along_route_poi" when the user wants a flexible stop (e.g. "a gas station on the way"). ' +
      'Choose "coordinates" or "address" when the stop is a fixed place.'
  ),

  waypoint: WaypointLocationSchema.describe(
    'Stop location. Shape MUST match `type`: ' +
      'type="coordinates" → set `waypoint.coordinates` (longitude, latitude); `location` is unused. ' +
      'type="address" → set `waypoint.location` with the address text and a matching `reference_location` for geographic context. ' +
      'type="reference_poi" → set `waypoint.location` with target="pois" and at least one `poi_categories` entry, ' +
      'plus a `reference_location` near which to search. ' +
      'type="along_route_poi" → set `waypoint.location` with target="pois" and at least one `poi_categories` entry; ' +
      'the POI search runs along the route within `max_poi_deviation` meters and is steered by `location_poi_preference`.'
  ),

  max_poi_deviation: z
    .number()
    .positive()
    .default(ROUTING_DEFAULTS.MAX_DEVIATION_METERS)
    .describe(
      'Maximum perpendicular distance in METERS from the route polyline to consider POI candidates. ' +
        'Applies ONLY to type="along_route_poi"; ignored for "coordinates", "address", and "reference_poi" stops. ' +
        'Default 1000 m. Increase (e.g. 5000-20000) for sparse rural areas or accommodation searches; ' +
        'decrease (e.g. 200-500) to stay close to the route for quick stops like gas stations.'
    ),

  location_poi_preference: StopPreference.default(WAYPOINT_DEFAULTS.STOP_PREFERENCE).describe(
    'Placement hint that steers WHERE along the route to look for the POI. ' +
      'Applies ONLY to type="along_route_poi". Exactly one of: ' +
      '"based on reference location": search near `waypoint.location.reference_location`; use when the user specifies a city/area. ' +
      '"midpoint of the route": pick a POI roughly at the route midpoint; use for lunch/rest stops on long drives. ' +
      '"after some distance from departure": pick a POI past `location_poi_distance` meters; REQUIRES `location_poi_distance`. ' +
      '"no matter": no positional bias; use the first reasonable match (default).'
  ),

  location_poi_distance: z
    .number()
    .positive()
    .optional()
    .describe(
      'Numeric placement hint, interpreted based on `location_poi_preference`: ' +
        'when preference="after some distance from departure" → distance in METERS from departure. ' +
        'Ignored for all other preferences. REQUIRED when those two preferences are used.'
    ),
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
