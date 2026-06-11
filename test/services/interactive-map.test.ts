/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { resolveOverlayData } from '../../src/services/interactive-map.js';
import type { InteractiveMapParameters } from '../../src/schemas/interactive-map-parameters.js';

vi.mock('../../src/config/env.js', () => ({
  config: { MAGICLANE_API_KEY: 'test-key', HTTP_TIMEOUT_SECONDS: 30 },
}));

vi.mock('../../src/services/search.js', () => ({
  getLocation: vi.fn(),
  getSearchContent: vi.fn(),
}));

vi.mock('../../src/services/routing.js', () => ({
  getRoutingApiResponse: vi.fn(),
}));

vi.mock('../../src/services/isochrone.js', () => ({
  getIsochroneContent: vi.fn(),
}));

vi.mock('../../src/services/round-trip.js', () => ({
  getRoundTripApiResponse: vi.fn(),
}));

vi.mock('../../src/services/reverse-geocode.js', () => ({
  getReverseGeocodeContent: vi.fn(),
}));

import * as search from '../../src/services/search.js';
import * as routing from '../../src/services/routing.js';
import * as isochrone from '../../src/services/isochrone.js';
import * as roundTrip from '../../src/services/round-trip.js';
import * as reverseGeocode from '../../src/services/reverse-geocode.js';

// ── Shared fixtures ──────────────────────────────────────────────────────────

const MOCK_WAYPOINT = {
  coordinates: [2.3522, 48.8566] as [number, number],
  name: 'Paris',
  native_name: 'Paris',
  description: 'Capital of France',
  address: { street_name: 'Rue de Rivoli', city: 'Paris', country: 'France' },
};

const MOCK_ROUTE_RESULT = {
  route: {
    points: {
      coordinates: [
        [2.3522, 48.8566],
        [2.38, 48.87],
        [2.4, 48.88],
      ] as number[][],
    },
    distance: 5000,
    time: 600,
  },
  waypoints: [MOCK_WAYPOINT, { ...MOCK_WAYPOINT, name: 'Louvre', coordinates: [2.337, 48.861] as [number, number] }],
};

const BASE_ROUTING_PARAMS = {
  transport: 'car',
  type: 'fastest',
  origin: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
  destination: { coordinates: { longitude: 2.337, latitude: 48.861 } },
  avoid: [] as string[],
  intermediate_waypoints: [] as unknown[],
  details: 'full',
  number_of_routes: 1,
  fitness_factor: 0.5,
  emergency: false,
  locale: 'en',
};

// ── Tests ────────────────────────────────────────────────────────────────────

