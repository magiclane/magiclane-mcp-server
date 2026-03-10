/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import {
  createGeofence,
  getGeofenceAreas,
  updateGeofence,
  deleteGeofence,
  checkPointsInGeofences,
} from '../../src/services/geofence.js';
import type {
  CreateGeofenceParameters,
  GetGeofencesParameters,
  GeofenceFeature,
  GeofenceProximityAreas,
} from '../../src/schemas/geofence-parameters.js';
import type { ErrorResponse } from '../../src/types/index.js';
import { API_ENDPOINTS } from '../../src/config/constants.js';
import * as requests from '../../src/utils/requests.js';
import * as search from '../../src/services/search.js';

// ---------- Mocks ----------

let fetchMock: Mock;
let coordinateMock: Mock;

beforeEach(() => {
  vi.restoreAllMocks();

  fetchMock = vi
    .spyOn(requests, 'fetchApiResponse')
    .mockRejectedValue(new Error('Unmocked fetchApiResponse call')) as unknown as Mock;

  coordinateMock = vi
    .spyOn(search, 'getCoordinateLocation')
    .mockRejectedValue(new Error('Unmocked getCoordinateLocation call')) as unknown as Mock;
});

// ---------- Helpers ----------

const closedPolygon: number[][] = [
  [2.35, 48.85],
  [2.36, 48.85],
  [2.36, 48.86],
  [2.35, 48.86],
  [2.35, 48.85],
];

const openPolygon: number[][] = [
  [2.35, 48.85],
  [2.36, 48.85],
  [2.36, 48.86],
  [2.35, 48.86],
];

const circleCenter = { coordinates: { longitude: 2.3522, latitude: 48.8566 } };

const bbox = { east: 2.4, west: 2.3, south: 48.8, north: 48.9 };

function makeFeature(id: string, name: string): GeofenceFeature {
  return {
    id,
    name,
    type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [[[2.35, 48.85]]] },
    type_geofence: 'polygon',
  };
}

function isError(result: unknown): result is ErrorResponse {
  return typeof result === 'object' && result !== null && 'error' in result;
}

// ===================================================================
// createGeofence
// ===================================================================

