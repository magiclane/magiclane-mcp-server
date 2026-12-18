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
    error: "Either 'coordinates' or 'location' must be provided",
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

// Output waypoint schemas

/** Geographic coordinates as [longitude, latitude]. */
export type Coordinates = [number, number];

/**
 * Zod schema for a [longitude, latitude] pair.
 *
 * Declared as a fixed-length array rather than a tuple, so the published JSON Schema keeps
 * `items` a single schema (clients validating against JSON Schema 2020-12 reject the tuple form).
 */
export const CoordinatesSchema = z
  .array(z.number())
  .length(2)
  .describe('[longitude, latitude] in decimal degrees, WGS84') as unknown as z.ZodType<Coordinates>;

/**
 * Address breakdown of a location, with the keys exactly as the API returns them
 * (several contain a space). Keys not declared here are dropped from the structured output.
 */
export const AddressSchema = z.object({
  'street name': z.string().optional().describe('Name of the street or road'),
  'street number': z.string().optional().describe('Street number or house number'),
  'postal code': z.string().optional().describe('Postal code or ZIP code'),
  settlement: z.string().optional().describe('Settlement or neighborhood name'),
  city: z.string().optional().describe('City or municipality name'),
  county: z.string().optional().describe('County or administrative district'),
  state: z.string().optional().describe('State or province name'),
  country: z.string().optional().describe('Country name'),
  'country code': z.string().optional().describe("ISO 3166-1 alpha-3 country code (e.g. 'ROU', 'FRA')"),
  'state code': z.string().optional().describe('State or province abbreviation code'),
});

/** Contact details of a business or POI. */
export const ContactSchema = z.object({
  Phone: z.array(z.string()).optional().describe('Contact phone numbers of the location'),
  URL: z.array(z.string()).optional().describe('Website URLs of the location'),
  Email: z.array(z.string()).optional().describe('Email addresses of the location'),
});

/**
 * A resolved location: one search / reverse-geocode result, or one waypoint of a route.
 */
export const WaypointResponseSchema = z.object({
  coordinates: CoordinatesSchema.describe('Location coordinates [longitude, latitude]'),
  entrance: CoordinatesSchema.optional().describe('Place entrance coordinates [longitude, latitude]'),
  name: z.string().describe('Location name'),
  native_name: z.string().optional().describe('Location name in the local language'),
  description: z.string().optional().describe('Location description'),
  category: z.string().optional().describe('POI category'),
  address: AddressSchema.optional().describe('Address components'),
  contact: ContactSchema.optional().describe('Contact information'),
  distance: z.number().optional().describe('Distance from the reference location in meters'),
});

/**
 * A list of resolved locations: the search API response body, and the structured output of
 * the location_search and reverse_geocode tools.
 */
export const WaypointResultsSchema = z.object({
  results: z.array(WaypointResponseSchema).describe('Matching locations, best match first'),
});

export type Address = z.infer<typeof AddressSchema>;
export type Contact = z.infer<typeof ContactSchema>;
export type WaypointResponse = z.infer<typeof WaypointResponseSchema>;
export type SearchAPIResponse = z.infer<typeof WaypointResultsSchema>;
