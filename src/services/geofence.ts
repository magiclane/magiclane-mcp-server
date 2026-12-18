/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  CreateGeofenceParameters,
  GetGeofencesParameters,
  UpdateGeofenceParameters,
  DeleteGeofenceParameters,
  CheckPointsInGeofencesParameters,
  CheckPointResponse,
  GeofenceFeature,
  GeofenceProximityAreas,
  ProximityGeofencesParameters,
  GeofenceIdsResponse,
  GeofenceFeatureAPIResponse,
  CheckGeofencesAPIResponse,
  GeofenceBoxFeaturesAPIResponse,
  GeofenceSearchResult,
} from '../schemas/geofence-parameters.js';
import { createErrorResponse, fetchApiResponse, wrapError } from '../utils/requests.js';
import { isErrorResponse } from '../types/index.js';
import type { ErrorResponse } from '../types/index.js';
import { API_ENDPOINTS } from '../config/constants.js';
import type { Coordinates } from '../schemas/waypoints-parameters.js';
import { getCoordinateLocation } from './search.js';
import type { BoundingBoxArea } from '../schemas/reverse-geocode-parameters.js';

type GeofenceShape = Pick<CreateGeofenceParameters['geofences'][number], 'geojson_area'>['geojson_area'];

/**
 * Resolves the area of a geofence to the coordinates the API stores: a closed polygon ring,
 * a circle as [center, [radius, radius]], or a rectangle as its two corners.
 *
 * @param area - The polygon, circle or bbox given by the caller
 * @returns The coordinates, or an error when the area is empty or its center cannot be resolved
 */
async function resolveGeofenceCoordinates(area: GeofenceShape): Promise<number[][] | ErrorResponse> {
  if (area.polygon) {
    const polygon = area.polygon;
    const last = polygon[polygon.length - 1];
    return polygon[0][0] === last[0] && polygon[0][1] === last[1] ? polygon : [...polygon, polygon[0]];
  }
  if (area.circle) {
    const center: Coordinates | ErrorResponse = await getCoordinateLocation(area.circle.center);
    if (isErrorResponse(center)) return center;
    return [center, [area.circle.radius, area.circle.radius]];
  }
  if (area.bbox) {
    return [
      [area.bbox.west, area.bbox.south],
      [area.bbox.east, area.bbox.north],
    ];
  }
  return createErrorResponse('Invalid geofence geometry: no valid area provided', 400);
}

/**
 * Creates one or more geofences with specified geometries and properties.
 *
 * Defines geographic boundaries that can be used for asset monitoring, location-based
 * alerts, and spatial queries. Supports polygon, circle, and rectangle geometries.
 * Automatically resolves location references to coordinates and ensures polygon closure.
 *
 * @param {CreateGeofenceParameters} parameters - Geofence creation parameters including geometry, name, and optional metadata
 * @returns {Promise<string[] | ErrorResponse>} Promise resolving to array of created geofence IDs or error response
 */
export async function createGeofence(parameters: CreateGeofenceParameters): Promise<string[] | ErrorResponse> {
  const resolvedCoordinates: number[][][] = [];
  for (const gf of parameters.geofences) {
    const coordinates = await resolveGeofenceCoordinates(gf.geojson_area);
    if (isErrorResponse(coordinates)) return coordinates;
    resolvedCoordinates.push(coordinates);
  }

  const payload = {
    geofences: parameters.geofences.map((gf, index) => ({
      p_id: gf.id,
      p_type: gf.geojson_type,
      p_name: gf.name,
      p_keywords: gf.keywords,
      p_properties: gf.properties,
      p_geojson: {
        type: gf.geojson_type,
        coordinates: [resolvedCoordinates[index]],
      },
    })),
  };

  const result = await fetchApiResponse<GeofenceIdsResponse>(API_ENDPOINTS.GEOFENCE.ADD_AREA, payload);
  if (isErrorResponse(result)) {
    return wrapError('Failed to create geofence', result);
  }

  if (
    !result.geofence_ids ||
    !Array.isArray(result.geofence_ids) ||
    result.geofence_ids.length !== parameters.geofences.length
  ) {
    return createErrorResponse('Invalid response format from geofence creation', 500);
  }

  if (result.geofence_ids.some((idObj) => idObj.error?.length !== 0)) {
    return createErrorResponse('One or more geofences were not created successfully', 500);
  }

  return result.geofence_ids.map((idObj) => idObj.id);
}

