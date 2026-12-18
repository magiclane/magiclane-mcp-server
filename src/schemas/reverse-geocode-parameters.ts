/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { WaypointLocationSchema } from './waypoints-parameters.js';
import { GEO_LIMITS, INPUT_LIMITS, SEARCH_DEFAULTS, POLYGON_DEFAULTS } from '../config/constants.js';
import { z } from 'zod';

/**
 * Bounding box area schema for reverse geocoding
 */
export const BoundingBoxAreaSchema = z.object({
  east: z
    .number()
    .min(GEO_LIMITS.LONGITUDE.MIN)
    .max(GEO_LIMITS.LONGITUDE.MAX)
    .describe('Eastern (max) longitude of the box, in decimal degrees. Range -180 to 180. Must be > `west`.'),

  west: z
    .number()
    .min(GEO_LIMITS.LONGITUDE.MIN)
    .max(GEO_LIMITS.LONGITUDE.MAX)
    .describe('Western (min) longitude of the box, in decimal degrees. Range -180 to 180. Must be < `east`.'),

  south: z
    .number()
    .min(GEO_LIMITS.LATITUDE.MIN)
    .max(GEO_LIMITS.LATITUDE.MAX)
    .describe('Southern (min) latitude of the box, in decimal degrees. Range -90 to 90. Must be < `north`.'),

  north: z
    .number()
    .min(GEO_LIMITS.LATITUDE.MIN)
    .max(GEO_LIMITS.LATITUDE.MAX)
    .describe('Northern (max) latitude of the box, in decimal degrees. Range -90 to 90. Must be > `south`.'),
});

/**
 * Circle area schema for reverse geocoding
 */
export const CircleAreaSchema = z.object({
  center: WaypointLocationSchema.describe(
    'Center of the circular area. Provide `coordinates` (preferred) or `location` to resolve from text.'
  ),

  radius: z.number().positive().describe('Circle radius in METERS (not km). Must be positive.'),
});

/**
 * Polygon area schema for reverse geocoding
 */
export const PolygonSchema = z
  .object({
    polyline: z
      .string()
      .optional()
      .describe(
        'Polygon boundary encoded as a Google polyline string. ' +
          'Provide either this OR `coordinates`; at least one is required. Prefer `coordinates` unless the polyline is already available.'
      ),

    coordinates: z
      .array(z.array(z.number()))
      .min(POLYGON_DEFAULTS.MIN_POINTS, 'A polygon must have at least 3 points')
      .max(INPUT_LIMITS.MAX_SHAPE_POINTS)
      .optional()
      .describe(
        'Polygon vertices as an ordered array of [longitude, latitude] pairs. Minimum 3 points. ' +
          'The polygon is auto-closed (do not repeat the first point). ' +
          'Provide either this OR `polyline`; at least one is required.'
      ),
  })
  .refine((data) => data.polyline !== undefined || data.coordinates !== undefined, {
    error: "Either 'coordinates' or 'polyline' must be provided",
    path: ['coordinates', 'polyline'],
  });

/**
 * Inside area schema for reverse geocoding
 */
export const InAreaSchema = z
  .object({
    polygon: PolygonSchema.optional().describe(
      'Custom polygon area defined by `polyline` or `coordinates`. Use for arbitrary non-rectangular shapes.'
    ),

    circle: CircleAreaSchema.optional().describe(
      'Circular area defined by `center` and `radius` (METERS). Use to search within a distance from a point.'
    ),

    bbox: BoundingBoxAreaSchema.optional().describe(
      'Axis-aligned rectangular area defined by north/south/east/west bounds. ' +
        'Use for simple rectangular regions (e.g. map viewport).'
    ),
  })
  .refine((data) => data.polygon !== undefined || data.circle !== undefined || data.bbox !== undefined, {
    error: 'At least one area type (polygon, circle, bbox) must be provided',
    path: ['polygon', 'circle', 'bbox'],
  });

/**
 * Polyline path schema for reverse geocoding along a route
 */
export const AlongPathSchema = z.object({
  polyline: z
    .string()
    .optional()
    .describe(
      'Path encoded as a Google polyline string. ' +
        'Provide either this OR `coordinates`; at least one is required. Use this when the polyline is already available (e.g. from a routing call).'
    ),

  coordinates: z
    .array(z.array(z.number()))
    .max(INPUT_LIMITS.MAX_SHAPE_POINTS)
    .optional()
    .describe(
      'Path as an ordered array of [longitude, latitude] points. ' +
        'Provide either this OR `polyline`; at least one is required.'
    ),

  radius: z
    .number()
    .positive()
    .describe(
      'Search corridor width in METERS, perpendicular to the path. Must be positive. Typical values: 100-5000.'
    ),
});

/**
 * Input parameters schema for reverse geocoding operations
 *
 * Reverse geocoding returns detailed address information based on:
 * - coordinates: A specific coordinate location (most common)
 * - insideArea: Inside a defined area (polygon, circle, or bbox)
 * - along: Along a path (polyline or line) with radius
 *
 * NOTE: At least one of coordinates, insideArea, or along must be provided
 */
export const ReverseGeocodeParametersSchema = z.object({
  coordinates: z
    .object({
      longitude: z
        .number()
        .min(GEO_LIMITS.LONGITUDE.MIN)
        .max(GEO_LIMITS.LONGITUDE.MAX)
        .describe('Longitude in decimal degrees, WGS84. Range -180 to 180.'),
      latitude: z
        .number()
        .min(GEO_LIMITS.LATITUDE.MIN)
        .max(GEO_LIMITS.LATITUDE.MAX)
        .describe('Latitude in decimal degrees, WGS84. Range -90 to 90.'),
    })
    .optional()
    .describe(
      'Single point to reverse-geocode into an address. ' +
        'MOST COMMON mode. Provide EXACTLY one of `coordinates`, `insideArea`, or `along`.'
    ),

  insideArea: InAreaSchema.optional().describe(
    'Return addresses found INSIDE the given shape (bbox, circle, or polygon). ' +
      'Use for area-coverage queries (e.g. "list all addresses in this neighborhood"). ' +
      'Provide EXACTLY one of `coordinates`, `insideArea`, or `along`.'
  ),

  along: AlongPathSchema.optional().describe(
    'Return addresses found ALONG a path within a given radius. ' +
      'Use for corridor queries (e.g. "addresses along this route"). ' +
      'Provide EXACTLY one of `coordinates`, `insideArea`, or `along`.'
  ),

  limit: z
    .number()
    .int()
    .positive()
    .default(SEARCH_DEFAULTS.LIMIT)
    .describe('Maximum number of address results to return, ranked by relevance. Positive integer. Default 5.'),

  locale: z
    .string()
    .default(SEARCH_DEFAULTS.LOCALE)
    .describe('ISO 639-2 / ISO 639-3 language code for returned address fields (e.g. "en", "de", "fr"). Default "en".'),
});

/**
 * TypeScript type for reverse geocode parameters
 */
export type ReverseGeocodeParameters = z.infer<typeof ReverseGeocodeParametersSchema>;
export type BoundingBoxArea = z.infer<typeof BoundingBoxAreaSchema>;
