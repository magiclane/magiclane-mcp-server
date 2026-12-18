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
import { API_ENDPOINTS, SEARCH_DEFAULTS } from '../config/constants.js';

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
 * Gives a place a name when the API returned none (a point in a park, a field or on water
 * has an address but no name). `name` is required in the tools' results, so a nameless place
 * would otherwise fail their output validation.
 *
 * @param place - A place as the Search or Reverse Geocoding API returned it
 * @returns The place, named after its street, its town or, failing those, its coordinates
 */
export function withPlaceName<T extends WaypointResponse>(place: T): T {
  if (typeof place.name === 'string' && place.name.trim() !== '') return place;
  const address = place.address ?? {};
  const street = [address['street name'], address['street number']].filter(Boolean).join(' ');
  const town = address.settlement ?? address.city ?? address.county ?? address.state ?? address.country;
  const [longitude, latitude] = place.coordinates;
  const name = [street, town].filter(Boolean).join(', ') || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
  return { ...place, name };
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

/** With a reference point, a result farther than this (meters) is ranked after the nearer ones. */
const FAR_FROM_REFERENCE_METERS = 50_000;

/**
 * Orders results for a search with a reference point: those within
 * {@link FAR_FROM_REFERENCE_METERS} of it first, the API's order kept inside each group. The
 * API ranks by text match first, so a same-named place in another country can come before
 * the one near the reference point. Without a reference point the API's `distance` is
 * measured from nowhere useful, and is removed.
 *
 * @param results - Results in the API's order
 * @param anchored - True when the request carried a reference point (`at`)
 * @returns The results, reordered or without `distance`
 */
function rankByReference(results: WaypointResponse[], anchored: boolean): WaypointResponse[] {
  if (!anchored) {
    return results.map(({ distance: _distance, ...place }) => place);
  }
  const isNear = (place: WaypointResponse): boolean =>
    place.distance === undefined || place.distance <= FAR_FROM_REFERENCE_METERS;
  return [...results.filter(isNear), ...results.filter((place) => !isNear(place))];
}

/** How many results the follow-up searches ask for. With `limit` 1 the API returns a worse first match. */
const FOLLOW_UP_LIMIT = 5;

/**
 * The place a text resolves to among ranked results: the first one near the reference point
 * that carries exactly the name asked for, otherwise the first one. The API ranks a look-alike
 * first at times ("Saint Paul's Cathedral", a misplaced copy, before "St Paul's Cathedral").
 *
 * @param text - The place text that was searched
 * @param results - Results, ranked (see {@link rankByReference}); may be empty
 * @returns The place to use, or undefined when there are no results
 */
function bestNamed(text: string, results: WaypointResponse[]): WaypointResponse | undefined {
  const wanted = wordsOf(text).join(' ');
  const isNear = (place: WaypointResponse): boolean =>
    place.distance === undefined || place.distance <= FAR_FROM_REFERENCE_METERS;
  return results.find((place) => isNear(place) && wordsOf(place.name).join(' ') === wanted) ?? results[0];
}

/**
 * The place a text resolves to: the best-named result (see {@link bestNamed}), unless it lies
 * far from the reference point. A search limited to a category can have a single match,
 * somewhere else ("Piața Sfatului" under sightseeing, anchored in Brașov, matched "Turnul
 * Sfatului" in Sibiu, 115 km away). The text is then searched again around the reference
 * point as any place or address, and a match near the point is preferred.
 *
 * @param searchParameters - The search that was run; its reference coordinates are resolved
 * @param results - Its results, ranked (see {@link rankByReference}); at least one
 * @returns The place to use
 */
async function firstPlace(searchParameters: SearchParameters, results: WaypointResponse[]): Promise<WaypointResponse> {
  const top = bestNamed(searchParameters.text, results) as WaypointResponse;
  const anchor = searchParameters.reference_location.coordinates;
  if (!anchor || top.distance === undefined || top.distance <= FAR_FROM_REFERENCE_METERS) {
    return top;
  }

  const nearby = await fetchApiResponse<SearchAPIResponse>(API_ENDPOINTS.SEARCH, {
    text: searchParameters.text,
    target: [TargetType.enum.pois, TargetType.enum.addresses],
    at: [anchor.longitude, anchor.latitude],
    locale: searchParameters.locale,
    exact: false,
    limit: FOLLOW_UP_LIMIT,
    fuzzy: true,
  });
  const candidates = isErrorResponse(nearby) ? [] : (nearby.results ?? []).map(withPlaceName);
  const candidate = bestNamed(searchParameters.text, candidates);
  return candidate?.distance !== undefined && candidate.distance <= FAR_FROM_REFERENCE_METERS ? candidate : top;
}

/** A resolved place farther than this (meters) from its reference point is reported. */
const SUSPECT_DISTANCE_METERS = 30_000;

/**
 * A warning for a place that was resolved from text far from the reference location given
 * with it: usually a same-named place somewhere else ("Central Park" in Buffalo for a
 * reference in Manhattan).
 *
 * @param role - What the place is in the request ("origin", "departure", ...)
 * @param place - The resolved place; its `distance` is measured from the reference point
 * @returns The note, or undefined when the place is near its reference point or has no distance
 */
export function farFromReferenceNote(role: string, place: WaypointResponse | Coordinates): string | undefined {
  if (Array.isArray(place) || place.distance === undefined || place.distance <= SUSPECT_DISTANCE_METERS) {
    return undefined;
  }
  const where = [place.address?.city ?? place.address?.settlement, place.address?.state, place.address?.country]
    .filter(Boolean)
    .join(', ');
  return (
    `the ${role} was resolved to "${place.name}"${where ? ` (${where})` : ''}, ` +
    `${Math.round(place.distance / 1000)} km from the reference location given for it: check that it is the ` +
    'place meant, or pass its coordinates'
  );
}

/**
 * Lower-case words of a text, without accents, for comparing a place hint with a result.
 *
 * @param text - Any text
 * @returns Its words of letters and digits
 */
function wordsOf(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/**
 * Whether a result is plausibly the place a hint names: every word of the hint of three or
 * more letters starts, or is the start of, a word of the result's names and address ("ave"
 * matches "Avenue", "il" is too short to judge). "Brandenburg Gate" resolved to the state of
 * Brandenburg fails on "gate"; "Millennium Park, Chicago" resolved to Millennium Park in
 * Namibia fails on "chicago".
 *
 * @param hint - The place text given by the caller
 * @param place - A search result
 * @returns True when no word of the hint is foreign to the result
 */
function matchesHint(hint: string, place: WaypointResponse): boolean {
  const placeWords = wordsOf(
    [place.name, place.native_name, ...Object.values(place.address ?? {})].filter(Boolean).join(' ')
  );
  return wordsOf(hint)
    .filter((word) => word.length >= 3)
    .every((word) => placeWords.some((other) => other.startsWith(word) || word.startsWith(other)));
}

/**
 * Resolves the `location_text` of a reference location to coordinates.
 *
 * The text is meant to be a city, region or country, and is first searched as one. Callers
 * also pass landmarks and addresses ("Brandenburg Gate", "Times Square, New York"), for which
 * the city search returns an unrelated place with a similar name; when the city found does
 * not match the text, the text is searched as a place or address instead. When neither
 * result matches the text, the city is used, as before.
 *
 * @param text - The reference location text
 * @returns The coordinates to search around, or undefined when nothing was found
 */
async function resolveReferenceText(text: string): Promise<Coordinates | undefined> {
  const city = await searchCityByName(text);
  const cityFound = !isErrorResponse(city) && Boolean(city.coordinates);
  if (cityFound && matchesHint(text, city as WaypointResponse)) {
    return (city as WaypointResponse).coordinates;
  }

  const places = await fetchApiResponse<SearchAPIResponse>(API_ENDPOINTS.SEARCH, {
    text,
    target: [TargetType.enum.pois, TargetType.enum.addresses],
    locale: SEARCH_DEFAULTS.LOCALE,
    exact: false,
    limit: FOLLOW_UP_LIMIT,
    fuzzy: true,
  });
  const place = isErrorResponse(places)
    ? undefined
    : (places.results ?? []).map(withPlaceName).find((result) => matchesHint(text, result));
  if (place) {
    return place.coordinates;
  }

  return cityFound ? (city as WaypointResponse).coordinates : undefined;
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
  const payload = { text: searchText, target: [TargetType.enum.cities] };
  const requestResponse = await fetchApiResponse<SearchAPIResponse>(API_ENDPOINTS.SEARCH, payload);
  if (isErrorResponse(requestResponse)) {
    return requestResponse;
  }

  const waypointsResults: WaypointResponse[] = (requestResponse.results ?? []).map(withPlaceName);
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
  if (searchParameters.target !== TargetType.enum.cities) {
    const inputRefLocation = searchParameters.reference_location;

    if (!inputRefLocation.coordinates && inputRefLocation.location_text) {
      const refCoordinates = await resolveReferenceText(inputRefLocation.location_text);
      if (refCoordinates) {
        searchParameters.reference_location.coordinates = {
          longitude: refCoordinates[0],
          latitude: refCoordinates[1],
        };
      }
    }

    if (searchParameters.target === TargetType.enum.pois) {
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

  const waypointsResults: WaypointResponse[] = rankByReference(
    (searchResponseData.results ?? []).map(withPlaceName),
    payload.at !== undefined
  );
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
  if (searchParameters.target !== TargetType.enum.cities) {
    const inputRefLocation = searchParameters.reference_location;

    if (!inputRefLocation.coordinates && inputRefLocation.location_text) {
      if (inputRefLocation.location_text in locationCoordinateCache) {
        const cachedCoordinates = locationCoordinateCache[inputRefLocation.location_text];
        searchParameters.reference_location.coordinates = {
          longitude: cachedCoordinates[0],
          latitude: cachedCoordinates[1],
        };
      } else {
        const refCoordinates = await resolveReferenceText(inputRefLocation.location_text);
        if (refCoordinates) {
          searchParameters.reference_location.coordinates = {
            longitude: refCoordinates[0],
            latitude: refCoordinates[1],
          };
          locationCoordinateCache[inputRefLocation.location_text] = refCoordinates;
        }
      }
    }
  }

  const payload = buildSearchPayload(searchParameters);
  const searchResponseData = await fetchApiResponse<SearchAPIResponse>(API_ENDPOINTS.SEARCH, payload);
  if (isErrorResponse(searchResponseData)) {
    return searchResponseData;
  }

  const searchResults: WaypointResponse[] = rankByReference(
    (searchResponseData.results ?? []).map(withPlaceName),
    payload.at !== undefined
  );
  if (searchResults.length === 0) {
    return createErrorResponse(`No results found for '${searchParameters.text}' location.`, 404);
  }

  if (searchParameters.target != TargetType.enum.cities) {
    return firstPlace(searchParameters, searchResults);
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

    return (await firstPlace(waypointParameters.location, searchResponse)).coordinates;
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
    // Asked from the API directly, not through the reverse geocode service: that service
    // resolves place names through this file, and importing it here would be a cycle.
    const addressResponse = await fetchApiResponse<SearchAPIResponse>(API_ENDPOINTS.REVERSE_GEOCODE, {
      at: [waypointParameters.coordinates.longitude, waypointParameters.coordinates.latitude],
      locale: 'en',
      limit: 1,
    });
    if (isErrorResponse(addressResponse)) {
      return wrapError('Unable to resolve address for coordinates', addressResponse);
    }
    if (!addressResponse.results || addressResponse.results.length === 0) {
      return wrapError(
        'Unable to resolve address for coordinates',
        createErrorResponse('No address found for the specified location.', 404)
      );
    }
    return withPlaceName(addressResponse.results[0]);
  }

  if (waypointParameters.location?.text) {
    const searchResponse = await getSearchContent(waypointParameters.location);
    if (isErrorResponse(searchResponse)) {
      return wrapError('Unable to resolve location', searchResponse);
    }
    return firstPlace(waypointParameters.location, searchResponse);
  }

  return createErrorResponse(
    'Location must specify either coordinates [longitude, latitude] or location text with reference area.',
    400
  );
}