/**
 * Retrieves geofences by their IDs.
 *
 * Fetches detailed geofence data including geometry, properties, and metadata for
 * the specified geofence identifiers. Returns GeoJSON features for each geofence.
 *
 * @param {string[]} geofence_ids - Array of geofence identifiers to retrieve
 * @returns {Promise<GeofenceFeature[] | ErrorResponse>} Promise resolving to array of geofence features or error response
 *
 * @internal
 */
async function getGeofenceAreasByIds(geofence_ids: string[]): Promise<GeofenceFeature[] | ErrorResponse> {
  const payload = {
    p_ids: geofence_ids,
  };

  const result = await fetchApiResponse<GeofenceFeatureAPIResponse>(API_ENDPOINTS.GEOFENCE.GET_AREAS, payload);
  if (isErrorResponse(result)) {
    return wrapError('Failed to list geofences', result);
  }

  if (!Array.isArray(result.features)) {
    return createErrorResponse('Invalid response format from geofence listing', 500);
  }
  // An unknown ID is the caller's mistake, not a server fault.
  if (result.features.length === 0) {
    return createErrorResponse(`No geofence found with the ID(s): ${geofence_ids.join(', ')}`, 404);
  }

  return result.features;
}

/**
 * Searches geofences by keywords and/or a bounding box, one page at a time.
 *
 * @param {GetGeofencesParameters} parameters - `keywords`, `box_limited`, `page` and `per_page` of the read
 * @returns {Promise<GeofenceSearchResult | ErrorResponse>} The geofences of the page with its paging, or an error
 * @internal
 */
async function searchGeofencesByKeywords(
  parameters: GetGeofencesParameters
): Promise<{ geofences: GeofenceFeature[]; page?: GeofenceSearchResult['page'] } | ErrorResponse> {
  const box: BoundingBoxArea | undefined = parameters.box_limited;
  const payload = {
    p_keywords: parameters.keywords,
    p_min_latitude: box?.south,
    p_min_longitude: box?.west,
    p_max_latitude: box?.north,
    p_max_longitude: box?.east,
    p_page_no: parameters.page,
    p_entries_per_page: parameters.per_page,
  };

  const result = await fetchApiResponse<GeofenceBoxFeaturesAPIResponse>(
    API_ENDPOINTS.GEOFENCE.GET_AREA_BY_KEY,
    payload
  );
  if (isErrorResponse(result)) {
    return wrapError('Failed to get geofences', result);
  }

  if (!result.data || !Array.isArray(result.data.features)) {
    return createErrorResponse('Invalid response format from geofence query', 500);
  }

  return { geofences: result.data.features, ...(result.page && { page: result.page }) };
}

/**
 * Finds the geofences near a point, optionally only those tagged with given keywords.
 *
 * @param {ProximityGeofencesParameters} parameters - Reference point, distance and limit
 * @param {string[]} [keywords] - Only geofences with one of these keywords
 * @returns {Promise<GeofenceProximityAreas[] | ErrorResponse>} The nearby geofences with their distance, or an error
 * @internal
 */
