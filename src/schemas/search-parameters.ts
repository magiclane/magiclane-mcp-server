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
          .describe('Longitude in decimal degrees, WGS84. Range -180 to 180. East is positive.'),
        latitude: z
          .number()
          .min(GEO_LIMITS.LATITUDE.MIN)
          .max(GEO_LIMITS.LATITUDE.MAX)
          .describe('Latitude in decimal degrees, WGS84. Range -90 to 90. North is positive.'),
      })
      .optional()
      .describe(
        'Precise geographic anchor coordinates used to bias and rank search results toward this point. ' +
          'Both `latitude` and `longitude` must be provided. Coordinate array are not accepted.' +
          'PREFERRED over location_text when known: produces more accurate, deterministic results. ' +
          'Provide either this OR location_text (or both); at least one is required.'
      ),

    location_text: z
      .string()
      .optional()
      .describe(
        'Free-text place name that scopes the search to a geographic area, e.g. "Paris", "California", "Germany". ' +
          'Use city, region, or country names - NOT street addresses. ' +
          'Provide either this OR coordinates (or both); at least one is required. ' +
          'Prefer coordinates when known.'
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
  text: z
    .string()
    .min(1, 'Search text is required and cannot be empty')
    .describe(
      'Primary search query. REQUIRED. ' +
        'For target="pois": describe the POI (e.g. "gas station", "Italian restaurant", "Eiffel Tower"). ' +
        'For target="addresses": full or partial street address (e.g. "10 Downing Street"). ' +
        'For target="cities": city name (e.g. "Berlin").'
    ),

  target: TargetType.describe(
    'Result type to return. One of: ' +
      '"pois" (Points of Interest: businesses, landmarks, services), ' +
      '"addresses" (street addresses and house numbers), ' +
      '"cities" (city, town, or settlement names). ' +
      'CRITICAL: when target="pois", you MUST also provide at least one entry in poi_categories.'
  ),

  poi_categories: z
    .array(PoiCategoriesType)
    .optional()
    .describe(
      'POI category filters. REQUIRED when target="pois"; ignored otherwise. ' +
        'Provide one or more values from this exact set: ' +
        '"gas_stations", "parking", "food&drink", "accommodation", "medical_services", ' +
        '"shopping" (shops, supermarkets, malls), "car_services", "public_transport", ' +
        '"education", "entertainment", "public_services", "geographic_area", "business", ' +
        '"sightseeing", "religious_places", "roadside", "sports", "uncategorized", "hydrants", ' +
        '"emergency_services_support", "civil_emergency_infrastructure". ' +
        'Pick the narrowest category that matches the user intent.'
    ),

  reference_location: ReferenceLocationSchema.describe(
    'Geographic context that biases and ranks the search. REQUIRED. ' +
      'Provide coordinates (preferred, most accurate) and/or location_text (city/region/country). ' +
      'Results closer or more relevant to this anchor rank higher.'
  ),

  locale: z
    .string()
    .default(SEARCH_DEFAULTS.LOCALE)
    .describe(
      'ISO 639-2 / ISO 639-3 language code for returned place names and address fields ' +
        '(e.g. "en", "de", "fr", "ja"). Default "en".'
    ),

  limit: z
    .number()
    .int()
    .positive()
    .default(SEARCH_DEFAULTS.LIMIT)
    .describe(
      'Maximum number of results to return, ranked by relevance (best match first). ' +
        'Positive integer. Default 5. Use a smaller value (1-3) when you only need the top match.'
    ),
});

/**
 * TypeScript type derived from the search parameters schema
 */
export type SearchParameters = z.infer<typeof SearchParametersSchema>;
