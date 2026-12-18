/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { TargetType, PoiCategoriesType, POI_BROAD_CATEGORIES } from '../types/enums.js';
import { SEARCH_DEFAULTS, GEO_LIMITS, INPUT_LIMITS } from '../config/constants.js';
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
          'A city, region or country is resolved most reliably; a landmark with its city ("Times Square, New York") ' +
          'also works and anchors the search at the landmark. ' +
          'Provide either this OR coordinates (or both); at least one is required. ' +
          'Prefer coordinates when known.'
      ),
  })
  .refine((data) => data.coordinates !== undefined || data.location_text !== undefined, {
    error: "Either 'coordinates' or 'location_text' must be provided",
    path: ['coordinates', 'location_text'],
  });

/**
 * A POI category published as a plain string: the server still accepts only the values of
 * {@link PoiCategoriesType}. Used wherever a place name is resolved inside another tool
 * (route stops, isochrone departures, map overlays), where the 279-value list would be
 * repeated in every tool definition; location_search itself publishes the full list.
 */
const PoiCategoryNameSchema = z.string().pipe(PoiCategoriesType);

/**
 * The `poi_categories` field, with each entry checked by `item`.
 *
 * @param item - Schema of one category: the published enum or the plain-string form
 * @returns The optional, bounded array field with its description
 */
function poiCategoriesField<T extends typeof PoiCategoriesType | typeof PoiCategoryNameSchema>(
  item: T
): z.ZodOptional<z.ZodArray<T>> {
  const listed =
    item === PoiCategoriesType
      ? '(every value is listed in the enum). '
      : '(any category of the location_search tool; an unknown one is rejected with the valid list). ';
  return z
    .array(item)
    .max(INPUT_LIMITS.MAX_LIST_VALUES)
    .optional()
    .describe(
      'POI category filters. REQUIRED when target="pois"; ignored otherwise. ' +
        'Use a DETAILED category when the user names a kind of place, e.g. "pharmacy", "bakery", "restaurant", ' +
        '"hotel", "hospital", "grocery", "atm", "car_wash", "train_station", "museum", "car_park", ' +
        '"charging_station" ' +
        listed +
        `Use a BROAD category for a general need: ${POI_BROAD_CATEGORIES.map((c) => `"${c}"`).join(', ')}; ` +
        'Wikipedia articles: "wiki" or "wikipedia". ' +
        'Pick the narrowest category that matches the user intent.'
    );
}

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

  poi_categories: poiCategoriesField(PoiCategoryNameSchema),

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

/**
 * Input of the location_search tool: the search parameters with the full list of POI
 * categories published in the tool definition.
 */
export const LocationSearchParametersSchema = SearchParametersSchema.extend({
  poi_categories: poiCategoriesField(PoiCategoriesType),
});
