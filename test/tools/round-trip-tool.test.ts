/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RoundTripTool } from '../../src/tools/round-trip-tool.js';
import * as roundTrip from '../../src/services/round-trip.js';

vi.mock('../../src/services/round-trip.js');

describe('RoundTripTool', () => {
  let tool: RoundTripTool;

  beforeEach(() => {
    tool = new RoundTripTool();
    vi.clearAllMocks();
  });

  it('should have correct metadata', () => {
    expect(tool.name).toBe('round_trip');
    expect(tool.description).toContain('circular round-trip route');
    expect(tool.description).toContain('loop route');
    expect(tool.description).toContain('NOT a one-way route');
    expect(tool.inputSchema).toBeDefined();
    expect(tool.annotations).toBeDefined();
    expect(tool.annotations.title).toBe('Round Trip');
  });

  describe('run', () => {
    it('should return round trip details on success', async () => {
      const mockRoundTripData = {
        distance: 50000,
        time: 3600,
        waypoints: [
          { name: 'Berlin', description: 'Berlin, Germany', coordinates: [13.405, 52.52] as [number, number] },
          { name: 'Potsdam', description: 'Potsdam, Germany', coordinates: [13.0644, 52.3906] as [number, number] },
          { name: 'Berlin', description: 'Berlin, Germany', coordinates: [13.405, 52.52] as [number, number] },
        ],
        instructions: [
          { id: 0, point: 0, distance: 0, time: 0, heading: 0, turn: 'straight', follow: 'start', street: ['Origin'] },
          {
            id: 1,
            point: 100,
            distance: 5000,
            time: 300,
            heading: 90,
            turn: 'straight',
            follow: 'continue',
            street: ['Main Road'],
          },
        ],
      };
      vi.mocked(roundTrip.getRoundTripDetails).mockResolvedValue(mockRoundTripData);

      const result = await (tool as any).run({
        transport: 'car',
        type: 'fastest',
        departure: { coordinates: { longitude: 13.405, latitude: 52.52 } },
        range: 3600,
        locale: 'en',
        avoid: [],
        profile: 'city',
        number_of_routes: 1,
        terrain: false,
        departure_time: 0,
        random_seed: 0,
        hillskip: 0,
      });

      expect(result.content[0].type).toBe('text');
      const data = JSON.parse(result.content[0].text);
      expect(data).toEqual(mockRoundTripData);
      expect(data.waypoints[0].name).toBe('Berlin');
      expect(data.waypoints[2].name).toBe('Berlin'); // Returns to start
    });

    it('should handle error responses', async () => {
      vi.mocked(roundTrip.getRoundTripDetails).mockResolvedValue({
        error: 'Unable to compute round trip route using these input parameters.',
        status_code: 404,
      } as any);

      const result = await (tool as any).run({
        transport: 'car',
        type: 'fastest',
        departure: { coordinates: { longitude: 0, latitude: 0 } },
        range: 1000,
        locale: 'en',
      });

      expect(result.content[0].text).toContain('Unable to compute round trip route');
    });

    it('should propagate service errors', async () => {
      vi.mocked(roundTrip.getRoundTripDetails).mockRejectedValue(new Error('Network error'));

      await expect(
        (tool as any).run({
          transport: 'bike',
          type: 'fastest',
          departure: { coordinates: { longitude: 10, latitude: 50 } },
          range: 1800,
          locale: 'en',
        })
      ).rejects.toThrow('Network error');
    });

    it('should handle bike round trip with profile', async () => {
      const mockBikeRoundTrip = {
        distance: 25000,
        time: 1800,
        waypoints: [
          {
            name: 'Amsterdam',
            description: 'Amsterdam, Netherlands',
            coordinates: [4.9041, 52.3676] as [number, number],
          },
        ],
        instructions: [],
        summary: {
          distance: 25000,
          time: 1800,
        },
      };
      vi.mocked(roundTrip.getRoundTripDetails).mockResolvedValue(mockBikeRoundTrip);

      const result = await (tool as any).run({
        transport: 'bike',
        type: 'scenic',
        departure: { coordinates: { longitude: 4.9041, latitude: 52.3676 } },
        range: 1800,
        locale: 'en',
        avoid: ['highway'],
        profile: 'road',
        number_of_routes: 1,
        terrain: false,
        departure_time: 0,
        random_seed: 42,
        hillskip: 0.3,
      });

      expect(result.content[0].type).toBe('text');
      const data = JSON.parse(result.content[0].text);
      expect(data.summary.distance).toBe(25000);
    });

    it('should handle pedestrian round trip', async () => {
      const mockWalkingRoundTrip = {
        distance: 5000,
        time: 900,
        waypoints: [
          {
            name: 'Central Park',
            description: 'Central Park, New York',
            coordinates: [-73.9654, 40.7829] as [number, number],
          },
        ],
        instructions: [],
        summary: {
          distance: 5000,
          time: 900,
        },
      };
      vi.mocked(roundTrip.getRoundTripDetails).mockResolvedValue(mockWalkingRoundTrip);

      const result = await (tool as any).run({
        transport: 'pedestrian',
        type: 'shortest',
        departure: { coordinates: { longitude: -73.9654, latitude: 40.7829 } },
        range: 5000, // 5km
        locale: 'en',
        profile: 'walk',
        number_of_routes: 1,
        terrain: true,
      });

      expect(result.content[0].type).toBe('text');
      const data = JSON.parse(result.content[0].text);
      expect(data.summary.time).toBeLessThanOrEqual(900);
    });

    it('should handle location-based departure', async () => {
      const mockRoundTripData = {
        distance: 30000,
        time: 2400,
        waypoints: [
          { name: 'Paris', description: 'Paris, France', coordinates: [2.3522, 48.8566] as [number, number] },
        ],
        instructions: [],
        summary: {
          distance: 30000,
          time: 2400,
        },
      };
      vi.mocked(roundTrip.getRoundTripDetails).mockResolvedValue(mockRoundTripData);

      const result = await (tool as any).run({
        transport: 'car',
        type: 'fastest',
        departure: {
          location: {
            text: 'Paris',
            target: 'cities',
            reference_location: {
              location_text: 'France',
            },
            locale: 'en',
            limit: 1,
          },
        },
        range: 2400,
        locale: 'en',
      });

      expect(result.content[0].type).toBe('text');
      const data = JSON.parse(result.content[0].text);
      expect(data.waypoints[0].name).toBe('Paris');
    });

    it('should handle location resolution errors', async () => {
      vi.mocked(roundTrip.getRoundTripDetails).mockResolvedValue({
        error: 'Unable to generate round-trip route. Location not found',
        status_code: 404,
      } as any);

      const result = await (tool as any).run({
        transport: 'car',
        type: 'fastest',
        departure: {
          location: {
            text: 'NonExistentCity',
            target: 'cities',
            reference_location: {
              location_text: 'NonExistentCountry',
            },
            locale: 'en',
            limit: 1,
          },
        },
        range: 3600,
        locale: 'en',
      });

      expect(result.content[0].text).toContain('Unable to generate round-trip route');
    });

    it('should handle multiple route alternatives', async () => {
      const mockMultipleRoutes = {
        distance: 20000,
        time: 1500,
        waypoints: [{ name: 'Start', description: 'Starting location', coordinates: [10, 50] as [number, number] }],
        instructions: [],
        summary: {
          distance: 20000,
          time: 1500,
        },
      };
      vi.mocked(roundTrip.getRoundTripDetails).mockResolvedValue(mockMultipleRoutes);

      const result = await (tool as any).run({
        transport: 'bike',
        type: 'fastest',
        departure: { coordinates: { longitude: 10, latitude: 50 } },
        range: 1800,
        locale: 'en',
        number_of_routes: 3,
      });

      expect(result.content[0].type).toBe('text');
      expect(roundTrip.getRoundTripDetails).toHaveBeenCalledWith(
        expect.objectContaining({
          number_of_routes: 3,
        })
      );
    });
  });
});
