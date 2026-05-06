/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { SearchParameters } from '../schemas/search-parameters.js';
import type {
  Coordinates,
  SearchAPIResponse,
  WaypointLocationParameters,
  WaypointResponse,
} from '../schemas/waypoints-parameters.js';
import { fetchApiResponse, wrapError, createErrorResponse } from '../utils/requests.js';
import { isErrorResponse } from '../types/index.js';
import type { ErrorResponse } from '../types/index.js';
import { TargetType } from '../types/enums.js';
import { API_ENDPOINTS } from '../config/constants.js';
import { getReverseGeocodeContent } from './reverse-geocode.js';

/** Search API request payload structure */
interface SearchPayload {
  text: string;
  target: string[];
  categories?: string[];
  at?: [number, number];
  locale: string;
  exact: boolean;
  limit: number;
  fuzzy: boolean;
}

/**
 * Safely builds the combined search text while avoiding duplication.
 *
 * Combines the primary search text with a reference location, checking for
 * case-insensitive duplicates to prevent redundant text like "Paris, France, Paris, France".
 *
 * @param {string} text - Primary search query text
 * @param {string} referenceLocation - Reference location to append (city, region, or country)
 * @returns {string} Combined search text with duplicates removed
 *
 * @internal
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
 * Transforms internal search parameters into the JSON payload structure expected by
 * the MagicLane Search API. Handles coordinate conversion, category mapping, and
 * combines reference location text with the primary query.
 *
 * @param {SearchParameters} parameters - Structured search parameters including text, target type, and reference location
 * @returns {SearchPayload} Formatted JSON payload ready for API submission
 *
 * @internal
 */
function buildSearchPayload(parameters: SearchParameters): SearchPayload {
  return {
    text: buildSearchText(parameters.text, parameters.reference_location.location_text || ''),
    target: [parameters.target],
    categories: parameters.poi_categories,
    at: parameters.reference_location.coordinates
      ? [parameters.reference_location.coordinates.longitude, parameters.reference_location.coordinates.latitude]
      : undefined,
    locale: parameters.locale,
    exact: false,
    limit: parameters.limit,
    fuzzy: true,
  };
}

/**
 * Performs city-based location search using free-text query.
 *
 * Simplified search function that specifically targets city names for
 * resolving reference locations. Returns only the first matching city result.
 * Primarily used internally for converting place names to coordinates.
 *
 * @param {string} searchText - Free-form city or location name
 * @returns {Promise<WaypointResponse | ErrorResponse>} Promise resolving to first city match or error
 */
export async function searchCityByName(searchText: string): Promise<WaypointResponse | ErrorResponse> {
  const payload = { text: searchText, target: [TargetType.Enum.cities] };
  const requestResponse = await fetchApiResponse<SearchAPIResponse>(API_ENDPOINTS.SEARCH, payload);
  if (isErrorResponse(requestResponse)) {
    return requestResponse;
  }

  const waypointsResults: WaypointResponse[] = requestResponse.results ?? [];
  if (waypointsResults.length === 0) {
    return createErrorResponse(`No results found for '${searchText}' location.`, 404);
  }

  return waypointsResults[0];
}

/**
 * Performs structured parameter-based search with reference location handling.
 *
 * Executes advanced search queries with support for POI categories, address lookup, and
 * city searches. Automatically resolves reference locations from text to coordinates when
 * needed. For POI searches, coordinates become mandatory after resolution to ensure
 * accurate proximity-based results.
 *
 * @param {SearchParameters} searchParameters - Structured search parameters including text query, target type, POI categories, and reference location
 * @returns {Promise<WaypointResponse[] | ErrorResponse>} Promise resolving to array of matching waypoints (up to limit) or error response
 * ```
 */
export async function getSearchContent(
  searchParameters: SearchParameters
): Promise<WaypointResponse[] | ErrorResponse> {
  if (searchParameters.target !== TargetType.Enum.cities) {
    const inputRefLocation = searchParameters.reference_location;

    if (!inputRefLocation.coordinates && inputRefLocation.location_text) {
      const refLocation: WaypointResponse | ErrorResponse = await searchCityByName(inputRefLocation.location_text);
      if (!isErrorResponse(refLocation) && refLocation.coordinates) {
        searchParameters.reference_location.coordinates = {
          longitude: refLocation.coordinates[0],
          latitude: refLocation.coordinates[1],
        };
      }
    }

    if (searchParameters.target === TargetType.Enum.pois) {
      searchParameters.reference_location.location_text = undefined;

      if (!searchParameters.reference_location.coordinates) {
        return createErrorResponse('Coordinates or location text is required for POI searches.', 400);
      }
    }
  }

  // Perform the search with structured parameters
  const payload = buildSearchPayload(searchParameters);
  const searchResponseData = await fetchApiResponse<SearchAPIResponse>(API_ENDPOINTS.SEARCH, payload);
  if (isErrorResponse(searchResponseData)) {
    return searchResponseData;
  }

  const waypointsResults: WaypointResponse[] = searchResponseData.results ?? [];
  if (waypointsResults.length === 0) {
    return createErrorResponse(`No results found for '${searchParameters.text}' location.`, 404);
  }

  return waypointsResults;
}