async function getProximityAreas(
  parameters: ProximityGeofencesParameters,
  keywords?: string[]
): Promise<GeofenceProximityAreas[] | ErrorResponse> {
  const coordinates: Coordinates | ErrorResponse = await getCoordinateLocation(parameters.reference_point);

  if (isErrorResponse(coordinates)) {
    return wrapError('Unable to resolve location for proximity geofence query', coordinates);
  }

  const payload = {
    p_location: coordinates,
    p_distance_tolerance_m: parameters.distance,
    p_limit_count: parameters.limit,
    p_keywords: keywords,
  };

  const result = await fetchApiResponse<GeofenceProximityAreas[]>(API_ENDPOINTS.GEOFENCE.GET_PROXIMITY_AREAS, payload);

  if (isErrorResponse(result)) {
    return wrapError('Failed to get proximity geofences', result);
  }

  if (!Array.isArray(result)) {
    return createErrorResponse('Invalid response format from proximity geofence query', 500);
  }

  return result;
}

/**
 * Reads geofences: by ID, by keywords, inside a bounding box or near a point.
 *
 * The keyword, box and proximity searches of the API take no ID list, so when
 * `geofence_ids` comes with one of them the result is narrowed to those IDs here.
 *
 * @param {GetGeofencesParameters} parameters - The filters of the read
 * @returns {Promise<GeofenceSearchResult | ErrorResponse>} The geofences, with the paging of a keyword or box search
 */
export async function searchGeofences(
  parameters: GetGeofencesParameters
): Promise<GeofenceSearchResult | ErrorResponse> {
  const ids = parameters.geofence_ids;
  const inIds = <T extends { id: string }>(list: T[]): T[] => (ids ? list.filter((g) => ids.includes(g.id)) : list);

  if (parameters.proximity_area) {
    const nearby = await getProximityAreas(parameters.proximity_area, parameters.keywords);
    return isErrorResponse(nearby) ? nearby : { geofences: inIds(nearby) };
  }

  if (parameters.box_limited || parameters.keywords) {
    const found = await searchGeofencesByKeywords(parameters);
    return isErrorResponse(found) ? found : { ...found, geofences: inIds(found.geofences) };
  }

  // The input schema guarantees one of the four filters, so here it is the ID list.
  const byId = await getGeofenceAreasByIds(ids ?? []);
  return isErrorResponse(byId) ? byId : { geofences: byId };
}

/**
 * Reads geofences (see {@link searchGeofences}) and returns only the list.
 *
 * @param {GetGeofencesParameters} parameters - The filters of the read
 * @returns {Promise<GeofenceFeature[] | GeofenceProximityAreas[] | ErrorResponse>} The geofences or an error
 */
export async function getGeofenceAreas(
  parameters: GetGeofencesParameters
): Promise<GeofenceFeature[] | GeofenceProximityAreas[] | ErrorResponse> {
  const result = await searchGeofences(parameters);
  return isErrorResponse(result) ? result : result.geofences;
}

/**
 * Updates an existing geofence: its name, keywords, properties and/or geometry.
 *
 * Only the fields given are changed. A new geometry needs both `geojson_type` and
 * `geojson_area`.
 *
 * @param {UpdateGeofenceParameters} parameters - Geofence ID and the fields to change
 * @returns {Promise<string | ErrorResponse>} The ID of the updated geofence, or error details
 */
export async function updateGeofence(parameters: UpdateGeofenceParameters): Promise<string | ErrorResponse> {
  const { geojson_type: type, geojson_area: area } = parameters;
  if (Boolean(type) !== Boolean(area)) {
    return createErrorResponse('To change the geometry, give both geojson_type and geojson_area.', 400);
  }

  let geometry = {};
  if (type && area) {
    const coordinates = await resolveGeofenceCoordinates(area);
    if (isErrorResponse(coordinates)) return coordinates;
    geometry = { p_type: type, p_geojson: { type, coordinates: [coordinates] } };
  }

  const payload = {
    p_id: parameters.geofence_id,
    p_name: parameters.name,
    p_keywords: parameters.keywords,
    p_properties: parameters.properties,
    ...geometry,
  };

  const result = await fetchApiResponse<{ id: string; error: string }>(
    API_ENDPOINTS.GEOFENCE.UPDATE_AREA,
    payload,
    undefined,
    'PUT'
  );

  // Also catches an answer of { id, error: "<reason>" }: a non-empty `error` is an error response.
  if (isErrorResponse(result)) {
    return wrapError(`Failed to update geofence ${parameters.geofence_id || 'unknown'}`, result);
  }
  return result.id;
}