describe('createGeofence', () => {
  // ---- Polygon paths ----

  describe('polygon geometry', () => {
    it('should create a polygon geofence with an already-closed ring', async () => {
      fetchMock.mockResolvedValueOnce({
        geofence_ids: [{ id: 'geo_1', error: '' }],
      });

      const params: CreateGeofenceParameters = {
        geofences: [
          {
            id: 'geo_1',
            name: 'Closed Poly',
            geojson_type: 'polygon',
            geojson_area: { polygon: closedPolygon },
          },
        ],
      };

      const result = await createGeofence(params);

      expect(isError(result)).toBe(false);
      expect(result).toEqual(['geo_1']);

      // Verify the polygon was NOT modified (already closed)
      const payload = fetchMock.mock.calls[0][1];
      expect(payload.geofences[0].p_geojson.coordinates[0]).toEqual(closedPolygon);
    });

    it('should auto-close an unclosed polygon', async () => {
      fetchMock.mockResolvedValueOnce({
        geofence_ids: [{ id: 'geo_auto', error: '' }],
      });

      const params: CreateGeofenceParameters = {
        geofences: [
          {
            id: 'geo_auto',
            name: 'Open Poly',
            geojson_type: 'polygon',
            geojson_area: { polygon: openPolygon },
          },
        ],
      };

      const result = await createGeofence(params);

      expect(isError(result)).toBe(false);
      expect(result).toEqual(['geo_auto']);

      // The first point should have been appended to close the ring
      const sentCoords = fetchMock.mock.calls[0][1].geofences[0].p_geojson.coordinates[0];
      expect(sentCoords[sentCoords.length - 1]).toEqual(openPolygon[0]);
      expect(sentCoords.length).toBe(openPolygon.length + 1);
    });
  });

  // ---- Circle paths ----

  describe('circle geometry', () => {
    it('should create a circle geofence when coordinates resolve successfully', async () => {
      coordinateMock.mockResolvedValueOnce([2.3522, 48.8566]);
      fetchMock.mockResolvedValueOnce({
        geofence_ids: [{ id: 'geo_circle', error: '' }],
      });

      const params: CreateGeofenceParameters = {
        geofences: [
          {
            name: 'Circle Zone',
            geojson_type: 'circle',
            geojson_area: {
              circle: { center: circleCenter, radius: 1000 },
            },
          },
        ],
      };

      const result = await createGeofence(params);

      expect(isError(result)).toBe(false);
      expect(result).toEqual(['geo_circle']);

      // Verify payload includes resolved coordinates and radius
      const sentCoords = fetchMock.mock.calls[0][1].geofences[0].p_geojson.coordinates[0];
      expect(sentCoords[0]).toEqual([2.3522, 48.8566]);
      expect(sentCoords[1]).toEqual([1000, 1000]);
    });

    it('should return error when coordinate resolution fails for circle center', async () => {
      coordinateMock.mockResolvedValueOnce({
        error: 'Location not found',
        status_code: 404,
      });

      const params: CreateGeofenceParameters = {
        geofences: [
          {
            name: 'Bad Circle',
            geojson_type: 'circle',
            geojson_area: {
              circle: { center: circleCenter, radius: 500 },
            },
          },
        ],
      };

      const result = await createGeofence(params);

      expect(isError(result)).toBe(true);
      expect((result as ErrorResponse).error).toContain('Location not found');

      // fetchApiResponse should NOT have been called since we failed before reaching it
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('should stop on first circle error in a multi-geofence batch', async () => {
      // First circle resolves, second fails
      coordinateMock
        .mockResolvedValueOnce([2.35, 48.85])
        .mockResolvedValueOnce({ error: 'Bad coord', status_code: 400 });

      const params: CreateGeofenceParameters = {
        geofences: [
          {
            name: 'OK Circle',
            geojson_type: 'circle',
            geojson_area: { circle: { center: circleCenter, radius: 500 } },
          },
          {
            name: 'Bad Circle',
            geojson_type: 'circle',
            geojson_area: {
              circle: {
                center: {
                  location: {
                    text: 'Nowhere',
                    target: 'cities',
                    reference_location: { location_text: 'X' },
                    limit: 1,
                    locale: 'en',
                  },
                },
                radius: 500,
              },
            },
          },
        ],
      };

      const result = await createGeofence(params);

      expect(isError(result)).toBe(true);
      expect((result as ErrorResponse).error).toContain('Bad coord');
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  // ---- Rectangle/bbox paths ----

  describe('rectangle geometry', () => {
    it('should create a rectangle geofence from bbox', async () => {
      fetchMock.mockResolvedValueOnce({
        geofence_ids: [{ id: 'geo_rect', error: '' }],
      });

      const params: CreateGeofenceParameters = {
        geofences: [
          {
            id: 'geo_rect',
            name: 'Bounding Box',
            geojson_type: 'rectangle',
            geojson_area: { bbox },
          },
        ],
      };

      const result = await createGeofence(params);

      expect(isError(result)).toBe(false);
      expect(result).toEqual(['geo_rect']);

      // Verify bbox is mapped to SW/NE corners
      const sentCoords = fetchMock.mock.calls[0][1].geofences[0].p_geojson.coordinates[0];
      expect(sentCoords).toEqual([
        [bbox.west, bbox.south],
        [bbox.east, bbox.north],
      ]);
    });
  });

  // ---- Invalid geometry ----

  describe('invalid geometry', () => {
    it('should return error 400 when no valid area is provided', async () => {
      const params: CreateGeofenceParameters = {
        geofences: [
          {
            name: 'No Geometry',
            geojson_type: 'circle',
            geojson_area: {} as any,
          },
        ],
      };

      const result = await createGeofence(params);

      expect(isError(result)).toBe(true);
      expect((result as ErrorResponse).error).toBe('Invalid geofence geometry: no valid area provided');
      expect((result as ErrorResponse).status_code).toBe(400);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  // ---- Multi-geofence / mixed geometry ----

  describe('multiple geofences', () => {
    it('should create multiple geofences with mixed geometry types', async () => {
      coordinateMock.mockResolvedValueOnce([2.35, 48.85]);
      fetchMock.mockResolvedValueOnce({
        geofence_ids: [
          { id: 'geo_poly', error: '' },
          { id: 'geo_circ', error: '' },
          { id: 'geo_rect', error: '' },
        ],
      });

      const params: CreateGeofenceParameters = {
        geofences: [
          {
            name: 'Poly',
            geojson_type: 'polygon',
            geojson_area: { polygon: closedPolygon },
          },
          {
            name: 'Circ',
            geojson_type: 'circle',
            geojson_area: { circle: { center: circleCenter, radius: 500 } },
          },
          {
            name: 'Rect',
            geojson_type: 'rectangle',
            geojson_area: { bbox },
          },
        ],
      };

      const result = await createGeofence(params);

      expect(isError(result)).toBe(false);
      expect(result).toEqual(['geo_poly', 'geo_circ', 'geo_rect']);
    });
  });

  // ---- Payload mapping ----

  describe('payload mapping', () => {
    it('should map optional fields (id, keywords, properties) to the API payload', async () => {
      fetchMock.mockResolvedValueOnce({
        geofence_ids: [{ id: 'geo_full', error: '' }],
      });

      const params: CreateGeofenceParameters = {
        geofences: [
          {
            id: 'geo_full',
            name: 'Full Zone',
            keywords: ['zone', 'test'],
            properties: { color: 'red', priority: 1 },
            geojson_type: 'polygon',
            geojson_area: { polygon: closedPolygon },
          },
        ],
      };

      await createGeofence(params);

      const sent = fetchMock.mock.calls[0][1].geofences[0];
      expect(sent.p_id).toBe('geo_full');
      expect(sent.p_name).toBe('Full Zone');
      expect(sent.p_keywords).toEqual(['zone', 'test']);
      expect(sent.p_properties).toEqual({ color: 'red', priority: 1 });
      expect(sent.p_type).toBe('polygon');
    });

    it('should call the correct API endpoint', async () => {
      fetchMock.mockResolvedValueOnce({
        geofence_ids: [{ id: 'x', error: '' }],
      });

      await createGeofence({
        geofences: [
          {
            name: 'Z',
            geojson_type: 'polygon',
            geojson_area: { polygon: closedPolygon },
          },
        ],
      });

      expect(fetchMock).toHaveBeenCalledWith(API_ENDPOINTS.GEOFENCE.ADD_AREA, expect.any(Object));
    });
  });

  // ---- API error responses ----

  describe('API error handling', () => {
    it('should return wrapped error when API returns ErrorResponse', async () => {
      fetchMock.mockResolvedValueOnce({
        error: 'Server failure',
        status_code: 500,
      });

      const params: CreateGeofenceParameters = {
        geofences: [
          {
            name: 'Test',
            geojson_type: 'polygon',
            geojson_area: { polygon: closedPolygon },
          },
        ],
      };

      const result = await createGeofence(params);

      expect(isError(result)).toBe(true);
      expect((result as ErrorResponse).error).toBe('Failed to create geofence: Server failure');
      expect((result as ErrorResponse).status_code).toBe(500);
    });

    it('should return error when response has no geofence_ids', async () => {
      fetchMock.mockResolvedValueOnce({ success: true });

      const result = await createGeofence({
        geofences: [
          {
            name: 'Z',
            geojson_type: 'polygon',
            geojson_area: { polygon: closedPolygon },
          },
        ],
      });

      expect(isError(result)).toBe(true);
      expect((result as ErrorResponse).error).toBe('Invalid response format from geofence creation');
      expect((result as ErrorResponse).status_code).toBe(500);
    });

    it('should return error when geofence_ids is not an array', async () => {
      fetchMock.mockResolvedValueOnce({ geofence_ids: 'not_an_array' });

      const result = await createGeofence({
        geofences: [
          {
            name: 'Z',
            geojson_type: 'polygon',
            geojson_area: { polygon: closedPolygon },
          },
        ],
      });

      expect(isError(result)).toBe(true);
      expect((result as ErrorResponse).error).toBe('Invalid response format from geofence creation');
    });

    it('should return error when geofence_ids array length does not match input', async () => {
      fetchMock.mockResolvedValueOnce({
        geofence_ids: [
          { id: 'a', error: '' },
          { id: 'b', error: '' },
        ],
      });

      const result = await createGeofence({
        geofences: [
          {
            name: 'Single',
            geojson_type: 'polygon',
            geojson_area: { polygon: closedPolygon },
          },
        ],
      });

      expect(isError(result)).toBe(true);
      expect((result as ErrorResponse).error).toBe('Invalid response format from geofence creation');
      expect((result as ErrorResponse).status_code).toBe(500);
    });

    it('should return error when any geofence_id has a non-empty error', async () => {
      fetchMock.mockResolvedValueOnce({
        geofence_ids: [{ id: 'geo_bad', error: 'Validation failed' }],
      });

      const result = await createGeofence({
        geofences: [
          {
            name: 'Bad',
            geojson_type: 'polygon',
            geojson_area: { polygon: closedPolygon },
          },
        ],
      });

      expect(isError(result)).toBe(true);
      expect((result as ErrorResponse).error).toBe('One or more geofences were not created successfully');
      expect((result as ErrorResponse).status_code).toBe(500);
    });

    it('should return error when one of many geofence_ids has an error', async () => {
      fetchMock.mockResolvedValueOnce({
        geofence_ids: [
          { id: 'ok_1', error: '' },
          { id: 'bad_2', error: 'Duplicate' },
        ],
      });

      const result = await createGeofence({
        geofences: [
          {
            name: 'OK',
            geojson_type: 'polygon',
            geojson_area: { polygon: closedPolygon },
          },
          {
            name: 'Bad',
            geojson_type: 'rectangle',
            geojson_area: { bbox },
          },
        ],
      });

      expect(isError(result)).toBe(true);
      expect((result as ErrorResponse).error).toBe('One or more geofences were not created successfully');
    });
  });
});

// ===================================================================
// getGeofenceAreas  (routing + getGeofenceAreasByIds)
// ===================================================================

describe('getGeofenceAreas', () => {
  describe('routing', () => {
    it('should call getGeofenceAreasByIds when neither proximity nor box is specified', async () => {
      fetchMock.mockResolvedValueOnce({
        features: [makeFeature('g1', 'F1')],
      });

      const result = await getGeofenceAreas({ geofence_ids: ['g1'] });

      expect(isError(result)).toBe(false);
      expect(fetchMock).toHaveBeenCalledWith(
        API_ENDPOINTS.GEOFENCE.GET_AREAS,
        expect.objectContaining({ p_ids: ['g1'] })
      );
    });

    it('should call getListOfGeofencesInBox when box_limited is specified', async () => {
      fetchMock.mockResolvedValueOnce({
        data: { features: [makeFeature('g2', 'F2')] },
      });

      const result = await getGeofenceAreas({
        geofence_ids: ['g2'],
        box_limited: bbox,
      });

      expect(isError(result)).toBe(false);
      expect(fetchMock).toHaveBeenCalledWith(API_ENDPOINTS.GEOFENCE.GET_AREA_BY_KEY, expect.any(Object));
    });

    it('should call getProximityAreas when proximity_area is specified', async () => {
      coordinateMock.mockResolvedValueOnce([2.35, 48.85]);
      fetchMock.mockResolvedValueOnce([{ id: 'g3', name: 'Near', contains_point: true, distance_to_border: 100 }]);

      const result = await getGeofenceAreas({
        geofence_ids: ['g3'],
        proximity_area: {
          reference_point: circleCenter,
          distance: 1000,
          limit: 5,
        },
      });

      expect(isError(result)).toBe(false);
      expect(fetchMock).toHaveBeenCalledWith(API_ENDPOINTS.GEOFENCE.GET_PROXIMITY_AREAS, expect.any(Object));
    });

    it('should prefer proximity_area over box_limited when both are set', async () => {
      coordinateMock.mockResolvedValueOnce([2.35, 48.85]);
      fetchMock.mockResolvedValueOnce([{ id: 'g4', name: 'Prox', contains_point: false, distance_to_border: 500 }]);

      const result = await getGeofenceAreas({
        geofence_ids: ['g4'],
        proximity_area: {
          reference_point: circleCenter,
          distance: 2000,
          limit: 3,
        },
        box_limited: bbox,
      });

      expect(isError(result)).toBe(false);
      expect(fetchMock).toHaveBeenCalledWith(API_ENDPOINTS.GEOFENCE.GET_PROXIMITY_AREAS, expect.any(Object));
    });
  });

  // ---- getGeofenceAreasByIds ----

  describe('getGeofenceAreasByIds', () => {
    it('should return features on success', async () => {
      const features = [makeFeature('g1', 'A'), makeFeature('g2', 'B')];
      fetchMock.mockResolvedValueOnce({ features });

      const result = await getGeofenceAreas({ geofence_ids: ['g1', 'g2'] });

      expect(isError(result)).toBe(false);
      expect(result).toEqual(features);
    });

    it('should send geofence IDs as p_ids in payload', async () => {
      fetchMock.mockResolvedValueOnce({ features: [makeFeature('x', 'X')] });

      await getGeofenceAreas({ geofence_ids: ['id_a', 'id_b'] });

      expect(fetchMock).toHaveBeenCalledWith(API_ENDPOINTS.GEOFENCE.GET_AREAS, { p_ids: ['id_a', 'id_b'] });
    });

    it('should return wrapped error when API returns error', async () => {
      fetchMock.mockResolvedValueOnce({ error: 'Forbidden', status_code: 403 });

      const result = await getGeofenceAreas({ geofence_ids: ['g1'] });

      expect(isError(result)).toBe(true);
      expect((result as ErrorResponse).error).toBe('Failed to list geofences: Forbidden');
      expect((result as ErrorResponse).status_code).toBe(403);
    });

    it('should return error when features is not an array', async () => {
      fetchMock.mockResolvedValueOnce({ features: 'invalid' });

      const result = await getGeofenceAreas({ geofence_ids: ['g1'] });

      expect(isError(result)).toBe(true);
      expect((result as ErrorResponse).error).toBe('Invalid response format from geofence listing');
      expect((result as ErrorResponse).status_code).toBe(500);
    });

    it('should return error when features is an empty array', async () => {
      fetchMock.mockResolvedValueOnce({ features: [] });

      const result = await getGeofenceAreas({ geofence_ids: ['g1'] });

      expect(isError(result)).toBe(true);
      expect((result as ErrorResponse).error).toBe('Invalid response format from geofence listing');
    });

    it('should return error when features field is missing', async () => {
      fetchMock.mockResolvedValueOnce({ data: {} });

      const result = await getGeofenceAreas({ geofence_ids: ['g1'] });

      expect(isError(result)).toBe(true);
      expect((result as ErrorResponse).error).toBe('Invalid response format from geofence listing');
    });
  });

  // ---- getListOfGeofencesInBox ----

  describe('getListOfGeofencesInBox', () => {
    it('should return features on success', async () => {
      const features = [makeFeature('b1', 'BoxFeat')];
      fetchMock.mockResolvedValueOnce({ data: { features } });

      const result = await getGeofenceAreas({
        geofence_ids: ['b1'],
        box_limited: bbox,
      });

      expect(isError(result)).toBe(false);
      expect(result).toEqual(features);
    });

    it('should map box coordinates to correct payload fields', async () => {
      fetchMock.mockResolvedValueOnce({ data: { features: [makeFeature('z', 'Z')] } });

      await getGeofenceAreas({
        geofence_ids: ['z'],
        box_limited: { south: 10, west: 20, north: 30, east: 40 },
      });

      expect(fetchMock).toHaveBeenCalledWith(API_ENDPOINTS.GEOFENCE.GET_AREA_BY_KEY, {
        p_geofence_ids: ['z'],
        p_min_latitude: 10,
        p_min_longitude: 20,
        p_max_latitude: 30,
        p_max_longitude: 40,
      });
    });

    it('should return wrapped error when API returns error', async () => {
      fetchMock.mockResolvedValueOnce({ error: 'Timeout', status_code: 504 });

      const result = await getGeofenceAreas({
        geofence_ids: ['b1'],
        box_limited: bbox,
      });

      expect(isError(result)).toBe(true);
      expect((result as ErrorResponse).error).toBe('Failed to get geofences: Timeout');
      expect((result as ErrorResponse).status_code).toBe(504);
    });

    it('should return error when data field is missing', async () => {
      fetchMock.mockResolvedValueOnce({ result: {} });

      const result = await getGeofenceAreas({
        geofence_ids: ['b1'],
        box_limited: bbox,
      });

      expect(isError(result)).toBe(true);
      expect((result as ErrorResponse).error).toBe('Invalid response format from geofence query');
      expect((result as ErrorResponse).status_code).toBe(500);
    });

    it('should return error when data.features is not an array', async () => {
      fetchMock.mockResolvedValueOnce({ data: { features: 'not_array' } });

      const result = await getGeofenceAreas({
        geofence_ids: ['b1'],
        box_limited: bbox,
      });

      expect(isError(result)).toBe(true);
      expect((result as ErrorResponse).error).toBe('Invalid response format from geofence query');
    });

    it('should return error when data object has no features property', async () => {
      fetchMock.mockResolvedValueOnce({ data: {} });

      const result = await getGeofenceAreas({
        geofence_ids: ['b1'],
        box_limited: bbox,
      });

      expect(isError(result)).toBe(true);
      expect((result as ErrorResponse).error).toBe('Invalid response format from geofence query');
    });
  });

  // ---- getProximityAreas ----

  describe('getProximityAreas', () => {
    const proximityParams = (refPoint: any = circleCenter, distance = 1000, limit = 5): GetGeofencesParameters => ({
      geofence_ids: ['prox_1'],
      proximity_area: { reference_point: refPoint, distance, limit },
    });

    it('should return proximity areas on success', async () => {
      coordinateMock.mockResolvedValueOnce([2.35, 48.85]);
      const areas: GeofenceProximityAreas[] = [
        { id: 'p1', name: 'Near', contains_point: true, distance_to_border: 0 },
        { id: 'p2', name: 'Far', contains_point: false, distance_to_border: 800 },
      ];
      fetchMock.mockResolvedValueOnce(areas);

      const result = await getGeofenceAreas(proximityParams());

      expect(isError(result)).toBe(false);
      expect(result).toEqual(areas);
    });

    it('should map parameters to correct payload fields', async () => {
      coordinateMock.mockResolvedValueOnce([11.11, 22.22]);
      fetchMock.mockResolvedValueOnce([]);

      // Even though an empty array IS an array, verify the payload mapping
      await getGeofenceAreas(proximityParams(circleCenter, 3000, 10));

      expect(fetchMock).toHaveBeenCalledWith(API_ENDPOINTS.GEOFENCE.GET_PROXIMITY_AREAS, {
        p_location: [11.11, 22.22],
        p_geofence_ids: ['prox_1'],
        p_distance_tolerance_m: 3000,
        p_limit_count: 10,
      });
    });

    it('should return error when coordinate resolution fails', async () => {
      coordinateMock.mockResolvedValueOnce({
        error: 'Unable to resolve location: Address not found',
        status_code: 404,
      });

      const result = await getGeofenceAreas(proximityParams());

      expect(isError(result)).toBe(true);
      expect((result as ErrorResponse).error).toContain('Unable to resolve location for proximity geofence query');
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('should return wrapped error when API returns error', async () => {
      coordinateMock.mockResolvedValueOnce([2.35, 48.85]);
      fetchMock.mockResolvedValueOnce({ error: 'DB error', status_code: 500 });

      const result = await getGeofenceAreas(proximityParams());

      expect(isError(result)).toBe(true);
      expect((result as ErrorResponse).error).toBe('Failed to get proximity geofences: DB error');
      expect((result as ErrorResponse).status_code).toBe(500);
    });

    it('should return error when API result is not an array', async () => {
      coordinateMock.mockResolvedValueOnce([2.35, 48.85]);
      fetchMock.mockResolvedValueOnce({ result: 'something' });

      const result = await getGeofenceAreas(proximityParams());

      expect(isError(result)).toBe(true);
      expect((result as ErrorResponse).error).toBe('Invalid response format from proximity geofence query');
      expect((result as ErrorResponse).status_code).toBe(500);
    });

    it('should return error when API result is a string', async () => {
      coordinateMock.mockResolvedValueOnce([2.35, 48.85]);
      fetchMock.mockResolvedValueOnce('not_an_array');

      const result = await getGeofenceAreas(proximityParams());

      expect(isError(result)).toBe(true);
      expect((result as ErrorResponse).error).toBe('Invalid response format from proximity geofence query');
    });
  });
});

// ===================================================================
// updateGeofence
// ===================================================================

describe('updateGeofence', () => {
  it('should return geofence id on successful update', async () => {
    fetchMock.mockResolvedValueOnce({ id: 'geo_upd', error: '' });

    const result = await updateGeofence({
      geofence_id: 'geo_upd',
      name: 'New Name',
    });

    expect(isError(result)).toBe(false);
    expect(result).toBe('geo_upd');
  });

  it('should send name and keywords in payload', async () => {
    fetchMock.mockResolvedValueOnce({ id: 'geo_k', error: '' });

    await updateGeofence({
      geofence_id: 'geo_k',
      name: 'Updated',
      keywords: ['tag1', 'tag2'],
    });

    expect(fetchMock).toHaveBeenCalledWith(API_ENDPOINTS.GEOFENCE.UPDATE_AREA, {
      p_id: 'geo_k',
      p_name: 'Updated',
      p_keywords: ['tag1', 'tag2'],
    });
  });

  it('should handle update with only name (no keywords)', async () => {
    fetchMock.mockResolvedValueOnce({ id: 'geo_n', error: '' });

    await updateGeofence({ geofence_id: 'geo_n', name: 'Only Name' });

    const payload = fetchMock.mock.calls[0][1];
    expect(payload.p_name).toBe('Only Name');
    expect(payload.p_keywords).toBeUndefined();
  });

  it('should return wrapped error when API returns ErrorResponse', async () => {
    fetchMock.mockResolvedValueOnce({ error: 'Not found', status_code: 404 });

    const result = await updateGeofence({
      geofence_id: 'missing',
      name: 'X',
    });

    expect(isError(result)).toBe(true);
    expect((result as ErrorResponse).error).toBe('Failed to update geofence missing: Not found');
    expect((result as ErrorResponse).status_code).toBe(404);
  });

  it('should return error when response has non-empty error field', async () => {
    fetchMock.mockResolvedValueOnce({
      id: 'geo_err',
      error: 'Name already exists',
    });

    const result = await updateGeofence({
      geofence_id: 'geo_err',
      name: 'Duplicate',
    });

    expect(isError(result)).toBe(true);
    expect((result as ErrorResponse).error).toBe('Failed to update geofence geo_err: Name already exists');
    expect((result as ErrorResponse).status_code).toBe(500);
  });

  it('should return error when response error describes validation failure', async () => {
    fetchMock.mockResolvedValueOnce({
      id: 'geo_v',
      error: 'Validation failed: name too long',
    });

    const result = await updateGeofence({
      geofence_id: 'geo_v',
      name: 'A'.repeat(1000),
    });

    expect(isError(result)).toBe(true);
    expect((result as ErrorResponse).error).toContain('Validation failed');
  });

  it('should use "unknown" in error message when geofence_id is falsy', async () => {
    fetchMock.mockResolvedValueOnce({ error: 'Bad request', status_code: 400 });

    const result = await updateGeofence({
      geofence_id: '',
      name: 'X',
    });

    expect(isError(result)).toBe(true);
    expect((result as ErrorResponse).error).toContain('unknown');
  });
});

// ===================================================================
// deleteGeofence
// ===================================================================

describe('deleteGeofence', () => {
  it('should return success message on deletion', async () => {
    fetchMock.mockResolvedValueOnce({ ok: true });

    const result = await deleteGeofence({ geofence_ids: ['del_1'] });

    expect(isError(result)).toBe(false);
    expect(result).toEqual({ success: true, message: 'Geofences deleted successfully' });
  });

  it('should send geofence IDs in payload', async () => {
    fetchMock.mockResolvedValueOnce({});

    await deleteGeofence({ geofence_ids: ['a', 'b', 'c'] });

    expect(fetchMock).toHaveBeenCalledWith(API_ENDPOINTS.GEOFENCE.DELETE_AREAS, {
      geofence_ids: ['a', 'b', 'c'],
    });
  });

  it('should return wrapped error when API returns ErrorResponse', async () => {
    fetchMock.mockResolvedValueOnce({ error: 'Cannot delete', status_code: 400 });

    const result = await deleteGeofence({ geofence_ids: ['del_1'] });

    expect(isError(result)).toBe(true);
    expect((result as ErrorResponse).error).toBe('Failed to delete geofences: Cannot delete');
    expect((result as ErrorResponse).status_code).toBe(400);
  });

  it('should delete a single geofence', async () => {
    fetchMock.mockResolvedValueOnce({});

    const result = await deleteGeofence({ geofence_ids: ['single'] });

    expect(isError(result)).toBe(false);
    expect((result as any).success).toBe(true);
  });
});

// ===================================================================
// checkPointsInGeofences
// ===================================================================

describe('checkPointsInGeofences', () => {
  const sampleCheckResult = [
    {
      geofence_id: 'g1',
      locations: [{ inside: true, coordinates: [2.35, 48.85] as [number, number] }],
    },
  ];

  it('should return check results for a single point with coordinates', async () => {
    coordinateMock.mockResolvedValueOnce([2.35, 48.85]);
    fetchMock.mockResolvedValueOnce({ checked_geofences: sampleCheckResult });

    const result = await checkPointsInGeofences({
      geofence_ids: ['g1'],
      points: [{ coordinates: { longitude: 2.35, latitude: 48.85 } }],
    });

    expect(isError(result)).toBe(false);
    expect(result).toEqual(sampleCheckResult);
  });

  it('should check multiple points', async () => {
    coordinateMock.mockResolvedValueOnce([2.35, 48.85]).mockResolvedValueOnce([2.36, 48.86]);

    const multiResult = [
      {
        geofence_id: 'g1',
        locations: [
          { inside: true, coordinates: [2.35, 48.85] as [number, number] },
          { inside: false, coordinates: [2.36, 48.86] as [number, number], distance_m: 200 },
        ],
      },
    ];
    fetchMock.mockResolvedValueOnce({ checked_geofences: multiResult });

    const result = await checkPointsInGeofences({
      geofence_ids: ['g1'],
      points: [
        { coordinates: { longitude: 2.35, latitude: 48.85 } },
        { coordinates: { longitude: 2.36, latitude: 48.86 } },
      ],
    });

    expect(isError(result)).toBe(false);
    expect(result).toEqual(multiResult);
  });

  it('should check multiple geofence IDs', async () => {
    coordinateMock.mockResolvedValueOnce([2.35, 48.85]);
    fetchMock.mockResolvedValueOnce({
      checked_geofences: [
        { geofence_id: 'g1', locations: [{ inside: true, coordinates: [2.35, 48.85] }] },
        { geofence_id: 'g2', locations: [{ inside: false, coordinates: [2.35, 48.85] }] },
      ],
    });

    const result = await checkPointsInGeofences({
      geofence_ids: ['g1', 'g2'],
      points: [{ coordinates: { longitude: 2.35, latitude: 48.85 } }],
    });

    expect(isError(result)).toBe(false);
    expect((result as any).length).toBe(2);
  });

  it('should send correct payload to API', async () => {
    coordinateMock.mockResolvedValueOnce([1.0, 2.0]).mockResolvedValueOnce([3.0, 4.0]);
    fetchMock.mockResolvedValueOnce({
      checked_geofences: [{ geofence_id: 'x', locations: [{ inside: true, coordinates: [1, 2] }] }],
    });

    await checkPointsInGeofences({
      geofence_ids: ['x', 'y'],
      points: [{ coordinates: { longitude: 1, latitude: 2 } }, { coordinates: { longitude: 3, latitude: 4 } }],
    });

    expect(fetchMock).toHaveBeenCalledWith(API_ENDPOINTS.GEOFENCE.CHECK_CONTAIN_LOCATION, {
      p_geofence_ids: ['x', 'y'],
      p_locations: [
        [1.0, 2.0],
        [3.0, 4.0],
      ],
    });
  });

  it('should return error when coordinate resolution fails for a point', async () => {
    coordinateMock.mockResolvedValueOnce({
      error: 'Location not found',
      status_code: 404,
    });

    const result = await checkPointsInGeofences({
      geofence_ids: ['g1'],
      points: [
        {
          location: {
            text: 'Nonexistent',
            target: 'cities' as const,
            reference_location: { location_text: 'Nowhere' },
            limit: 1,
            locale: 'en',
          },
        },
      ],
    });

    expect(isError(result)).toBe(true);
    expect((result as ErrorResponse).error).toContain('Unable to resolve location for geofence point check');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should stop on first failed coordinate in multi-point check', async () => {
    coordinateMock.mockResolvedValueOnce([2.35, 48.85]).mockResolvedValueOnce({ error: 'Bad point', status_code: 400 });

    const result = await checkPointsInGeofences({
      geofence_ids: ['g1'],
      points: [
        { coordinates: { longitude: 2.35, latitude: 48.85 } },
        { coordinates: { longitude: 999, latitude: 999 } },
      ],
    });

    expect(isError(result)).toBe(true);
    expect((result as ErrorResponse).error).toContain('Unable to resolve location for geofence point check');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should return wrapped error when API returns ErrorResponse', async () => {
    coordinateMock.mockResolvedValueOnce([2.35, 48.85]);
    fetchMock.mockResolvedValueOnce({ error: 'Service down', status_code: 503 });

    const result = await checkPointsInGeofences({
      geofence_ids: ['g1'],
      points: [{ coordinates: { longitude: 2.35, latitude: 48.85 } }],
    });

    expect(isError(result)).toBe(true);
    expect((result as ErrorResponse).error).toBe('Failed to check points in geofences: Service down');
    expect((result as ErrorResponse).status_code).toBe(503);
  });

  it('should return error when checked_geofences is empty', async () => {
    coordinateMock.mockResolvedValueOnce([2.35, 48.85]);
    fetchMock.mockResolvedValueOnce({ checked_geofences: [] });

    const result = await checkPointsInGeofences({
      geofence_ids: ['g1'],
      points: [{ coordinates: { longitude: 2.35, latitude: 48.85 } }],
    });

    expect(isError(result)).toBe(true);
    expect((result as ErrorResponse).error).toBe('Invalid response format from geofence point check');
    expect((result as ErrorResponse).status_code).toBe(500);
  });

  it('should return error when checked_geofences is missing from response', async () => {
    coordinateMock.mockResolvedValueOnce([2.35, 48.85]);
    fetchMock.mockResolvedValueOnce({ data: {} });

    const result = await checkPointsInGeofences({
      geofence_ids: ['g1'],
      points: [{ coordinates: { longitude: 2.35, latitude: 48.85 } }],
    });

    expect(isError(result)).toBe(true);
    expect((result as ErrorResponse).error).toBe('Invalid response format from geofence point check');
  });

  it('should handle response with checked_geofences as undefined (via nullish coalescing)', async () => {
    coordinateMock.mockResolvedValueOnce([2.35, 48.85]);
    fetchMock.mockResolvedValueOnce({});

    const result = await checkPointsInGeofences({
      geofence_ids: ['g1'],
      points: [{ coordinates: { longitude: 2.35, latitude: 48.85 } }],
    });

    // checked_geofences is undefined → ?? [] → length === 0 → error
    expect(isError(result)).toBe(true);
    expect((result as ErrorResponse).error).toBe('Invalid response format from geofence point check');
  });
});
