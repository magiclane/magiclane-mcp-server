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
} from '../schemas/geofence-parameters.js';
import { createErrorResponse, fetchApiResponse, wrapError } from '../utils/requests.js';
import { isErrorResponse } from '../types/index.js';
import type { ErrorResponse } from '../types/index.js';
import { API_ENDPOINTS } from '../config/constants.js';
import type { Coordinates } from '../schemas/waypoints-parameters.js';
import { getCoordinateLocation } from './search.js';
import type { BoundingBoxArea } from '../schemas/reverse-geocode-parameters.js';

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
    if (gf.geojson_area.polygon) {
      const polygon = gf.geojson_area.polygon;
      resolvedCoordinates.push(
        polygon[0][0] === polygon[polygon.length - 1][0] && polygon[0][1] === polygon[polygon.length - 1][1]
          ? polygon
          : [...polygon, polygon[0]]
      );
    } else if (gf.geojson_area.circle) {
      const coordinates: Coordinates | ErrorResponse = await getCoordinateLocation(gf.geojson_area.circle.center);
      if (isErrorResponse(coordinates)) return coordinates;
      resolvedCoordinates.push([coordinates, [gf.geojson_area.circle.radius, gf.geojson_area.circle.radius]]);
    } else if (gf.geojson_area.bbox) {
      resolvedCoordinates.push([
        [gf.geojson_area.bbox.west, gf.geojson_area.bbox.south],
        [gf.geojson_area.bbox.east, gf.geojson_area.bbox.north],
      ]);
    } else {
      return createErrorResponse('Invalid geofence geometry: no valid area provided', 400);
    }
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

  if (!Array.isArray(result.features) || result.features.length === 0) {
    return createErrorResponse('Invalid response format from geofence listing', 500);
  }

  return result.features;
}

/**
 * Retrieves detailed information about specific geofences
 *
 * Returns the complete geofence configuration including geometry, metadata,
 * tags, and timestamps for given geofence IDs.
 *
 * @param {string[]} geofence_ids - Geofence IDs to retrieve
 * @param {BoundingBoxArea} parameters - Bounding box limits for geofence search
 * @returns {Promise<GeofenceFeature[] | ErrorResponse>} Array of geofence objects with full details or error details
 */
async function getListOfGeofencesInBox(
  geofence_ids: string[],
  parameters: BoundingBoxArea
): Promise<GeofenceFeature[] | ErrorResponse> {
  const payload = {
    p_geofence_ids: geofence_ids,
    p_min_latitude: parameters.south,
    p_min_longitude: parameters.west,
    p_max_latitude: parameters.north,
    p_max_longitude: parameters.east,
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

  return result.data.features as GeofenceFeature[];
}

async function getProximityAreas(
  geofence_ids: string[],
  parameters: ProximityGeofencesParameters
): Promise<GeofenceProximityAreas[] | ErrorResponse> {
  const coordinates: Coordinates | ErrorResponse = await getCoordinateLocation(parameters.reference_point);

  if (isErrorResponse(coordinates)) {
    return wrapError('Unable to resolve location for proximity geofence query', coordinates);
  }

  const payload = {
    p_location: coordinates,
    p_geofence_ids: geofence_ids,
    p_distance_tolerance_m: parameters.distance,
    p_limit_count: parameters.limit,
  };

  const result = await fetchApiResponse<GeofenceProximityAreas[]>(API_ENDPOINTS.GEOFENCE.GET_PROXIMITY_AREAS, payload);

  if (isErrorResponse(result)) {
    return wrapError('Failed to get proximity geofences', result);
  }

  if (!Array.isArray(result)) {
    return createErrorResponse('Invalid response format from proximity geofence query', 500);
  }

  return result as GeofenceProximityAreas[];
}

export async function getGeofenceAreas(
  parameters: GetGeofencesParameters
): Promise<GeofenceFeature[] | GeofenceProximityAreas[] | ErrorResponse> {
  if (parameters.proximity_area) return getProximityAreas(parameters.geofence_ids, parameters.proximity_area);

  if (parameters.box_limited) return getListOfGeofencesInBox(parameters.geofence_ids, parameters.box_limited);

  return getGeofenceAreasByIds(parameters.geofence_ids);
}

/**
 * Updates an existing geofence with new properties
 *
 * Modifies one or more properties of an existing geofence. All fields except
 * geofence_id are optional - only provided fields will be updated.
 *
 * @param {UpdateGeofenceParameters} parameters - Geofence ID and fields to update (name, geometry, description, tags, metadata)
 * @returns {Promise<string | ErrorResponse>} Updated geofence object or error details
 */
export async function updateGeofence(parameters: UpdateGeofenceParameters): Promise<string | ErrorResponse> {
  const payload = {
    p_id: parameters.geofence_id,
    p_name: parameters.name,
    p_keywords: parameters.keywords,
  };

  const result = await fetchApiResponse<{ id: string; error: string }>(API_ENDPOINTS.GEOFENCE.UPDATE_AREA, payload);

  if (isErrorResponse(result)) {
    return wrapError(`Failed to update geofence ${parameters.geofence_id || 'unknown'}`, result);
  }
  return result.id;
}

/**
 * Deletes geofences by IDs
 *
 * Permanently removes geofences from the system. This action cannot be undone.
 * Alerts or monitors associated with these geofences will also be removed.
 *
 * @param {DeleteGeofenceParameters} parameters - Geofence IDs to delete
 * @returns {Promise<{ success: boolean; message: string } | ErrorResponse>} Confirmation message or error details
 */
export async function deleteGeofence(
  parameters: DeleteGeofenceParameters
): Promise<{ success: boolean; message: string } | ErrorResponse> {
  const payload = {
    geofence_ids: parameters.geofence_ids,
  };

  const result = await fetchApiResponse(API_ENDPOINTS.GEOFENCE.DELETE_AREAS, payload);
  if (isErrorResponse(result)) {
    return wrapError('Failed to delete geofences', result);
  }

  return {
    success: true,
    message: 'Geofences deleted successfully',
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

  if (checkedGeofences.length === 0) {
    return createErrorResponse('Invalid response format from geofence point check', 500);
  }

  return checkedGeofences;
}