/**
 * Retrieves the first search result with reference location caching.
 *
 * Performance-optimized search function that returns only the top-ranked result.
 * Maintains an in-memory cache of reference location coordinates to avoid redundant
 * geocoding API calls for repeated queries in the same geographic area.
 *
 * @param {SearchParameters} searchParameters - Structured search parameters including text query and reference location
 * @param {Record<string, Coordinates>} locationCoordinateCache - Cache map storing resolved reference location coordinates by location text
 * @returns {Promise<WaypointResponse | ErrorResponse>} Promise resolving to the highest-ranked waypoint or error response
 */
export async function getFirstSearchResult(
  searchParameters: SearchParameters,
  locationCoordinateCache: Record<string, Coordinates>
): Promise<WaypointResponse | ErrorResponse> {
  if (searchParameters.target !== TargetType.Enum.cities) {
    const inputRefLocation = searchParameters.reference_location;

    if (!inputRefLocation.coordinates && inputRefLocation.location_text) {
      if (inputRefLocation.location_text in locationCoordinateCache) {
        const cachedCoordinates = locationCoordinateCache[inputRefLocation.location_text];
        searchParameters.reference_location.coordinates = {
          longitude: cachedCoordinates[0],
          latitude: cachedCoordinates[1],
        };
      } else {
        const refLocation: WaypointResponse | ErrorResponse = await searchCityByName(inputRefLocation.location_text);
        if (!isErrorResponse(refLocation) && refLocation.coordinates) {
          searchParameters.reference_location.coordinates = {
            longitude: refLocation.coordinates[0],
            latitude: refLocation.coordinates[1],
          };
          locationCoordinateCache[inputRefLocation.location_text] = refLocation.coordinates;
        }
      }
    }

    if (searchParameters.target === TargetType.Enum.pois) {
      searchParameters.reference_location.location_text = undefined;
    }
  }

  const payload = buildSearchPayload(searchParameters);
  const searchResponseData = await fetchApiResponse<SearchAPIResponse>(API_ENDPOINTS.SEARCH, payload);
  if (isErrorResponse(searchResponseData)) {
    return searchResponseData;
  }

  const searchResults: WaypointResponse[] = searchResponseData.results ?? [];
  if (searchResults.length === 0) {
    return createErrorResponse(`No results found for '${searchParameters.text}' location.`, 404);
  }

  if (searchParameters.target != TargetType.Enum.cities) {
    return searchResults[0];
  }

  const cityResult = searchResults.find((result) => result.description === 'Cities/District/Community');
  return cityResult || searchResults[0];
}

/**
 * Resolves waypoint location to geographic coordinates.
 *
 * Converts waypoint location parameters to coordinate pairs, handling both direct
 * coordinate input and location name/address resolution. When location text is provided,
 * performs search to find the first matching result and extracts its coordinates.
 * Essential for normalizing location inputs across routing, isochrone, and round-trip operations.
 *
 * @param {WaypointLocationParameters} waypointParameters - Waypoint location parameters with coordinates or location text
 * @returns {Promise<Coordinates | ErrorResponse>} Promise resolving to [longitude, latitude] coordinates or error response
 */
export async function getCoordinateLocation(
  waypointParameters: WaypointLocationParameters
): Promise<Coordinates | ErrorResponse> {
  if (waypointParameters.coordinates) {
    return [waypointParameters.coordinates.longitude, waypointParameters.coordinates.latitude];
  }

  if (waypointParameters.location?.text) {
    const searchResponse: WaypointResponse[] | ErrorResponse = await getSearchContent(waypointParameters.location);
    if (isErrorResponse(searchResponse)) {
      return wrapError('Unable to resolve location', searchResponse);
    }

    return searchResponse[0].coordinates;
  }

  return createErrorResponse(
    'Location must specify either coordinates [longitude, latitude] or location text with reference area.',
    400
  );
}

/**
 * Resolves waypoint location to geographic coordinates.
 *
 * Converts waypoint location parameters to coordinate pairs, handling both direct
 * coordinate input and location name/address resolution. When location text is provided,
 * performs search to find the first matching result and extracts its coordinates.
 * Essential for normalizing location inputs across routing, isochrone, and round-trip operations.
 *
 * @param {WaypointLocationParameters} waypointParameters - Waypoint location parameters with coordinates or location text
 * @returns {Promise<WaypointResponse | ErrorResponse>} Promise resolving to waypoint response or error response
 */
export async function getLocation(
  waypointParameters: WaypointLocationParameters
): Promise<WaypointResponse | ErrorResponse> {
  if (waypointParameters.coordinates) {
    const addressResponse = await getReverseGeocodeContent({
      coordinates: {
        longitude: waypointParameters.coordinates.longitude,
        latitude: waypointParameters.coordinates.latitude,
      },
      locale: 'en',
      limit: 1,
    });
    if (isErrorResponse(addressResponse)) {
      return wrapError('Unable to resolve address for coordinates', addressResponse);
    }
    return addressResponse[0];
  }

  if (waypointParameters.location?.text) {
    const searchResponse = await getSearchContent(waypointParameters.location);
    if (isErrorResponse(searchResponse)) {
      return wrapError('Unable to resolve location', searchResponse);
    }
    return searchResponse[0];
  }

  return createErrorResponse(
    'Location must specify either coordinates [longitude, latitude] or location text with reference area.',
    400
  );
}