/**
 * Deletes geofences by IDs and/or by keywords
 *
 * Permanently removes geofences from the system. This action cannot be undone.
 * Alerts or monitors associated with these geofences will also be removed.
 *
 * @param {DeleteGeofenceParameters} parameters - Geofence IDs and/or keywords to delete by
 * @returns {Promise<{ success: boolean; message: string; deleted: string[] } | ErrorResponse>} The deleted IDs or error details
 */
export async function deleteGeofence(
  parameters: DeleteGeofenceParameters
): Promise<{ success: boolean; message: string; deleted: string[] } | ErrorResponse> {
  const payload = {
    p_ids: parameters.geofence_ids,
    p_keywords: parameters.keywords,
  };

  const result = await fetchApiResponse<{ deleted?: string[] }>(
    API_ENDPOINTS.GEOFENCE.DELETE_AREAS,
    payload,
    undefined,
    'DELETE'
  );
  if (isErrorResponse(result)) {
    // The API's 404 does not say what was missing: name what was asked for.
    if (result.status_code === 404) {
      const asked = [
        parameters.geofence_ids?.length ? `the ID(s): ${parameters.geofence_ids.join(', ')}` : '',
        parameters.keywords?.length ? `the keyword(s): ${parameters.keywords.join(', ')}` : '',
      ].filter(Boolean);
      return createErrorResponse(`No geofence found with ${asked.join(' and ')}; nothing was deleted`, 404);
    }
    return wrapError('Failed to delete geofences', result);
  }

  const deleted = Array.isArray(result.deleted) ? result.deleted : [];
  return {
    success: true,
    message:
      deleted.length > 0
        ? `Deleted ${deleted.length} geofence(s): ${deleted.join(', ')}`
        : 'Geofences deleted successfully',
    deleted,
  };
}

/**
 * Checks if coordinate points are inside specific geofences
 *
 * Performs point-in-polygon tests to determine if the given coordinates
 * fall within the boundaries of the specified geofences. Optionally returns
 * the distance to the nearest boundary.
 *
 * @param {CheckPointsInGeofencesParameters} parameters - Geofence IDs and coordinates to check
 * @returns {Promise<CheckPointResponse[] | ErrorResponse>} Result indicating if points are inside, with optional distance to boundary
 */
export async function checkPointsInGeofences(
  parameters: CheckPointsInGeofencesParameters
): Promise<CheckPointResponse[] | ErrorResponse> {
  // Resolve all points concurrently (independent geocode calls) and bail on the first error.
  const resolved = await Promise.all(parameters.points.map((location) => getCoordinateLocation(location)));
  const failed = resolved.find(isErrorResponse);
  if (failed) {
    return wrapError('Unable to resolve location for geofence point check', failed as ErrorResponse);
  }
  const resolvedLocations = resolved as Coordinates[];

  const payload = {
    p_geofence_ids: parameters.geofence_ids,
    p_locations: resolvedLocations,
  };

  const result = await fetchApiResponse<CheckGeofencesAPIResponse>(
    API_ENDPOINTS.GEOFENCE.CHECK_CONTAIN_LOCATION,
    payload
  );

  if (isErrorResponse(result)) {
    return wrapError('Failed to check points in geofences', result);
  }

  const checkedGeofences: CheckPointResponse[] = result.checked_geofences ?? [];

  // The API answers with an empty list when none of the IDs exists: the caller's mistake,
  // not a server fault.
  if (checkedGeofences.length === 0) {
    return createErrorResponse(`No geofence found with the ID(s): ${parameters.geofence_ids.join(', ')}`, 404);
  }

  return checkedGeofences;
}
