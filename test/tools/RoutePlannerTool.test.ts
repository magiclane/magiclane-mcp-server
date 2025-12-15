/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RoutePlannerTool } from '../../src/tools/RoutePlannerTool.js';
import * as routing from '../../src/services/routing.js';

vi.mock('../../src/services/routing.js');

describe('RoutePlannerTool', () => {
  let tool: RoutePlannerTool;

  beforeEach(() => {
    tool = new RoutePlannerTool();
    vi.clearAllMocks();
  });

  it('should have correct metadata', () => {
    expect(tool.name).toBe('magiclane-route_planner');
    expect(tool.description).toContain('route');
    expect(tool.schema).toBeDefined();
  });

  describe('execute', () => {
    it('should return route details on success', async () => {
      const mockRouteData = {
        distance: 1234.5,
        time: 678.9,
        waypoints: [],
        instructions: [],
      };
      vi.mocked(routing.getRoutingDetails).mockResolvedValue(mockRouteData);

      const result = await (tool as any).execute({
        origin: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
        destination: { coordinates: { longitude: 2.2945, latitude: 48.8584 } },
        transport: 'car',
        type: 'fastest',
      });

      expect(result.content[0].type).toBe('text');
      const data = JSON.parse(result.content[0].text);
      expect(data).toEqual(mockRouteData);
    });

    it('should handle error responses', async () => {
      vi.mocked(routing.getRoutingDetails).mockResolvedValue({
        error: 'Route calculation failed',
      } as any);

      const result = await (tool as any).execute({
        origin: { coordinates: { longitude: 0, latitude: 0 } },
        destination: { coordinates: { longitude: 1, latitude: 1 } },
        transport: 'car',
        type: 'fastest',
      });

      expect(result.content[0].text).toContain('Route calculation failed');
    });

    it('should propagate service errors', async () => {
      vi.mocked(routing.getRoutingDetails).mockRejectedValue(new Error('Network error'));

      await expect(
        (tool as any).execute({
          origin: { coordinates: { longitude: 0, latitude: 0 } },
          destination: { coordinates: { longitude: 1, latitude: 1 } },
          transport: 'car',
          type: 'fastest',
        })
      ).rejects.toThrow('Network error');
    });
  });
});