describe('resolveOverlayData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ── location display type ────────────────────────────────────────────────

  describe('display_type: location', () => {
    it('should return center and empty markers when no label provided', async () => {
      vi.mocked(search.getLocation).mockResolvedValue(MOCK_WAYPOINT as any);

      const input: InteractiveMapParameters = {
        display_type: 'location',
        zoom: 12,
        parameters: {
          referenceLocation: { coordinates: { latitude: 48.8566, longitude: 2.3522 } },
        },
      } as any;

      const result = await resolveOverlayData(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.center).toEqual([2.3522, 48.8566]);
        expect(result.markers).toHaveLength(0);
        expect(result.zoom).toBe(12);
      }
    });

    it('should include marker when label is provided', async () => {
      vi.mocked(search.getLocation).mockResolvedValue(MOCK_WAYPOINT as any);

      const input: InteractiveMapParameters = {
        display_type: 'location',
        zoom: 14,
        parameters: {
          referenceLocation: { coordinates: { latitude: 48.8566, longitude: 2.3522 } },
          label: 'City Center',
        },
      } as any;

      const result = await resolveOverlayData(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.markers).toHaveLength(1);
        expect(result.markers![0].label).toBe('City Center');
        expect(result.markers![0].color).toBe('#e53935');
      }
    });

    it('should omit the address line in the label when address has no usable parts', async () => {
      // `address` is present but none of street_name/city/country are set, so
      // `if (addrParts.length > 0)` takes its FALSE branch and no address segment
      // is appended to the label.
      vi.mocked(search.getLocation).mockResolvedValue({
        coordinates: [2.3522, 48.8566] as [number, number],
        name: 'Nameless Spot',
        address: { postal_code: '75001' },
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'location',
        zoom: 12,
        parameters: { referenceLocation: { coordinates: { latitude: 48.8566, longitude: 2.3522 } } },
      } as any;

      const result = await resolveOverlayData(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.displayLabel).toBe('Nameless Spot');
      }
    });

    it('should return error when getLocation fails', async () => {
      vi.mocked(search.getLocation).mockResolvedValue({
        error: 'Location not found',
        status_code: 404,
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'location',
        zoom: 12,
        parameters: { referenceLocation: { coordinates: { latitude: 0, longitude: 0 } } },
      } as any;

      const result = await resolveOverlayData(input);

      expect(result).toHaveProperty('error');
      expect((result as any).error).toBe('Location not found');
    });

    it('should include native_name in displayLabel when different from name', async () => {
      vi.mocked(search.getLocation).mockResolvedValue({
        ...MOCK_WAYPOINT,
        native_name: 'Pariž',
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'location',
        zoom: 12,
        parameters: { referenceLocation: { coordinates: { latitude: 48.8566, longitude: 2.3522 } } },
      } as any;

      const result = await resolveOverlayData(input);

      if (!('error' in result)) {
        expect(result.displayLabel).toContain('Pariž');
        expect(result.displayLabel).toContain('Paris');
      }
    });

    it('should include description in displayLabel when present', async () => {
      vi.mocked(search.getLocation).mockResolvedValue({
        ...MOCK_WAYPOINT,
        native_name: 'Paris', // same as name, so not appended
        description: 'Capital of France',
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'location',
        zoom: 12,
        parameters: { referenceLocation: { coordinates: { latitude: 48.8566, longitude: 2.3522 } } },
      } as any;

      const result = await resolveOverlayData(input);

      if (!('error' in result)) {
        expect(result.displayLabel).toContain('Capital of France');
      }
    });

    it('should include address parts in displayLabel when present', async () => {
      vi.mocked(search.getLocation).mockResolvedValue({
        ...MOCK_WAYPOINT,
        native_name: undefined,
        description: undefined,
        address: { street_name: 'Rue de Rivoli', city: 'Paris', country: 'France' },
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'location',
        zoom: 12,
        parameters: { referenceLocation: { coordinates: { latitude: 48.8566, longitude: 2.3522 } } },
      } as any;

      const result = await resolveOverlayData(input);

      if (!('error' in result)) {
        expect(result.displayLabel).toContain('Rue de Rivoli');
        expect(result.displayLabel).toContain('Paris');
        expect(result.displayLabel).toContain('France');
      }
    });
  });

  // ── routing display type ─────────────────────────────────────────────────

  describe('display_type: routing', () => {
    it('should return route overlay with coordinates and routeInfo', async () => {
      vi.mocked(routing.getRoutingApiResponse).mockResolvedValue(MOCK_ROUTE_RESULT as any);

      const input: InteractiveMapParameters = {
        display_type: 'routing',
        zoom: 12,
        parameters: BASE_ROUTING_PARAMS,
      } as any;

      const result = await resolveOverlayData(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.routeCoordinates).toBeDefined();
        expect(result.routeCoordinates!.length).toBeGreaterThan(0);
        expect(result.routeInfo).toContain('Transport:  car');
        expect(result.routeInfo).toContain('Type:       fastest');
        expect(result.routeInfo).toContain('Distance:');
        expect(result.routeInfo).toContain('Duration:');
      }
    });

    it('should return error when routing API fails', async () => {
      vi.mocked(routing.getRoutingApiResponse).mockResolvedValue({
        error: 'Route failed',
        status_code: 500,
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'routing',
        zoom: 12,
        parameters: BASE_ROUTING_PARAMS,
      } as any;

      const result = await resolveOverlayData(input);

      expect(result).toHaveProperty('error');
    });

    it('should return error when route has no coordinates', async () => {
      vi.mocked(routing.getRoutingApiResponse).mockResolvedValue({
        route: { points: undefined, distance: 0, time: 0 },
        waypoints: [MOCK_WAYPOINT, MOCK_WAYPOINT],
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'routing',
        zoom: 12,
        parameters: BASE_ROUTING_PARAMS,
      } as any;

      const result = await resolveOverlayData(input);

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('coordinates are not available');
    });

    it('should assign color green to origin, red to destination, blue to intermediate markers', async () => {
      const threeWaypoints = [
        MOCK_WAYPOINT,
        { ...MOCK_WAYPOINT, name: 'Mid', coordinates: [2.36, 48.86] as [number, number] },
        { ...MOCK_WAYPOINT, name: 'Dest', coordinates: [2.4, 48.88] as [number, number] },
      ];
      vi.mocked(routing.getRoutingApiResponse).mockResolvedValue({
        ...MOCK_ROUTE_RESULT,
        waypoints: threeWaypoints,
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'routing',
        zoom: 12,
        parameters: BASE_ROUTING_PARAMS,
      } as any;

      const result = await resolveOverlayData(input);

      if (!('error' in result)) {
        expect(result.markers![0].color).toBe('#4CAF50'); // origin
        expect(result.markers![1].color).toBe('#1E88E5'); // intermediate
        expect(result.markers![2].color).toBe('#e53935'); // destination
      }
    });

    it('should format distance >= 1000m as km in routeInfo', async () => {
      vi.mocked(routing.getRoutingApiResponse).mockResolvedValue({
        ...MOCK_ROUTE_RESULT,
        route: { ...MOCK_ROUTE_RESULT.route, distance: 5000, time: 600 },
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'routing',
        zoom: 12,
        parameters: BASE_ROUTING_PARAMS,
      } as any;

      const result = await resolveOverlayData(input);

      if (!('error' in result)) {
        expect(result.routeInfo).toContain('km');
      }
    });

    it('should format distance < 1000m as m in routeInfo', async () => {
      vi.mocked(routing.getRoutingApiResponse).mockResolvedValue({
        ...MOCK_ROUTE_RESULT,
        route: { ...MOCK_ROUTE_RESULT.route, distance: 500, time: 120 },
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'routing',
        zoom: 12,
        parameters: BASE_ROUTING_PARAMS,
      } as any;

      const result = await resolveOverlayData(input);

      if (!('error' in result)) {
        expect(result.routeInfo).toMatch(/\d+ m/);
      }
    });

    it('should format duration >= 3600s with hours in routeInfo', async () => {
      vi.mocked(routing.getRoutingApiResponse).mockResolvedValue({
        ...MOCK_ROUTE_RESULT,
        route: { ...MOCK_ROUTE_RESULT.route, distance: 100000, time: 7200 },
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'routing',
        zoom: 12,
        parameters: BASE_ROUTING_PARAMS,
      } as any;

      const result = await resolveOverlayData(input);

      if (!('error' in result)) {
        expect(result.routeInfo).toContain('2h 0min');
      }
    });

    it('should use waypoint coordinates as center when route has empty coordinates array', async () => {
      vi.mocked(routing.getRoutingApiResponse).mockResolvedValue({
        route: { points: { coordinates: [] as number[][] }, distance: 0, time: 0 },
        waypoints: [MOCK_WAYPOINT, MOCK_WAYPOINT],
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'routing',
        zoom: 12,
        parameters: BASE_ROUTING_PARAMS,
      } as any;

      const result = await resolveOverlayData(input);

      if (!('error' in result)) {
        expect(result.center).toEqual([2.3522, 48.8566]);
      }
    });

    it('should return center = [0, 0] when route has empty coordinates and no waypoints', async () => {
      vi.mocked(routing.getRoutingApiResponse).mockResolvedValue({
        route: { points: { coordinates: [] as number[][] }, distance: 0, time: 0 },
        waypoints: [],
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'routing',
        zoom: 12,
        parameters: BASE_ROUTING_PARAMS,
      } as any;

      const result = await resolveOverlayData(input);

      if (!('error' in result)) {
        expect(result.center).toEqual([0, 0]);
      }
    });
  });

  // ── isochrone display type ────────────────────────────────────────────────

  describe('display_type: isochrone', () => {
    const ISO_PARAMS = {
      transport: 'car',
      type: 'fastest',
      departure: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
      ranges: [600],
      avoid: [] as string[],
      locale: 'en',
    };

    it('should return isochrone overlay with polygon and marker', async () => {
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue({
        points: {
          coordinates: [
            [2.33, 48.84],
            [2.37, 48.84],
            [2.37, 48.87],
            [2.33, 48.87],
          ],
        },
        distance: 5000,
        time: 600,
      } as any);
      vi.mocked(search.getLocation).mockResolvedValue(MOCK_WAYPOINT as any);

      const input: InteractiveMapParameters = {
        display_type: 'isochrone',
        zoom: 12,
        parameters: ISO_PARAMS,
      } as any;

      const result = await resolveOverlayData(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.isochroneCoordinates).toBeDefined();
        expect(result.markers).toHaveLength(1);
        expect(result.markers![0].color).toBe('#7B1FA2');
        expect(result.routeInfo).toContain('Transport:  car');
        expect(result.routeInfo).toContain('Ranges:     600 s');
        expect(result.displayLabel).toBe('Isochrone');
      }
    });

    it('should use isochrone polygon center when departure resolution fails', async () => {
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue({
        points: {
          coordinates: [
            [2.33, 48.84],
            [2.37, 48.84],
            [2.37, 48.87],
          ],
        },
        distance: 2000,
        time: 300,
      } as any);
      vi.mocked(search.getLocation).mockResolvedValue({
        error: 'Not found',
        status_code: 404,
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'isochrone',
        zoom: 12,
        parameters: ISO_PARAMS,
      } as any;

      const result = await resolveOverlayData(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.markers).toHaveLength(0);
        expect(result.center).toEqual([2.33, 48.84]); // first polygon coord
      }
    });

    it('should return error when isochrone API fails', async () => {
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue({
        error: 'Isochrone failed',
        status_code: 500,
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'isochrone',
        zoom: 12,
        parameters: ISO_PARAMS,
      } as any;

      const result = await resolveOverlayData(input);

      expect(result).toHaveProperty('error');
    });

    it('should fall back to [0,0] center when departure fails and isochroneCoordinates are empty', async () => {
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue({
        points: { coordinates: [] },
        distance: 0,
        time: 0,
      } as any);
      vi.mocked(search.getLocation).mockResolvedValue({
        error: 'Not found',
        status_code: 404,
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'isochrone',
        zoom: 12,
        parameters: ISO_PARAMS,
      } as any;

      const result = await resolveOverlayData(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.center).toEqual([0, 0]);
        expect(result.markers).toHaveLength(0);
      }
    });

    it('should show ranges unit as "m" when routing type is shortest', async () => {
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue({
        points: {
          coordinates: [
            [2.33, 48.84],
            [2.37, 48.84],
            [2.37, 48.87],
          ],
        },
        distance: 1000,
        time: 0,
      } as any);
      vi.mocked(search.getLocation).mockResolvedValue(MOCK_WAYPOINT as any);

      const input: InteractiveMapParameters = {
        display_type: 'isochrone',
        zoom: 12,
        parameters: { ...ISO_PARAMS, type: 'shortest', ranges: [1000] },
      } as any;

      const result = await resolveOverlayData(input);

      if (!('error' in result)) {
        expect(result.routeInfo).toContain('1000 m');
      }
    });
  });

  // ── round_trip display type ───────────────────────────────────────────────

  describe('display_type: round_trip', () => {
    const RT_PARAMS = {
      transport: 'bike',
      type: 'fastest',
      departure: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
      range: 3600,
      avoid: [] as string[],
      locale: 'en',
      random_seed: 0,
    };

    it('should return round trip overlay with route coordinates and routeInfo', async () => {
      vi.mocked(roundTrip.getRoundTripApiResponse).mockResolvedValue(MOCK_ROUTE_RESULT as any);

      const input: InteractiveMapParameters = {
        display_type: 'round_trip',
        zoom: 12,
        parameters: RT_PARAMS,
      } as any;

      const result = await resolveOverlayData(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.routeCoordinates).toBeDefined();
        expect(result.routeInfo).toContain('Transport:  bike');
        expect(result.routeInfo).toContain('Range:');
        expect(result.routeInfo).toContain('Distance:');
      }
    });

    it('should format range as distance when type is shortest', async () => {
      vi.mocked(roundTrip.getRoundTripApiResponse).mockResolvedValue(MOCK_ROUTE_RESULT as any);

      const input: InteractiveMapParameters = {
        display_type: 'round_trip',
        zoom: 12,
        parameters: { ...RT_PARAMS, type: 'shortest', range: 5000 },
      } as any;

      const result = await resolveOverlayData(input);

      if (!('error' in result)) {
        expect(result.routeInfo).toContain('5.0 km');
      }
    });

    it('should return error when round trip API fails', async () => {
      vi.mocked(roundTrip.getRoundTripApiResponse).mockResolvedValue({
        error: 'Round trip failed',
        status_code: 500,
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'round_trip',
        zoom: 12,
        parameters: RT_PARAMS,
      } as any;

      const result = await resolveOverlayData(input);

      expect(result).toHaveProperty('error');
    });

    it('should return error when round trip route has no coordinates', async () => {
      vi.mocked(roundTrip.getRoundTripApiResponse).mockResolvedValue({
        route: { points: undefined, distance: 0, time: 0 },
        waypoints: [MOCK_WAYPOINT],
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'round_trip',
        zoom: 12,
        parameters: RT_PARAMS,
      } as any;

      const result = await resolveOverlayData(input);

      expect(result).toHaveProperty('error');
    });

    it('should start marker at first coordinate with green color', async () => {
      vi.mocked(roundTrip.getRoundTripApiResponse).mockResolvedValue(MOCK_ROUTE_RESULT as any);

      const input: InteractiveMapParameters = {
        display_type: 'round_trip',
        zoom: 12,
        parameters: RT_PARAMS,
      } as any;

      const result = await resolveOverlayData(input);

      if (!('error' in result)) {
        expect(result.markers).toHaveLength(1);
        expect(result.markers![0].color).toBe('#4CAF50');
      }
    });
  });

  // ── search_results display type ───────────────────────────────────────────

  describe('display_type: search_results', () => {
    const SEARCH_PARAMS = {
      text: 'restaurants',
      reference_location: { location_text: 'Paris' },
      target: 'pois',
      locale: 'en',
      limit: 5,
    };

    it('should return markers for all search results', async () => {
      const results = [
        MOCK_WAYPOINT,
        { ...MOCK_WAYPOINT, name: 'Lyon', coordinates: [4.835, 45.764] as [number, number] },
      ];
      vi.mocked(search.getSearchContent).mockResolvedValue(results as any);

      const input: InteractiveMapParameters = {
        display_type: 'search_results',
        zoom: 10,
        parameters: SEARCH_PARAMS,
      } as any;

      const result = await resolveOverlayData(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.markers).toHaveLength(2);
        expect(result.markers![0].color).toBe('#1E88E5');
        expect(result.displayLabel).toBe('2 result(s)');
      }
    });

    it('should set center to first result coordinates', async () => {
      vi.mocked(search.getSearchContent).mockResolvedValue([MOCK_WAYPOINT] as any);

      const input: InteractiveMapParameters = {
        display_type: 'search_results',
        zoom: 10,
        parameters: SEARCH_PARAMS,
      } as any;

      const result = await resolveOverlayData(input);

      if (!('error' in result)) {
        expect(result.center).toEqual([2.3522, 48.8566]);
      }
    });

    it('should return error when search service fails', async () => {
      vi.mocked(search.getSearchContent).mockResolvedValue({
        error: 'Not found',
        status_code: 404,
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'search_results',
        zoom: 10,
        parameters: SEARCH_PARAMS,
      } as any;

      const result = await resolveOverlayData(input);

      expect(result).toHaveProperty('error');
    });

    it('should fall back to [0,0] center when first result has no coordinates', async () => {
      vi.mocked(search.getSearchContent).mockResolvedValue([{ name: 'Unknown Place', coordinates: undefined }] as any);

      const input: InteractiveMapParameters = {
        display_type: 'search_results',
        zoom: 10,
        parameters: SEARCH_PARAMS,
      } as any;

      const result = await resolveOverlayData(input);

      if (!('error' in result)) {
        expect(result.center).toEqual([0, 0]);
      }
    });
  });

  // ── default case ─────────────────────────────────────────────────────────

  describe('default (unknown display_type)', () => {
    it('should return 400 error for unknown display_type', async () => {
      const input = {
        display_type: 'unknown_type',
        zoom: 12,
        parameters: {},
      } as any;

      const result = await resolveOverlayData(input);

      expect(result).toHaveProperty('error');
      expect((result as any).status_code).toBe(400);
      expect((result as any).error).toContain('Unknown display_type');
    });
  });

  // ── enrichWaypointIfCoordsOnly behavior ──────────────────────────────────

  describe('enrichWaypointIfCoordsOnly (via display types)', () => {
    const BARE_WAYPOINT = { coordinates: [2.3522, 48.8566] as [number, number] } as any;
    const REVERSE_GEOCODED = {
      coordinates: [2.3522, 48.8566] as [number, number],
      name: 'Reverse-Geocoded Place',
      address: { street_name: 'Some Street', city: 'Paris', country: 'France' },
    };

    it('should call reverse geocode when location waypoint has only coordinates', async () => {
      vi.mocked(search.getLocation).mockResolvedValue(BARE_WAYPOINT);
      vi.mocked(reverseGeocode.getReverseGeocodeContent).mockResolvedValue([REVERSE_GEOCODED] as any);

      const input: InteractiveMapParameters = {
        display_type: 'location',
        zoom: 12,
        parameters: { referenceLocation: { coordinates: { latitude: 48.8566, longitude: 2.3522 } } },
      } as any;

      const result = await resolveOverlayData(input);

      expect(reverseGeocode.getReverseGeocodeContent).toHaveBeenCalledWith({
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
        limit: 1,
        locale: 'en',
      });
      if (!('error' in result)) {
        expect(result.displayLabel).toContain('Reverse-Geocoded Place');
        expect(result.displayLabel).toContain('Some Street');
      }
    });

    it('should NOT call reverse geocode when waypoint already has a name', async () => {
      vi.mocked(search.getLocation).mockResolvedValue(MOCK_WAYPOINT as any);

      const input: InteractiveMapParameters = {
        display_type: 'location',
        zoom: 12,
        parameters: { referenceLocation: { coordinates: { latitude: 48.8566, longitude: 2.3522 } } },
      } as any;

      await resolveOverlayData(input);

      expect(reverseGeocode.getReverseGeocodeContent).not.toHaveBeenCalled();
    });

    it('should NOT call reverse geocode when waypoint has only address (no name)', async () => {
      vi.mocked(search.getLocation).mockResolvedValue({
        coordinates: [2.3522, 48.8566],
        address: { city: 'Paris' },
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'location',
        zoom: 12,
        parameters: { referenceLocation: { coordinates: { latitude: 48.8566, longitude: 2.3522 } } },
      } as any;

      await resolveOverlayData(input);

      expect(reverseGeocode.getReverseGeocodeContent).not.toHaveBeenCalled();
    });

    it('should keep original waypoint when reverse geocode returns an error', async () => {
      vi.mocked(search.getLocation).mockResolvedValue(BARE_WAYPOINT);
      vi.mocked(reverseGeocode.getReverseGeocodeContent).mockResolvedValue({
        error: 'Reverse geocode failed',
        status_code: 500,
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'location',
        zoom: 12,
        parameters: { referenceLocation: { coordinates: { latitude: 48.8566, longitude: 2.3522 } } },
      } as any;

      const result = await resolveOverlayData(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.center).toEqual([2.3522, 48.8566]);
      }
    });

    it('should keep original waypoint when reverse geocode returns empty array', async () => {
      vi.mocked(search.getLocation).mockResolvedValue(BARE_WAYPOINT);
      vi.mocked(reverseGeocode.getReverseGeocodeContent).mockResolvedValue([] as any);

      const input: InteractiveMapParameters = {
        display_type: 'location',
        zoom: 12,
        parameters: { referenceLocation: { coordinates: { latitude: 48.8566, longitude: 2.3522 } } },
      } as any;

      const result = await resolveOverlayData(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.center).toEqual([2.3522, 48.8566]);
      }
    });

    it('should preserve original coordinates even when reverse geocode returns different ones', async () => {
      vi.mocked(search.getLocation).mockResolvedValue(BARE_WAYPOINT);
      vi.mocked(reverseGeocode.getReverseGeocodeContent).mockResolvedValue([
        { ...REVERSE_GEOCODED, coordinates: [99.99, 99.99] },
      ] as any);

      const input: InteractiveMapParameters = {
        display_type: 'location',
        zoom: 12,
        parameters: { referenceLocation: { coordinates: { latitude: 48.8566, longitude: 2.3522 } } },
      } as any;

      const result = await resolveOverlayData(input);

      if (!('error' in result)) {
        expect(result.center).toEqual([2.3522, 48.8566]);
      }
    });

    it('should enrich routing waypoints provided as bare coordinates', async () => {
      const bareWps = [
        { coordinates: [2.3522, 48.8566] as [number, number] },
        { coordinates: [2.4, 48.88] as [number, number] },
      ];
      vi.mocked(routing.getRoutingApiResponse).mockResolvedValue({
        ...MOCK_ROUTE_RESULT,
        waypoints: bareWps,
      } as any);
      vi.mocked(reverseGeocode.getReverseGeocodeContent).mockResolvedValue([REVERSE_GEOCODED] as any);

      const input: InteractiveMapParameters = {
        display_type: 'routing',
        zoom: 12,
        parameters: BASE_ROUTING_PARAMS,
      } as any;

      const result = await resolveOverlayData(input);

      expect(reverseGeocode.getReverseGeocodeContent).toHaveBeenCalledTimes(2);
      if (!('error' in result)) {
        expect(result.markers![0].label).toContain('Reverse-Geocoded Place');
      }
    });

    it('should enrich isochrone departure when provided as bare coordinates', async () => {
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue({
        points: { coordinates: [[2.33, 48.84]] },
        distance: 1000,
        time: 600,
      } as any);
      vi.mocked(search.getLocation).mockResolvedValue(BARE_WAYPOINT);
      vi.mocked(reverseGeocode.getReverseGeocodeContent).mockResolvedValue([REVERSE_GEOCODED] as any);

      const input: InteractiveMapParameters = {
        display_type: 'isochrone',
        zoom: 12,
        parameters: {
          transport: 'car',
          type: 'fastest',
          departure: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
          ranges: [600],
          avoid: [],
          locale: 'en',
        },
      } as any;

      const result = await resolveOverlayData(input);

      expect(reverseGeocode.getReverseGeocodeContent).toHaveBeenCalledTimes(1);
      if (!('error' in result)) {
        expect(result.markers![0].label).toContain('Reverse-Geocoded Place');
      }
    });

    it('should enrich round trip waypoint when provided as bare coordinates', async () => {
      vi.mocked(roundTrip.getRoundTripApiResponse).mockResolvedValue({
        ...MOCK_ROUTE_RESULT,
        waypoints: [BARE_WAYPOINT],
      } as any);
      vi.mocked(reverseGeocode.getReverseGeocodeContent).mockResolvedValue([REVERSE_GEOCODED] as any);

      const input: InteractiveMapParameters = {
        display_type: 'round_trip',
        zoom: 12,
        parameters: {
          transport: 'bike',
          type: 'fastest',
          departure: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
          range: 3600,
          avoid: [],
          locale: 'en',
          random_seed: 0,
        },
      } as any;

      const result = await resolveOverlayData(input);

      expect(reverseGeocode.getReverseGeocodeContent).toHaveBeenCalledTimes(1);
      if (!('error' in result)) {
        expect(result.markers![0].label).toContain('Reverse-Geocoded Place');
      }
    });
  });
});
