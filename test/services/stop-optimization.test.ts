/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { orderStopsViaVRPOptimization } from '../../src/services/stop-optimization.js';
import * as requests from '../../src/utils/requests.js';
import type { WaypointResponse } from '../../src/schemas/waypoints-parameters.js';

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
        coordinates: [2.3522, 48.8566],
        distance: 0,
      },
      {
        name: 'La Défense',
        description: 'End point',
        coordinates: [2.2945, 48.8584],
        distance: 8000,
      },
    ];

    mockFoundPOIs = [
      {
        name: 'Restaurant Le Jardin',
        description: 'French cuisine',
        coordinates: [2.33, 48.86],
        distance: 2000,
      },
      {
        name: 'Shell Gas Station',
        description: 'Fuel station',
        coordinates: [2.31, 48.865],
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
      status_code: 503,
    });

    const result = await orderStopsViaVRPOptimization(mockFoundPOIs, mockFixedWaypoints);

    expect(result).toBeDefined();
    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('VRP service unavailable');
    expect((result as any).status_code).toBe(503);
  });

  it('should report a cancelled optimization instead of fetching a solution', async () => {
    const cancelledStatus = { ...mockStatusResponse, status: 3, message: 'Cancelled by the user' };

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    vi.spyOn(requests, 'fetchGetApiResponse')
      .mockResolvedValueOnce(cancelledStatus)
      .mockResolvedValueOnce(mockSolutionResponse);

    const result = await orderStopsViaVRPOptimization(mockFoundPOIs, mockFixedWaypoints);

    expect(result).toEqual({ error: 'VRP optimization was cancelled: Cancelled by the user', status_code: 502 });
    expect(requests.fetchGetApiResponse).toHaveBeenCalledTimes(1);
  });

  it('should report a failed optimization (status 2 with failed: true) instead of fetching a solution', async () => {
    const failedStatus = { ...mockStatusResponse, status: 2, failed: true, message: 'No solution found' };

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue({ ...failedStatus } as any);
    vi.spyOn(requests, 'fetchGetApiResponse').mockResolvedValueOnce(mockSolutionResponse);

    const result = await orderStopsViaVRPOptimization(mockFoundPOIs, mockFixedWaypoints);

    expect(result).toEqual({ error: 'VRP optimization failed: No solution found', status_code: 502 });
    expect(requests.fetchGetApiResponse).not.toHaveBeenCalled();
  });

  it('should report a failure without a message', async () => {
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue({
      ...mockStatusResponse,
      status: 2,
      failed: true,
      message: '',
    } as any);

    const result = await orderStopsViaVRPOptimization(mockFoundPOIs, mockFixedWaypoints);

    expect(result).toEqual({ error: 'VRP optimization failed', status_code: 502 });
  });

  it('should handle empty solution routes', async () => {
    const emptySolution = { routes: [] };

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    vi.spyOn(requests, 'fetchGetApiResponse')
      .mockResolvedValueOnce(mockStatusResponse)
      .mockResolvedValueOnce(emptySolution);

    const result = await orderStopsViaVRPOptimization(mockFoundPOIs, mockFixedWaypoints);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('Unable to optimize stops along the route.');
    expect((result as any).status_code).toBe(500);
  });

  it('should include intermediate waypoints in optimization', async () => {
    const waypointsWithIntermediate: WaypointResponse[] = [
      ...mockFixedWaypoints.slice(0, 1),
      {
        name: 'Intermediate Stop',
        description: 'Mandatory waypoint',
        coordinates: [2.32, 48.862],
        distance: 3000,
      },
      ...mockFixedWaypoints.slice(1),
    ];

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    vi.spyOn(requests, 'fetchGetApiResponse')
      .mockResolvedValueOnce(mockStatusResponse)
      .mockResolvedValueOnce(mockSolutionResponse);

    const pois = [...mockFoundPOIs];
    const result = await orderStopsViaVRPOptimization(pois, waypointsWithIntermediate);

    expect(requests.fetchApiResponse).toHaveBeenCalled();
    // The intermediate waypoint becomes an order without being appended to the caller's array.
    expect(pois).toEqual(mockFoundPOIs);
    if (!('error' in result)) {
      expect(result.length).toBeGreaterThan(0);
    }
  });

  it('should preserve POI metadata in optimized results and handle empty description', async () => {
    // Add a POI with empty description to test line 170
    const poisWithEmptyDesc: WaypointResponse[] = [
      ...mockFoundPOIs,
      {
        name: 'POI Without Description',
        description: '', // Empty description
        coordinates: [2.34, 48.858],
        distance: 1500,
      },
    ];

    const solutionWithEmptyDesc = {
      routes: [
        {
          orders: [
            {
              alias: 'Shell Gas Station',
              location: [48.865, 2.31],
              customData: '1',
            },
            {
              alias: 'POI Without Description',
              location: [48.858, 2.34],
              customData: '2',
            },
          ],
        },
      ],
    };

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    vi.spyOn(requests, 'fetchGetApiResponse')
      .mockResolvedValueOnce(mockStatusResponse)
      .mockResolvedValueOnce(solutionWithEmptyDesc);

    const result = await orderStopsViaVRPOptimization(poisWithEmptyDesc, mockFixedWaypoints);

    if (!('error' in result) && result.length > 0) {
      expect(result[0].name).toBeDefined();
      expect(result[0].description).toBeDefined();
      // Find the POI with empty description and verify it defaults to empty string
      const poiWithEmptyDesc = result.find((poi) => poi.name === 'POI Without Description');
      expect(poiWithEmptyDesc).toBeDefined();
      if (poiWithEmptyDesc) {
        expect(poiWithEmptyDesc.description).toBe('');
      }
    }
  });

  it('should handle status polling errors', async () => {
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    vi.spyOn(requests, 'fetchGetApiResponse').mockResolvedValue({
      error: 'Status service unavailable',
      status_code: 503,
    });

    const result = await orderStopsViaVRPOptimization(mockFoundPOIs, mockFixedWaypoints);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('Status service unavailable');
    expect((result as any).status_code).toBe(503);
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
        coordinates: [2.34, 48.858],
        distance: 1500,
      },
      {
        name: 'Supermarket',
        description: 'Shopping',
        coordinates: [2.29, 48.867],
        distance: 6000,
      },
    ];

    const multipleSolution = {
      routes: [
        {
          orders: multiplePOIs.map((poi, idx) => ({
            alias: poi.name,
            location: [poi.coordinates[1], poi.coordinates[0]],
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

  it('should handle empty routes in optimization result', async () => {
    const emptyRoutesResponse = { routes: [] };

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    vi.spyOn(requests, 'fetchGetApiResponse')
      .mockResolvedValueOnce(mockStatusResponse)
      .mockResolvedValueOnce(emptyRoutesResponse);

    const result = await orderStopsViaVRPOptimization(mockFoundPOIs, mockFixedWaypoints);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('Unable to optimize stops along the route.');
    expect((result as any).status_code).toBe(500);
  });

  it('should handle null routes in optimization result', async () => {
    const nullRoutesResponse = { routes: null };

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    vi.spyOn(requests, 'fetchGetApiResponse')
      .mockResolvedValueOnce(mockStatusResponse)
      .mockResolvedValueOnce(nullRoutesResponse);

    const result = await orderStopsViaVRPOptimization(mockFoundPOIs, mockFixedWaypoints);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('Unable to optimize stops along the route.');
    expect((result as any).status_code).toBe(500);
  });

  it('should handle missing routes property', async () => {
    const noRoutesResponse = {};

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    vi.spyOn(requests, 'fetchGetApiResponse')
      .mockResolvedValueOnce(mockStatusResponse)
      .mockResolvedValueOnce(noRoutesResponse);

    const result = await orderStopsViaVRPOptimization(mockFoundPOIs, mockFixedWaypoints);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('Unable to optimize stops along the route.');
    expect((result as any).status_code).toBe(500);
  });

  it('should handle error when retrieving optimization solution', async () => {
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    vi.spyOn(requests, 'fetchGetApiResponse').mockResolvedValueOnce(mockStatusResponse).mockResolvedValueOnce({
      error: 'Solution not found',
      status_code: 404,
    });

    const result = await orderStopsViaVRPOptimization(mockFoundPOIs, mockFixedWaypoints);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('Failed to retrieve optimization solution');
    expect((result as any).error).toContain('Solution not found');
    expect((result as any).status_code).toBe(404);
  });

  it('should handle optimization timeout after 30 seconds', async () => {
    // Mock status that never completes (status = 0, neither 2 nor 3)
    const pendingStatus = {
      id: 12345,
      solutionId: 67890,
      status: 0, // Still pending
      message: 'Optimization in progress',
      creationTimestamp: 1733328000,
    };

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    // Always return pending status to trigger timeout
    vi.spyOn(requests, 'fetchGetApiResponse').mockResolvedValue(pendingStatus);

    // Use fake timers to speed up the test
    vi.useFakeTimers();

    const resultPromise = orderStopsViaVRPOptimization(mockFoundPOIs, mockFixedWaypoints);

    // Fast-forward time to trigger 60 attempts (60 * 500ms = 30 seconds)
    for (let i = 0; i < 60; i++) {
      await vi.advanceTimersByTimeAsync(500);
    }

    const result = await resultPromise;

    expect(result).toHaveProperty('error');
    expect((result as any).error).toBe('VRP optimization request timed out: Timeout');
    expect((result as any).status_code).toBe(504);

    vi.useRealTimers();
  });

  it('should preserve customData when transforming optimized results', async () => {
    const poisWithCustomData: WaypointResponse[] = [
      {
        name: 'POI 1',
        coordinates: [2.33, 48.86],
        distance: 2000,
        address: { city: 'Paris', country: 'France' },
        contact: { Phone: ['123456789'] },
        native_name: 'Native 1',
      },
      {
        name: 'POI 2',
        coordinates: [2.31, 48.865],
        distance: 4500,
        // Missing optional fields
      },
    ];

    const solutionWithCustomData = {
      routes: [
        {
          orders: [
            {
              alias: 'POI 1',
              location: [48.86, 2.33],
              customData: '0', // Index 0 in poisWithCustomData
            },
            {
              alias: 'POI 2',
              location: [48.865, 2.31],
              customData: '1', // Index 1 in poisWithCustomData
            },
          ],
        },
      ],
    };

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockOptimizationResponse);
    vi.spyOn(requests, 'fetchGetApiResponse')
      .mockResolvedValueOnce(mockStatusResponse)
      .mockResolvedValueOnce(solutionWithCustomData);

    const result = await orderStopsViaVRPOptimization(poisWithCustomData, mockFixedWaypoints);

    if (!('error' in result)) {
      expect(Array.isArray(result)).toBe(true);
      expect(result).toHaveLength(2);
      expect(result[0].address).toEqual({ city: 'Paris', country: 'France' });
      expect(result[0].contact).toEqual({ Phone: ['123456789'] });
      expect(result[0].native_name).toBe('Native 1');
      expect(result[0].description).toBe('');
      expect(result[0].name).toBe('POI 1');

      expect(result[1].address).toBeUndefined();
      expect(result[1].contact).toBeUndefined();
      expect(result[1].description).toBe('');
      expect(result[1].name).toBe('POI 2');
      expect(result[1].native_name).toBe('');
    } else {
      throw new Error(`Expected successful optimization but got error: ${(result as any).error}`);
    }
  });
});
