/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { TargetType, PoiCategoriesType } from '../types/enums.js';
import { SEARCH_DEFAULTS, GEO_LIMITS } from '../config/constants.js';
import { z } from 'zod';

/**
 * Reference location schema for geographic context
 *
 * IMPORTANT: At least one of 'coordinates' or 'location_text' must be provided.
 * You can provide either one or both, but not neither.
 */
export const ReferenceLocationSchema = z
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
        'PREFERRED: Precise reference coordinates [longitude, latitude] for location context searches. \
                Either this OR location_text must be provided.'
      ),

    location_text: z.string().optional().describe(
      'Name of the city, county, or region to provide geographic context for the search. \
                Either this OR coordinates must be provided.'
    ),
  })
  .refine((data) => data.coordinates !== undefined || data.location_text !== undefined, {
    message: "Either 'coordinates' or 'location_text' must be provided",
    path: ['coordinates', 'location_text'],
  });

/**
 * Input parameters schema for search operations
 *
 * Defines the structure and validation rules for search requests.
 * All searches require a text query and can be enhanced with additional filters.
 */
export const SearchParametersSchema = z.object({
  text: z.string().describe('Primary search query text (mandatory for all search types)'),

  target: TargetType.describe(
    "Type of result to return: 'pois' (Points of Interest), 'addresses' (street addresses), or 'cities' (city names). \
              IMPORTANT: When searching for POIs (restaurants, shops, landmarks, etc.), \
              you MUST set target to 'pois' AND provide at least one poi_category."
  ),

  poi_categories: z.array(PoiCategoriesType).optional().describe(
    "List of Point Of Interest categories matching the 'text' keyword. \
                If omitted, 'text' will be used directly. In the best case, this list is not empty. \
                Valid categories: 'gas_stations', 'parking', 'food&drink', 'accommodation', 'medical_services', \
                'shopping' (e.g. shop, supermarket, mall, etc.), 'car_services', 'public_transport', \
                'wiki', 'education', 'entertainment', 'public_services', 'geographic_area', 'business', \
                'sightseeing', 'religious_places', 'roadside', 'sports', 'uncategorized', 'hydrants', \
                'emergency_services_support', 'civil_emergency_infrastructure'"
  ),

  reference_location: ReferenceLocationSchema.describe(
    "Reference location for geographic context in searches. Must provide either 'coordinates' (preferred) \
                or 'location_text' (city/region/country name)."
  ),

  locale: z
    .string()
    .default(SEARCH_DEFAULTS.LOCALE)
    .describe("ISO 3166-1 language code for route instructions. Default 'en'"),

  limit: z.number().int().positive().default(SEARCH_DEFAULTS.LIMIT).describe(
    'Maximum number of result locations to return (default: 5). Results are automatically \
                ranked by relevance, with the most relevant locations appearing first.'
  ),
});

/**
 * TypeScript type derived from the search parameters schema
 */
export type SearchParameters = z.infer<typeof SearchParametersSchema>;
