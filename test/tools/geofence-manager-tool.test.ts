/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GeofenceManagerTool } from '../../src/tools/geofence-manager-tool.js';
import * as geofenceService from '../../src/services/geofence.js';

// Mock the geofence service
vi.mock('../../src/services/geofence.js');

describe('GeofenceManagerTool', () => {
  let tool: GeofenceManagerTool;

  beforeEach(() => {
    tool = new GeofenceManagerTool();
    vi.clearAllMocks();
  });

  describe('create operation', () => {
    it('should create geofences successfully', async () => {
      const mockIds = ['geo_123', 'geo_456'];
      vi.mocked(geofenceService.createGeofence).mockResolvedValue(mockIds);

      const input = {
        operation: 'create' as const,
        parameters: {
          geofences: [
            {
              id: 'geo_123',
              name: 'Test Zone',
              geojson_type: 'circle' as const,
              geojson_area: {
                circle: {
                  center: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
                  radius: 1000,
                },
              },
            },
          ],
        },
      };

      const result = await (tool as any).run(input);

      expect(result.content[0].type).toBe('text');
      const response = JSON.parse(result.content[0].text);
      expect(response.success).toBe(true);
      expect(response.geofence_ids).toEqual(mockIds);
    });

    it('should handle validation errors for create', async () => {
      const input = {
        operation: 'create' as const,
        parameters: {
          geofences: [
            {
              name: 'Test',
              geojson_type: 'circle' as const,
              geojson_area: {
                // Missing required circle area
              },
            },
          ],
        },
      };

      const result = await (tool as any).run(input);

      expect(result.content[0].type).toBe('text');
      const response = JSON.parse(result.content[0].text);
      expect(response.error).toBeDefined();
      expect(response.error).toContain('Invalid parameters for create');
      expect(response.details).toBeDefined();
    });

    it('should handle service errors for create', async () => {
      vi.mocked(geofenceService.createGeofence).mockResolvedValue({
        error: 'API error',
        status_code: 500,
      });

      const input = {
        operation: 'create' as const,
        parameters: {
          geofences: [
            {
              name: 'Test',
              geojson_type: 'circle' as const,
              geojson_area: {
                circle: {
                  center: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
                  radius: 1000,
                },
              },
            },
          ],
        },
      };

      const result = await (tool as any).run(input);

      expect(result.content[0].type).toBe('text');
      const response = JSON.parse(result.content[0].text);
      expect(response.error).toBeDefined();
    });
  });

  describe('list operation', () => {
    it('should list geofences successfully', async () => {
      const mockFeatures = [
        {
          type: 'Feature',
          id: 'geo_123',
          properties: { name: 'Test Zone' },
          geometry: { type: 'Polygon', coordinates: [] },
        },
      ];
      vi.mocked(geofenceService.searchGeofences).mockResolvedValue({ geofences: mockFeatures } as any);

      const input = {
        operation: 'read' as const,
        parameters: {
          geofence_ids: ['geo_123'],
        },
      };

      const result = await (tool as any).run(input);

      expect(result.content[0].type).toBe('text');
      const response = JSON.parse(result.content[0].text);
      expect(response.success).toBe(true);
      expect(response.count).toBe(1);
    });

    it('should handle validation errors for list', async () => {
      const input = {
        operation: 'read' as const,
        parameters: {
          geofence_ids: [], // Invalid: empty array
        },
      };

      const result = await (tool as any).run(input);

      expect(result.content[0].type).toBe('text');
      const response = JSON.parse(result.content[0].text);
      expect(response.error).toBeDefined();
      expect(response.error).toContain('Invalid parameters');
    });

    it('should handle service errors for list', async () => {
      vi.mocked(geofenceService.searchGeofences).mockResolvedValue({
        error: 'Geofence not found',
        status_code: 404,
      });

      const input = {
        operation: 'read' as const,
        parameters: {
          geofence_ids: ['nonexistent'],
        },
      };

      const result = await (tool as any).run(input);

      expect(result.content[0].type).toBe('text');
      const response = JSON.parse(result.content[0].text);
      expect(response.error).toBeDefined();
    });
  });

  describe('get operation', () => {
    it('should get geofences in box successfully', async () => {
      const mockGeofences = [
        {
          id: 'geo_123',
          name: 'Test Zone',
          type: 'Feature',
          geometry: { type: 'Polygon', coordinates: [] },
        },
      ];
      vi.mocked(geofenceService.searchGeofences).mockResolvedValue({
        geofences: mockGeofences,
        page: { page_no: 1, has_more: false },
      } as any);

      const input = {
        operation: 'read' as const,
        parameters: {
          geofence_ids: ['geo_123'],
          box_limited: {
            south: 48.8,
            west: 2.3,
            north: 48.9,
            east: 2.4,
          },
        },
      };

      const result = await (tool as any).run(input);

      expect(result.content[0].type).toBe('text');
      const response = JSON.parse(result.content[0].text);
      expect(response.success).toBe(true);
      expect(response.count).toBe(1);
    });

    it('should handle validation errors for get', async () => {
      const input = {
        operation: 'read' as const,
        parameters: {
          geofence_ids: ['geo_123'],
          box_limited: {
            south: 100, // Invalid: out of range
            west: 2.3,
            north: 48.9,
            east: 2.4,
          },
        },
      };

      const result = await (tool as any).run(input);

      expect(result.content[0].type).toBe('text');
      const response = JSON.parse(result.content[0].text);
      expect(response.error).toBeDefined();
      expect(response.error).toContain('Invalid parameters');
    });
  });

  describe('update operation', () => {
    it('should update geofence successfully', async () => {
      vi.mocked(geofenceService.updateGeofence).mockResolvedValue('geo_123');

      const input = {
        operation: 'update' as const,
        parameters: {
          geofence_id: 'geo_123',
          name: 'Updated Name',
        },
      };

      const result = await (tool as any).run(input);

      expect(result.content[0].type).toBe('text');
      const response = JSON.parse(result.content[0].text);
      expect(response.success).toBe(true);
      expect(response.geofence_id).toBe('geo_123');
    });

    it('should handle validation errors for update', async () => {
      const input = {
        operation: 'update' as const,
        parameters: {
          // Missing required 'id' field
          name: 'Updated Name',
        },
      };

      const result = await (tool as any).run(input);

      expect(result.content[0].type).toBe('text');
      const response = JSON.parse(result.content[0].text);
      expect(response.error).toBeDefined();
      expect(response.error).toContain('Invalid parameters');
    });

    it('should handle service errors for update', async () => {
      vi.mocked(geofenceService.updateGeofence).mockResolvedValue({
        error: 'Geofence not found',
        status_code: 404,
      });

      const input = {
        operation: 'update' as const,
        parameters: {
          geofence_id: 'geo_123',
          name: 'Updated Name',
        },
      };

      const result = await (tool as any).run(input);

      expect(result.content[0].type).toBe('text');
      const response = JSON.parse(result.content[0].text);
      expect(response.error).toBeDefined();
    });
  });

  describe('delete operation', () => {
    it('should delete geofences successfully', async () => {
      vi.mocked(geofenceService.deleteGeofence).mockResolvedValue({
        success: true,
        message: 'Deleted',
        deleted: ['geo_123', 'geo_456'],
      });

      const input = {
        operation: 'delete' as const,
        parameters: {
          geofence_ids: ['geo_123', 'geo_456'],
        },
      };

      const result = await (tool as any).run(input);

      expect(result.content[0].type).toBe('text');
      const response = JSON.parse(result.content[0].text);
      expect(response.success).toBe(true);
    });

    it('should handle validation errors for delete', async () => {
      const input = {
        operation: 'delete' as const,
        parameters: {
          geofence_ids: [], // Invalid: empty array
        },
      };

      const result = await (tool as any).run(input);

      expect(result.content[0].type).toBe('text');
      const response = JSON.parse(result.content[0].text);
      expect(response.error).toBeDefined();
      expect(response.error).toContain('Invalid parameters');
    });

    it('should handle service errors for delete', async () => {
      vi.mocked(geofenceService.deleteGeofence).mockResolvedValue({
        error: 'Failed to delete geofences',
        status_code: 500,
      });

      const input = {
        operation: 'delete' as const,
        parameters: {
          geofence_ids: ['geo_123'],
        },
      };

      const result = await (tool as any).run(input);

      expect(result.content[0].type).toBe('text');
      const response = JSON.parse(result.content[0].text);
      expect(response.error).toBeDefined();
    });
  });

  describe('check_point operation', () => {
    it('should check points successfully', async () => {
      const mockResult = [
        {
          geofence_id: 'geo_123',
          points: [{ inside: true, distance_m: 0 }],
        },
      ];
      vi.mocked(geofenceService.checkPointsInGeofences).mockResolvedValue(mockResult as any);

      const input = {
        operation: 'check_point' as const,
        parameters: {
          geofence_ids: ['geo_123'],
          points: [{ coordinates: { longitude: 2.3522, latitude: 48.8566 } }],
        },
      };

      const result = await (tool as any).run(input);

      expect(result.content[0].type).toBe('text');
      const response = JSON.parse(result.content[0].text);
      expect(response.success).toBe(true);
      expect(response.result).toEqual(mockResult);
    });

    it('should handle validation errors for check_point', async () => {
      const input = {
        operation: 'check_point' as const,
        parameters: {
          geofence_ids: ['geo_123'],
          // Missing required 'points' field
        },
      };

      const result = await (tool as any).run(input);

      expect(result.content[0].type).toBe('text');
      const response = JSON.parse(result.content[0].text);
      expect(response.error).toBeDefined();
      expect(response.error).toContain('Invalid parameters');
      expect(response.details).toBeDefined();
    });

    it('should handle service errors for check_point', async () => {
      vi.mocked(geofenceService.checkPointsInGeofences).mockResolvedValue({
        error: 'Failed to check points',
        status_code: 500,
      });

      const input = {
        operation: 'check_point' as const,
        parameters: {
          geofence_ids: ['geo_123'],
          points: [{ coordinates: { longitude: 2.3522, latitude: 48.8566 } }],
        },
      };

      const result = await (tool as any).run(input);

      expect(result.content[0].type).toBe('text');
      const response = JSON.parse(result.content[0].text);
      expect(response.error).toBeDefined();
    });
  });

  describe('unknown operation', () => {
    it('should handle unknown operation', async () => {
      const input = {
        operation: 'invalid_op' as any,
        parameters: {},
      };

      const result = await (tool as any).run(input);

      expect(result.content[0].type).toBe('text');
      const response = JSON.parse(result.content[0].text);
      expect(response.error).toBeDefined();
      expect(response.error).toContain('Unknown operation');
    });
  });

  describe('unknown IDs', () => {
    const run = async (operation: string, parameters: object): Promise<any> => {
      const result = await (tool as any).run({ operation, parameters });
      return JSON.parse(result.content[0].text);
    };

    it('read lists the asked IDs that were not returned', async () => {
      vi.mocked(geofenceService.searchGeofences).mockResolvedValue({ geofences: [{ id: 'zone-1' }] } as any);

      const some = await run('read', { geofence_ids: ['zone-1', 'zone-2', 'zone-3', 'zone-2'] });
      expect(some).toMatchObject({ count: 1, not_found: ['zone-2', 'zone-3'], message: 'Not found: zone-2, zone-3' });

      const all = await run('read', { geofence_ids: ['zone-1'] });
      expect(all).not.toHaveProperty('not_found');
      expect(all).not.toHaveProperty('message');

      // A search without IDs has nothing to miss.
      expect(await run('read', { keywords: ['premium'] })).not.toHaveProperty('not_found');
    });

    it('check_point lists the asked geofences that were not checked', async () => {
      vi.mocked(geofenceService.checkPointsInGeofences).mockResolvedValue([
        { geofence_id: 'zone-1', locations: [{ inside: true }] },
      ] as any);
      const points = [{ coordinates: { longitude: 2.35, latitude: 48.85 } }];

      expect(await run('check_point', { geofence_ids: ['zone-1', 'ghost'], points })).toMatchObject({
        not_found: ['ghost'],
        message: 'Location check completed. Not found: ghost',
      });
      const all = await run('check_point', { geofence_ids: ['zone-1'], points });
      expect(all.message).toBe('Location check completed');
      expect(all).not.toHaveProperty('not_found');
    });

    it('delete lists the asked IDs that were not deleted, when the API says what it deleted', async () => {
      vi.mocked(geofenceService.deleteGeofence).mockResolvedValue({
        success: true,
        message: 'Deleted 1 geofence(s): zone-1',
        deleted: ['zone-1'],
      });
      expect(await run('delete', { geofence_ids: ['zone-1', 'ghost'] })).toMatchObject({
        deleted_ids: ['zone-1'],
        not_found: ['ghost'],
        message: 'Deleted 1 geofence(s): zone-1. Not found: ghost',
      });

      vi.mocked(geofenceService.deleteGeofence).mockResolvedValue({
        success: true,
        message: 'Geofences deleted successfully',
        deleted: [],
      });
      const unknown = await run('delete', { geofence_ids: ['zone-1', 'ghost'] });
      expect(unknown.message).toBe('Geofences deleted successfully');
      expect(unknown).not.toHaveProperty('not_found');
    });
  });
});
