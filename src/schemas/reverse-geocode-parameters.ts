/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { WaypointLocationSchema } from './waypoints-parameters.js';
import { GEO_LIMITS, SEARCH_DEFAULTS, POLYGON_DEFAULTS } from '../config/constants.js';
import { z } from 'zod';

/**
 * Bounding box area schema for reverse geocoding
 */
export const BoundingBoxAreaSchema = z.object({
  east: z
    .number()
    .min(GEO_LIMITS.LONGITUDE.MIN)
    .max(GEO_LIMITS.LONGITUDE.MAX)
    .describe('Eastern longitude of the bounding box'),

  west: z
    .number()
    .min(GEO_LIMITS.LONGITUDE.MIN)
    .max(GEO_LIMITS.LONGITUDE.MAX)
    .describe('Western longitude of the bounding box'),

  south: z
    .number()
    .min(GEO_LIMITS.LATITUDE.MIN)
    .max(GEO_LIMITS.LATITUDE.MAX)
    .describe('Southern latitude of the bounding box'),

  north: z
    .number()
    .min(GEO_LIMITS.LATITUDE.MIN)
    .max(GEO_LIMITS.LATITUDE.MAX)
    .describe('Northern latitude of the bounding box'),
});

/**
 * Circle area schema for reverse geocoding
 */
export const CircleAreaSchema = z.object({
  center: WaypointLocationSchema.describe('Circle center: text location or coordinates [longitude, latitude]'),

  radius: z.number().positive().describe('Circle radius in meters'),
});

/**
 * Polygon area schema for reverse geocoding
 */
export const PolygonSchema = z
  .object({
    polyline: z.string().optional().describe('Encoded Google-style polyline string representing the polygon'),

    coordinates: z
      .array(z.array(z.number()))
      .min(POLYGON_DEFAULTS.MIN_POINTS, 'A polygon must have at least 3 points')
      .optional()
      .describe('Polygon coordinates as array of [longitude, latitude] pairs'),
  })
  .refine((data) => data.polyline !== undefined || data.coordinates !== undefined, {
    message: "Either 'coordinates' or 'polyline' must be provided",
    path: ['coordinates', 'polyline'],
  });

/**
 * Inside area schema for reverse geocoding
 */
export const InAreaSchema = z
  .object({
    polygon: PolygonSchema.optional().describe(
      'Polygon area defined by encoded polyline string or coordinate array. \
               Use this to search for addresses within a custom polygon shape'
    ),

    circle: CircleAreaSchema.optional().describe(
      'Circular area defined by center coordinates and radius in meters. \
               Use this to search for addresses within a specified distance from a point'
    ),

    bbox: BoundingBoxAreaSchema.optional().describe(
      'Bounding box area defined by north, south, east, and west boundaries. \
               Use this to search for addresses within a rectangular region'
    ),
  })
  .refine((data) => data.polygon !== undefined || data.circle !== undefined || data.bbox !== undefined, {
    message: 'At least one area type (polygon, circle, bbox) must be provided',
    path: ['polygon', 'circle', 'bbox'],
  });

/**
 * Polyline path schema for reverse geocoding along a route
 */
export const AlongPathSchema = z.object({
  polyline: z.string().optional().describe('Encoded Google-style polyline string representing the path'),

  coordinates: z
    .array(z.array(z.number()))
    .optional()
    .describe('Path coordinates as array of [longitude, latitude] pairs'),

  radius: z.number().positive().describe('Search radius around the polyline in meters'),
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
        .describe('Longitude coordinate'),
      latitude: z.number().min(GEO_LIMITS.LATITUDE.MIN).max(GEO_LIMITS.LATITUDE.MAX).describe('Latitude coordinate'),
    })
    .optional()
    .describe('Coordinate point for reverse geocoding. Provide longitude and latitude values.'),

  insideArea: InAreaSchema.optional().describe('Search inside a defined area: bounding box, circle, or polygon'),

  along: AlongPathSchema.optional().describe('Search along a path with radius: polyline or coordinates format'),

  limit: z
    .number()
    .int()
    .positive()
    .default(SEARCH_DEFAULTS.LIMIT)
    .describe('Maximum number of results to return (default: 5)'),

  locale: z
    .string()
    .default(SEARCH_DEFAULTS.LOCALE)
    .describe("ISO 639-2/639-3 language code for the result (default: 'en')"),
});

/**
 * TypeScript type for reverse geocode parameters
 */
export type ReverseGeocodeParameters = z.infer<typeof ReverseGeocodeParametersSchema>;
export type BoundingBoxArea = z.infer<typeof BoundingBoxAreaSchema>;
