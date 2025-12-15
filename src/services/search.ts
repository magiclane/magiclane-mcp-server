/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { SearchParameters, WaypointResponse } from '../schemas/search-parameters.js';
import { fetchApiResponse } from '../utils/requests.js';
import { isErrorResponse } from '../types/index.js';
import type { ErrorResponse } from '../types/index.js';

/** Base URL for MagicLane Search API endpoint */
const ML_SEARCH_URL = 'https://api.magiclane.net/api/v1/search';

/** Search API request payload structure */
interface SearchPayload {
  type: string;
  text: string;
  target?: string[];
  poi_categs?: string[];
  ref_location?: [number, number];
  locale: string;
  exact_match: boolean;
  max_results: number;
  debug: boolean;
  fuzzy: boolean;
  estimate_hno: boolean;
}

/**
 * Safely build the combined text for the search request.
 *
 * If the reference_location is already contained in the text (case-insensitive),
 * we avoid duplicating it (e.g. "Paris, France, Paris, France").
 */
function buildSearchText(text: string, referenceLocation: string): string {
  const base = text.trim();
  const ref = referenceLocation.trim();

  if (!ref) {
    return base;
  }

  const baseLower = base.toLowerCase();
  const refLower = ref.toLowerCase();

  if (baseLower.includes(refLower)) {
    return base;
  }

  return `${base}, ${ref}`;
}

/**
 * Converts search parameters to MagicLane API request format.
 *
 * Transforms internal search parameters into the JSON payload format
 * expected by the MagicLane search API, handling optional fields and
 * parameter mapping for optimal search results.
 *
 * @param parameters - Structured search parameters with query details
 * @returns Formatted JSON payload for the search API request
 */
function convertParamsToJson(parameters: SearchParameters): SearchPayload {
  return {
    type: parameters.type,
    text: buildSearchText(parameters.text, parameters.reference_location.location_text || ''),
    target: parameters.target,
    poi_categs: parameters.poi_categories,
    ref_location: parameters.reference_location.coordinates
      ? [parameters.reference_location.coordinates.longitude, parameters.reference_location.coordinates.latitude]
      : undefined,
    locale: parameters.locale,
    exact_match: false,
    max_results: parameters.max_results,
    debug: true,
    fuzzy: true,
    estimate_hno: parameters.estimate_hno,
  };
}

/**
 * Transforms API search response to match our schema format
 * Converts coordinate arrays to coordinate objects
 *
 * @param apiResponse - Raw API response with array coordinates
 * @returns Transformed response with object coordinates
 */
function transformSearchResponse(apiResponse: any): WaypointResponse {
  return {
    ...apiResponse,
    coordinates: Array.isArray(apiResponse.coordinates)
      ? { longitude: apiResponse.coordinates[0], latitude: apiResponse.coordinates[1] }
      : apiResponse.coordinates,
  };
}

/**
 * Performs free-text location search using the MagicLane search API.
 *
 * Executes a simple text-based search for locations, addresses, or POIs
 * without structured parameters. Ideal for user input handling and
 * autocomplete functionality.
 *
 * @param searchText - Free-form search query text
 * @returns {Promise<WaypointResponse | ErrorResponse>} Promise resolving to search results or error response
 */
export async function getFreeSearch(searchText: string): Promise<WaypointResponse | ErrorResponse> {
  const payload = { text: searchText };
  const requestResponse = await fetchApiResponse(ML_SEARCH_URL, payload);
  if (isErrorResponse(requestResponse)) {
    return requestResponse;
  }

  if (!requestResponse.results || requestResponse.results.length === 0) {
    return { error: 'No results found for this location.' } as ErrorResponse;
  }

  return transformSearchResponse(requestResponse.results[0]);
}

/**
 * Performs structured parameter-based search with reference location handling.
 *
 * Executes advanced search queries using structured parameters, with automatic
 * reference location resolution when coordinates are not provided. Returns
 * multiple results for comprehensive location discovery.
 *
 * @param searchParameters - Structured search parameters with query details
 * @returns {Promise<WaypointResponse[] | ErrorResponse>} Promise resolving to array of search results or error response
 */
export async function getSearchContent(
  searchParameters: SearchParameters
): Promise<WaypointResponse[] | ErrorResponse> {
  // Resolve reference location coordinates if not provided
  if (
    !searchParameters.reference_location.coordinates &&
    searchParameters.reference_location.location_text &&
    !searchParameters.is_country_reference
  ) {
    const refLocation = await getFreeSearch(searchParameters.reference_location.location_text);
    if (!isErrorResponse(refLocation) && refLocation.coordinates) {
      searchParameters.reference_location.coordinates = {
        longitude: refLocation.coordinates.longitude,
        latitude: refLocation.coordinates.latitude,
      };
    }
  }

  const payload = convertParamsToJson(searchParameters);
  const searchResponseData = await fetchApiResponse(ML_SEARCH_URL, payload);
  if (isErrorResponse(searchResponseData)) {
    return searchResponseData;
  }

  const searchResults = searchResponseData.results ?? [];
  if (searchResults.length === 0) {
    return { error: `No results found for: ${searchParameters.text}` } as ErrorResponse;
  }

  return searchResults.map(transformSearchResponse);
}

/**
 * Retrieves the first search result with reference location caching.
 *
 * Optimized search function that returns only the top result while maintaining
 * a cache of reference location coordinates to improve performance for repeated
 * queries in the same area. Ideal for single result requirements.
 *
 * @param searchParameters - Structured search parameters with query details
 * @param locationCoordinateCache - Cache map for storing resolved reference coordinates
 * @returns {Promise<WaypointResponse | ErrorResponse>} Promise resolving to the top search result or error response
 */
export async function getFirstSearchResult(
  searchParameters: SearchParameters,
  locationCoordinateCache: Record<string, [number, number]>
): Promise<WaypointResponse | ErrorResponse> {
  // Use cached reference location or resolve new coordinates
  if (!searchParameters.reference_location.coordinates && searchParameters.reference_location.location_text) {
    if (searchParameters.reference_location.location_text in locationCoordinateCache) {
      searchParameters.reference_location.coordinates = {
        longitude: locationCoordinateCache[searchParameters.reference_location.location_text][0],
        latitude: locationCoordinateCache[searchParameters.reference_location.location_text][1],
      };
    } else {
      const refLocation = await getFreeSearch(searchParameters.reference_location.location_text);

      if (!isErrorResponse(refLocation) && refLocation.coordinates) {
        searchParameters.reference_location.coordinates = {
          longitude: refLocation.coordinates.longitude,
          latitude: refLocation.coordinates.latitude,
        };
        locationCoordinateCache[searchParameters.reference_location.location_text] = [
          refLocation.coordinates.longitude,
          refLocation.coordinates.latitude,
        ];
      }
    }
  }

  const payload = convertParamsToJson(searchParameters);
  const searchResponseData = await fetchApiResponse(ML_SEARCH_URL, payload);
  if (isErrorResponse(searchResponseData)) {
    return searchResponseData;
  }

  const results = Array.isArray(searchResponseData.results) ? searchResponseData.results : [];
  if (results.length === 0) {
    return { error: `No results found for: ${searchParameters.text}` } as ErrorResponse;
  }

  if (searchParameters.target && searchParameters.target.length > 0) {
    return transformSearchResponse(results[0]) as WaypointResponse;
  }

  const cityResult = results.find((result) => result.description === 'Cities/District/Community');

  return transformSearchResponse(cityResult || results[0]) as WaypointResponse;
}
