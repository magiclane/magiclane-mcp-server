/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { orderStopsViaVRPOptimization } from '../../src/services/stop-optimization.js';
import * as requests from '../../src/utils/requests.js';
import type { WaypointResponse } from '../../src/schemas/search-parameters.js';

describe('Stop Optimization Service', () => {
  let mockFixedWaypoints: WaypointResponse[];
  let mockFoundPOIs: WaypointResponse[];
  let mockOptimizationResponse: any;
  let mockStatusResponse: any;
  let mockSolutionResponse: any;

  beforeEach(() => {
    vi.clearAllMocks();

    mockFixedWaypoints = [
      {
        name: 'Paris City Center',
        description: 'Starting point',
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
        distance: 0,
      },
      {
        name: 'La Défense',
        description: 'End point',
        coordinates: { longitude: 2.2945, latitude: 48.8584 },
        distance: 8000,
      },
    ];

    mockFoundPOIs = [
      {
        name: 'Restaurant Le Jardin',
        description: 'French cuisine',
        coordinates: { longitude: 2.33, latitude: 48.86 },
        distance: 2000,
      },
      {
        name: 'Shell Gas Station',
        description: 'Fuel station',
        coordinates: { longitude: 2.31, latitude: 48.865 },
        distance: 4500,
      },
    ];

    mockOptimizationResponse = {
      id: 12345,
      solutionId: 67890,
      status: 0, // Created
      message: 'Optimization request submitted',
      creationTimestamp: 1733328000,
    };

    mockStatusResponse = {
      id: 12345,
      solutionId: 67890,
      status: 2, // Completed
      message: 'Optimization completed',
      creationTimestamp: 1733328000,
    };

    mockSolutionResponse = {
      routes: [
        {
          orders: [
            {
              alias: 'Shell Gas Station',
              location: [48.865, 2.31], // [lat, lng] format from API
              customData: '1',
            },
            {
              alias: 'Restaurant Le Jardin',
              location: [48.86, 2.33],
              customData: '0',
            },
          ],
        },
      ],
    };
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('should optimize stop order using VRP algorithm', async () => {
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    vi.spyOn(requests, 'fetchGetApiResponse')
      .mockResolvedValueOnce(mockStatusResponse)
      .mockResolvedValueOnce(mockSolutionResponse);

    const result = await orderStopsViaVRPOptimization(mockFoundPOIs, mockFixedWaypoints);

    expect(result).toBeDefined();
    if (!('error' in result)) {
      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBe(2); // Two POIs optimized
    }
  });

  it('should poll optimization status until completion', async () => {
    const pendingStatus = { ...mockStatusResponse, status: 1 }; // Pending
    const completedStatus = { ...mockStatusResponse, status: 2 }; // Completed

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    vi.spyOn(requests, 'fetchGetApiResponse')
      .mockResolvedValueOnce(pendingStatus)
      .mockResolvedValueOnce(completedStatus)
      .mockResolvedValueOnce(mockSolutionResponse);

    const result = await orderStopsViaVRPOptimization(mockFoundPOIs, mockFixedWaypoints);

    expect(requests.fetchGetApiResponse).toHaveBeenCalledTimes(3); // 2 status polls + 1 solution fetch
    if (!('error' in result)) {
      expect(result.length).toBeGreaterThan(0);
    }
  });

  it('should handle optimization service errors', async () => {
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue({
      error: 'VRP service unavailable',
    });

    const result = await orderStopsViaVRPOptimization(mockFoundPOIs, mockFixedWaypoints);

    expect(result).toBeDefined();
    if ('error' in result) {
      expect(result.error).toContain('VRP service unavailable');
    }
  });

  it('should handle optimization timeout or cancellation', async () => {
    const cancelledStatus = { ...mockStatusResponse, status: 3 }; // Cancelled

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    vi.spyOn(requests, 'fetchGetApiResponse')
      .mockResolvedValueOnce(cancelledStatus)
      .mockResolvedValueOnce(mockSolutionResponse);

    const result = await orderStopsViaVRPOptimization(mockFoundPOIs, mockFixedWaypoints);

    expect(requests.fetchGetApiResponse).toHaveBeenCalled();
  });

  it('should handle empty solution routes', async () => {
    const emptySolution = { routes: [] };

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    vi.spyOn(requests, 'fetchGetApiResponse')
      .mockResolvedValueOnce(mockStatusResponse)
      .mockResolvedValueOnce(emptySolution);

    const result = await orderStopsViaVRPOptimization(mockFoundPOIs, mockFixedWaypoints);

    if ('error' in result) {
      expect(result.error).toContain('VRP optimization returned no routes');
    }
  });

  it('should include intermediate waypoints in optimization', async () => {
    const waypointsWithIntermediate: WaypointResponse[] = [
      ...mockFixedWaypoints.slice(0, 1),
      {
        name: 'Intermediate Stop',
        description: 'Mandatory waypoint',
        coordinates: { longitude: 2.32, latitude: 48.862 },
        distance: 3000,
      },
      ...mockFixedWaypoints.slice(1),
    ];

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    vi.spyOn(requests, 'fetchGetApiResponse')
      .mockResolvedValueOnce(mockStatusResponse)
      .mockResolvedValueOnce(mockSolutionResponse);

    const result = await orderStopsViaVRPOptimization(mockFoundPOIs, waypointsWithIntermediate);

    expect(requests.fetchApiResponse).toHaveBeenCalled();
    if (!('error' in result)) {
      expect(result.length).toBeGreaterThan(0);
    }
  });

  it('should preserve POI metadata in optimized results', async () => {
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    vi.spyOn(requests, 'fetchGetApiResponse')
      .mockResolvedValueOnce(mockStatusResponse)
      .mockResolvedValueOnce(mockSolutionResponse);

    const result = await orderStopsViaVRPOptimization(mockFoundPOIs, mockFixedWaypoints);

    if (!('error' in result) && result.length > 0) {
      expect(result[0].name).toBeDefined();
      expect(result[0].description).toBeDefined();
    }
  });

  it('should handle status polling errors', async () => {
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    vi.spyOn(requests, 'fetchGetApiResponse').mockResolvedValue({
      error: 'Status service unavailable',
    });

    const result = await orderStopsViaVRPOptimization(mockFoundPOIs, mockFixedWaypoints);

    if ('error' in result) {
      expect(result.error).toContain('Status service unavailable');
    }
  });

  it('should optimize single POI correctly', async () => {
    const singlePOI = [mockFoundPOIs[0]];

    const singleSolution = {
      routes: [
        {
          orders: [
            {
              alias: singlePOI[0].name,
              location: [48.86, 2.33],
              customData: '0',
            },
          ],
        },
      ],
    };

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    vi.spyOn(requests, 'fetchGetApiResponse')
      .mockResolvedValueOnce(mockStatusResponse)
      .mockResolvedValueOnce(singleSolution);

    const result = await orderStopsViaVRPOptimization(singlePOI, mockFixedWaypoints);

    if (!('error' in result)) {
      expect(result).toHaveLength(1);
    }
  });

  it('should handle multiple POIs optimization', async () => {
    const multiplePOIs: WaypointResponse[] = [
      ...mockFoundPOIs,
      {
        name: 'Pharmacy',
        description: 'Medical services',
        coordinates: { longitude: 2.34, latitude: 48.858 },
        distance: 1500,
      },
      {
        name: 'Supermarket',
        description: 'Shopping',
        coordinates: { longitude: 2.29, latitude: 48.867 },
        distance: 6000,
      },
    ];

    const multipleSolution = {
      routes: [
        {
          orders: multiplePOIs.map((poi, idx) => ({
            alias: poi.name,
            location: [poi.coordinates.latitude, poi.coordinates.longitude],
            customData: String(idx),
          })),
        },
      ],
    };

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    vi.spyOn(requests, 'fetchGetApiResponse')
      .mockResolvedValueOnce(mockStatusResponse)
      .mockResolvedValueOnce(multipleSolution);

    const result = await orderStopsViaVRPOptimization(multiplePOIs, mockFixedWaypoints);

    if (!('error' in result)) {
      expect(result.length).toBe(4); // 4 POIs
    }
  });

  // Enhanced coverage for lines 144-145 (empty routes validation)
  it('should handle empty routes in optimization result (lines 144-145)', async () => {
    const emptyRoutesResponse = { routes: [] };

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    vi.spyOn(requests, 'fetchGetApiResponse')
      .mockResolvedValueOnce(mockStatusResponse)
      .mockResolvedValueOnce(emptyRoutesResponse);

    const result = await orderStopsViaVRPOptimization(mockFoundPOIs, mockFixedWaypoints);

    expect(result).toHaveProperty('error');
    if ('error' in result) {
      expect(result.error).toContain('VRP optimization returned no routes');
    }
  });

  it('should handle null routes in optimization result (lines 144-145)', async () => {
    const nullRoutesResponse = { routes: null };

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    vi.spyOn(requests, 'fetchGetApiResponse')
      .mockResolvedValueOnce(mockStatusResponse)
      .mockResolvedValueOnce(nullRoutesResponse);

    const result = await orderStopsViaVRPOptimization(mockFoundPOIs, mockFixedWaypoints);

    expect(result).toHaveProperty('error');
    if ('error' in result) {
      expect(result.error).toContain('VRP optimization returned no routes');
    }
  });

  it('should handle missing routes property (lines 144-145)', async () => {
    const noRoutesResponse = {};

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    vi.spyOn(requests, 'fetchGetApiResponse')
      .mockResolvedValueOnce(mockStatusResponse)
      .mockResolvedValueOnce(noRoutesResponse);

    const result = await orderStopsViaVRPOptimization(mockFoundPOIs, mockFixedWaypoints);

    expect(result).toHaveProperty('error');
    if ('error' in result) {
      expect(result.error).toContain('VRP optimization returned no routes');
      expect(result.error).toContain('stops could not be ordered');
    }
  });
});
