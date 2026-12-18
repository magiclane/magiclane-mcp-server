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
  // resolveOverlayData now builds structured `details` for routing/round-trip
  // via buildRouteInstructionsSummary, so the mock must provide it.
  buildRouteInstructionsSummary: vi.fn((route: any, waypoints: any) => ({
    distance: (route?.distance ?? 0) / 1000,
    time: (route?.time ?? 0) / 3600,
    instructions: [],
    waypoints,
  })),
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

vi.mock('../../src/services/geofence.js', () => ({
  getGeofenceAreas: vi.fn(),
}));

import * as search from '../../src/services/search.js';
import * as routing from '../../src/services/routing.js';
import * as isochrone from '../../src/services/isochrone.js';

/** The isochrone service answer for these areas (one per range). */
const isoResults = (...isochrones: unknown[]): any => ({ isochrones });
import * as roundTrip from '../../src/services/round-trip.js';
import * as reverseGeocode from '../../src/services/reverse-geocode.js';
import * as geofence from '../../src/services/geofence.js';

// ── Shared fixtures ──────────────────────────────────────────────────────────

const MOCK_WAYPOINT = {
  coordinates: [2.3522, 48.8566] as [number, number],
  name: 'Paris',
  native_name: 'Paris',
  description: 'Capital of France',
  address: { 'street name': 'Rue de Rivoli', city: 'Paris', country: 'France' },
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

/**
 * Test adapter: these tests express inputs in the legacy shape
 * `{ display_type, zoom, parameters }` (where `parameters` may be a single object
 * or an array). The current schema uses `{ zoom, overlayParameters: [{ display_type,
 * parameters }] }`, so this maps one shape to the other — an array of `parameters`
 * becomes one entry per element, all sharing the same `display_type`.
 */
const run = (input: any) => {
  const entries = Array.isArray(input.parameters)
    ? input.parameters.map((p: unknown) => ({ display_type: input.display_type, parameters: p }))
    : [{ display_type: input.display_type, parameters: input.parameters }];
  return resolveOverlayData({ zoom: input.zoom, overlayParameters: entries } as InteractiveMapParameters);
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

      const result = await run(input);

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

      const result = await run(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.markers).toHaveLength(1);
        expect(result.markers![0].label).toBe('City Center');
        expect(result.markers![0].color).toBe('#e53935');
      }
    });

    it('should omit the address line in the label when address has no usable parts', async () => {
      // `address` is present but none of street name/city/country are set, so
      // `if (addrParts.length > 0)` takes its FALSE branch and no address segment
      // is appended to the label.
      vi.mocked(search.getLocation).mockResolvedValue({
        coordinates: [2.3522, 48.8566] as [number, number],
        name: 'Nameless Spot',
        address: { 'postal code': '75001' },
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'location',
        zoom: 12,
        parameters: { referenceLocation: { coordinates: { latitude: 48.8566, longitude: 2.3522 } } },
      } as any;

      const result = await run(input);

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

      const result = await run(input);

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

      const result = await run(input);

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

      const result = await run(input);

      if (!('error' in result)) {
        expect(result.displayLabel).toContain('Capital of France');
      }
    });

    it('should include address parts in displayLabel when present', async () => {
      vi.mocked(search.getLocation).mockResolvedValue({
        ...MOCK_WAYPOINT,
        native_name: undefined,
        description: undefined,
        address: { 'street name': 'Rue de Rivoli', city: 'Paris', country: 'France' },
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'location',
        zoom: 12,
        parameters: { referenceLocation: { coordinates: { latitude: 48.8566, longitude: 2.3522 } } },
      } as any;

      const result = await run(input);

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

      const result = await run(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.routeCoordinates).toBeDefined();
        expect(result.routeCoordinates!.length).toBeGreaterThan(0);
        expect(result.routeInfo).toContain('Transport:  car');
        expect(result.routeInfo).toContain('Type:       fastest');
        expect(result.routeInfo).toContain('Distance:');
        expect(result.routeInfo).toContain('Duration:');
        // Label is "Route <origin> to <destination>" (MOCK route: Paris -> Louvre).
        expect(result.displayLabel).toBe('Route Paris to Louvre');
      }
    });

    it('should draw the alternative routes under the main route, each with its distance and duration', async () => {
      const alternativeLine = [
        [2.3522, 48.8566],
        [2.36, 48.85],
        [2.337, 48.861],
      ];
      vi.mocked(routing.getRoutingApiResponse).mockResolvedValue({
        ...MOCK_ROUTE_RESULT,
        alternatives: [
          { points: { coordinates: alternativeLine }, distance: 6200, time: 780 },
          // No geometry: listed in the details, left out of the map.
          { points: { coordinates: [] }, distance: 7000, time: 900 },
          { distance: 7100, time: 910 },
          { points: { coordinates: alternativeLine }, distance: 8000, time: 1000 },
        ],
      } as any);

      const result = await run({
        display_type: 'routing',
        zoom: 12,
        parameters: { ...BASE_ROUTING_PARAMS, number_of_routes: 3 },
      });

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.routes).toEqual([
          {
            coordinates: result.routeCoordinates,
            label: 'Route Paris to Louvre',
            info: result.routeInfo,
          },
          {
            coordinates: alternativeLine,
            color: '#34d399',
            label: 'Alternative 1',
            info: 'Distance:   6.2 km\nDuration:   13 min',
            alternative: true,
          },
          expect.objectContaining({ label: 'Alternative 4', color: '#a855f7', alternative: true }),
        ]);
        expect(vi.mocked(routing.buildRouteInstructionsSummary).mock.calls[0][2]).toHaveLength(4);
      }
    });

    it('should say in the route info when the alternatives asked for were not computed', async () => {
      vi.mocked(routing.getRoutingApiResponse).mockResolvedValue(MOCK_ROUTE_RESULT as any);
      const stop = { type: 'coordinates', waypoint: { coordinates: { longitude: 2.36, latitude: 48.86 } } };

      const withStop = await run({
        display_type: 'routing',
        zoom: 12,
        parameters: { ...BASE_ROUTING_PARAMS, number_of_routes: 3, intermediate_waypoints: [stop] },
      });
      const direct = await run({
        display_type: 'routing',
        zoom: 12,
        parameters: { ...BASE_ROUTING_PARAMS, number_of_routes: 3 },
      });
      const notAsked = await run({ display_type: 'routing', zoom: 12, parameters: BASE_ROUTING_PARAMS });

      expect((withStop as any).routeInfo).toContain('Alternatives: none (not computed for a route with stops)');
      expect((direct as any).routeInfo).toContain('Alternatives: none found');
      expect((notAsked as any).routeInfo).not.toContain('Alternatives');
    });

    it('should pass the route format on to the route details', async () => {
      vi.mocked(routing.getRoutingApiResponse).mockResolvedValue(MOCK_ROUTE_RESULT as any);

      await run({
        display_type: 'routing',
        zoom: 12,
        parameters: { ...BASE_ROUTING_PARAMS, route_format: 'polyline' },
      });

      expect(vi.mocked(routing.buildRouteInstructionsSummary).mock.calls.at(-1)?.slice(3)).toEqual([
        undefined,
        'polyline',
      ]);
    });

    it('should not use the routes list for a route without alternatives', async () => {
      vi.mocked(routing.getRoutingApiResponse).mockResolvedValue({ ...MOCK_ROUTE_RESULT, alternatives: [] } as any);

      const result = await run({ display_type: 'routing', zoom: 12, parameters: BASE_ROUTING_PARAMS });

      expect(result).not.toHaveProperty('routes');
      expect(result).toHaveProperty('routeCoordinates');
    });

    it('should include intermediate stops in the route label', async () => {
      const threeWps = [
        { ...MOCK_WAYPOINT, name: 'Brasov', coordinates: [25.58, 45.64] as [number, number] },
        { ...MOCK_WAYPOINT, name: 'Fagaras', coordinates: [24.97, 45.84] as [number, number] },
        { ...MOCK_WAYPOINT, name: 'Sibiu', coordinates: [24.15, 45.79] as [number, number] },
      ];
      vi.mocked(routing.getRoutingApiResponse).mockResolvedValue({
        ...MOCK_ROUTE_RESULT,
        waypoints: threeWps,
      } as any);

      const result = await run({ display_type: 'routing', zoom: 12, parameters: BASE_ROUTING_PARAMS });

      if (!('error' in result)) {
        expect(result.displayLabel).toBe('Route Brasov to Sibiu via Fagaras');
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

      const result = await run(input);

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

      const result = await run(input);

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

      const result = await run(input);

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

      const result = await run(input);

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

      const result = await run(input);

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

      const result = await run(input);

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

      const result = await run(input);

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

      const result = await run(input);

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

    it('should show the note of an isochrone computed from a nearby point', async () => {
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue({
        ...isoResults({
          points: {
            coordinates: [
              [2.33, 48.84],
              [2.37, 48.84],
              [2.37, 48.87],
            ],
          },
          distance: 600,
          time: 600,
        }),
        departure: [2.3522, 48.8544],
        note: 'The departure lies on a road that "car" cannot leave.',
      } as any);

      const result = await run({ display_type: 'isochrone', zoom: 12, parameters: ISO_PARAMS });

      expect((result as any).routeInfo).toContain('Note:       The departure lies on a road that "car" cannot leave.');
    });

    it('should return isochrone overlay with polygon and marker', async () => {
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue(
        isoResults({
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
        })
      );
      vi.mocked(search.getLocation).mockResolvedValue(MOCK_WAYPOINT as any);

      const input: InteractiveMapParameters = {
        display_type: 'isochrone',
        zoom: 12,
        parameters: ISO_PARAMS,
      } as any;

      const result = await run(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.isochroneCoordinates).toBeDefined();
        expect(result.markers).toHaveLength(1);
        expect(result.markers![0].color).toBe('#7B1FA2');
        expect(result.routeInfo).toContain('Transport:  car');
        // Label now includes the departure name.
        expect(result.displayLabel).toBe('Isochrone Paris');
      }
    });

    const ISO_POLY = {
      points: {
        coordinates: [
          [2.33, 48.84],
          [2.37, 48.84],
          [2.37, 48.87],
        ],
      },
      distance: 5000,
      time: 600,
    };

    it('should label with city/country when the departure has an address but no name', async () => {
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue(isoResults(ISO_POLY));
      // Nameless but addressed departure -> shortWaypointName uses city + country.
      vi.mocked(search.getLocation).mockResolvedValue({
        coordinates: [2.3522, 48.8566],
        address: { city: 'Berlin', country: 'Germany' },
      } as any);

      const result = await run({ display_type: 'isochrone', zoom: 12, parameters: ISO_PARAMS });

      if (!('error' in result)) {
        expect(result.displayLabel).toBe('Isochrone Berlin, Germany');
      }
    });

    it('should label with the street when the departure has only a street name', async () => {
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue(isoResults(ISO_POLY));
      // No name, no city/country -> falls back to the street name.
      vi.mocked(search.getLocation).mockResolvedValue({
        coordinates: [2.3522, 48.8566],
        address: { 'street name': 'Unter den Linden' },
      } as any);

      const result = await run({ display_type: 'isochrone', zoom: 12, parameters: ISO_PARAMS });

      if (!('error' in result)) {
        expect(result.displayLabel).toBe('Isochrone Unter den Linden');
      }
    });

    it('should fall back to coordinates when the departure address has no city/country or street', async () => {
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue(isoResults(ISO_POLY));
      // Address present but with none of city/country/street name -> coordinate fallback.
      vi.mocked(search.getLocation).mockResolvedValue({
        coordinates: [2.3522, 48.8566],
        address: { 'postal code': '10117' },
      } as any);

      const result = await run({ display_type: 'isochrone', zoom: 12, parameters: ISO_PARAMS });

      if (!('error' in result)) {
        expect(result.displayLabel).toBe('Isochrone 48.8566, 2.3522');
      }
    });

    it('should fall back to "point" when the departure has no name, address or coordinates', async () => {
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue(isoResults(ISO_POLY));
      // No name, no address, empty coordinates; reverse geocode returns nothing.
      vi.mocked(search.getLocation).mockResolvedValue({ coordinates: [] } as any);
      vi.mocked(reverseGeocode.getReverseGeocodeContent).mockResolvedValue([] as any);

      const result = await run({ display_type: 'isochrone', zoom: 12, parameters: ISO_PARAMS });

      if (!('error' in result)) {
        expect(result.displayLabel).toBe('Isochrone point');
      }
    });

    it('should use isochrone polygon center when departure resolution fails', async () => {
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue(
        isoResults({
          points: {
            coordinates: [
              [2.33, 48.84],
              [2.37, 48.84],
              [2.37, 48.87],
            ],
          },
          distance: 2000,
          time: 300,
        })
      );
      vi.mocked(search.getLocation).mockResolvedValue({
        error: 'Not found',
        status_code: 404,
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'isochrone',
        zoom: 12,
        parameters: ISO_PARAMS,
      } as any;

      const result = await run(input);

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

      const result = await run(input);

      expect(result).toHaveProperty('error');
    });

    it('should return an error when the isochrone geometry is empty', async () => {
      // An empty coordinate array must not slip past the geometry guard and produce
      // a phantom [0,0]-centered map.
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue(
        isoResults({
          points: { coordinates: [] },
          distance: 0,
          time: 0,
        })
      );
      vi.mocked(search.getLocation).mockResolvedValue(MOCK_WAYPOINT as any);

      const input: InteractiveMapParameters = {
        display_type: 'isochrone',
        zoom: 12,
        parameters: ISO_PARAMS,
      } as any;

      const result = await run(input);

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('Isochrone geometry is not available');
      expect((result as any).status_code).toBe(502);
    });

    it('should center on the first isochrone coordinate when the departure lookup fails', async () => {
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue(
        isoResults({
          points: {
            coordinates: [
              [2.33, 48.84],
              [2.37, 48.87],
            ],
          },
          distance: 5000,
          time: 600,
        })
      );
      vi.mocked(search.getLocation).mockResolvedValue({
        error: 'Not found',
        status_code: 404,
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'isochrone',
        zoom: 12,
        parameters: ISO_PARAMS,
      } as any;

      const result = await run(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        // No departure waypoint -> no marker; center falls back to the polygon's first point.
        expect(result.center).toEqual([2.33, 48.84]);
        expect(result.markers).toHaveLength(0);
      }
    });

    const area = (range: number, lon: number) => ({
      points: {
        coordinates: [
          [lon, 48.84],
          [lon + 0.04, 48.84],
          [lon + 0.04, 48.87],
        ],
      },
      distance: range,
      time: range,
    });

    it('should draw one area per range, largest first, and list the ranges as requested', async () => {
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue(
        isoResults(area(600, 2.1), area(1800, 2.2), area(1200, 2.3))
      );
      vi.mocked(search.getLocation).mockResolvedValue(MOCK_WAYPOINT as any);

      const result = await run({
        display_type: 'isochrone',
        zoom: 12,
        parameters: { ...ISO_PARAMS, ranges: [600, 1800, 1200] },
      });

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.isochroneCoordinates).toBeUndefined();
        expect(result.isochrones!.map((i) => i.label)).toEqual([
          'Isochrone Paris: 30 min',
          'Isochrone Paris: 20 min',
          'Isochrone Paris: 10 min',
        ]);
        expect(result.isochrones![0].coordinates[0]).toEqual([2.2, 48.84]);
        expect(new Set(result.isochrones!.map((i) => i.color)).size).toBe(3);
        expect(result.routeInfo).toContain('Ranges:     10 min, 30 min, 20 min');
        expect(result.routeInfo).not.toContain('Distance');
        expect(result.details).toEqual(isoResults(area(600, 2.1), area(1800, 2.2), area(1200, 2.3)));
      }
    });

    it.each([
      [{ type: 'fastest', ranges: [45] }, 'Range:      45 s'],
      [{ type: 'fastest', ranges: [5400] }, 'Range:      1h 30min'],
      [{ type: 'shortest', ranges: [5000] }, 'Range:      5.0 km'],
      [{ type: 'shortest', ranges: [800] }, 'Range:      800 m'],
      [
        {
          type: 'economic',
          ranges: [5000],
          vehicle: { fuel: 'electric', ev: { batt_capacity: 78000, consumption: 154 } },
        },
        'Range:      5.0 kWh',
      ],
      [{ type: 'economic', transport: 'bike', profile: 'city_pedelec', ranges: [250] }, 'Range:      250 Wh'],
    ])('should show the range in the unit of the type (%o)', async (extra, expected) => {
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue(isoResults(area(extra.ranges[0], 2.3)));
      vi.mocked(search.getLocation).mockResolvedValue(MOCK_WAYPOINT as any);

      const result = await run({ display_type: 'isochrone', zoom: 12, parameters: { ...ISO_PARAMS, ...extra } });

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.isochroneCoordinates).toBeDefined();
        expect(result.routeInfo).toContain(expected);
      }
    });

    it('should draw only the areas that have a geometry', async () => {
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue(
        isoResults(
          area(600, 2.1),
          { points: { coordinates: [] }, distance: 1200, time: 1200 },
          { distance: 1800, time: 1800 }
        )
      );
      vi.mocked(search.getLocation).mockResolvedValue(MOCK_WAYPOINT as any);

      const result = await run({
        display_type: 'isochrone',
        zoom: 12,
        parameters: { ...ISO_PARAMS, ranges: [600, 1200, 1800] },
      });

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.isochroneCoordinates).toBeDefined();
        expect(result.routeInfo).toContain('Ranges:     10 min, 20 min, 30 min');
      }
    });

    it('should give every area of a several-range entry its own color on a multi-overlay map', async () => {
      vi.mocked(isochrone.getIsochroneContent)
        .mockResolvedValueOnce(isoResults(area(600, 2.1), area(1200, 2.2)))
        .mockResolvedValueOnce(isoResults(area(900, 2.3)));
      vi.mocked(search.getLocation).mockResolvedValue(MOCK_WAYPOINT as any);

      const result = await run({
        display_type: 'isochrone',
        zoom: 12,
        parameters: [
          { ...ISO_PARAMS, ranges: [600, 1200] },
          { ...ISO_PARAMS, ranges: [900] },
        ],
      });

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.isochrones).toHaveLength(3);
        expect(new Set(result.isochrones!.map((i) => i.color)).size).toBe(3);
        // The entry summary is listed once, on its first (largest) area.
        expect(result.isochrones!.map((i) => Boolean(i.info))).toEqual([true, false, true]);
        expect(result.isochrones![0].label).toBe('Isochrone Paris: 20 min');
        expect(result.markers![0].color).toBe(result.isochrones![0].color);
        expect(result.displayLabel).toContain('3 isochrones');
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

      const result = await run(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.routeCoordinates).toBeDefined();
        expect(result.routeInfo).toContain('Transport:  bike');
        expect(result.routeInfo).toContain('Distance:');
        // Label is "Round Trip <departure>" (MOCK departure: Paris).
        expect(result.displayLabel).toBe('Round Trip Paris');
      }
    });

    it('should format the routeInfo Distance line from the computed route distance', async () => {
      // Range (3600) deliberately differs from the mock route distance (5000 m) so this
      // asserts the actually-rendered value, not a coincidental match with `range`.
      vi.mocked(roundTrip.getRoundTripApiResponse).mockResolvedValue(MOCK_ROUTE_RESULT as any);

      const input: InteractiveMapParameters = {
        display_type: 'round_trip',
        zoom: 12,
        parameters: { ...RT_PARAMS, type: 'shortest' },
      } as any;

      const result = await run(input);

      if (!('error' in result)) {
        expect(result.routeInfo).toContain('Distance:   5.0 km');
        expect(result.routeInfo).toContain('Type:       shortest');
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

      const result = await run(input);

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

      const result = await run(input);

      expect(result).toHaveProperty('error');
    });

    it('should start marker at first coordinate with green color', async () => {
      vi.mocked(roundTrip.getRoundTripApiResponse).mockResolvedValue(MOCK_ROUTE_RESULT as any);

      const input: InteractiveMapParameters = {
        display_type: 'round_trip',
        zoom: 12,
        parameters: RT_PARAMS,
      } as any;

      const result = await run(input);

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

      const result = await run(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.markers).toHaveLength(2);
        expect(result.markers![0].color).toBe('#1E88E5');
        expect(result.displayLabel).toBe('2 result(s)');
      }
    });

    it('should attach a secondary details line (category, address, distance, contact) to each result', async () => {
      const results = [
        {
          ...MOCK_WAYPOINT,
          name: 'Cafe Central',
          description: 'Coffeehouse',
          address: { 'street number': '14', 'street name': 'Herrengasse', city: 'Vienna', country: 'Austria' },
          distance: 320,
          contact: { Phone: ['+43 1 533 3763'], URL: ['https://cafecentral.wien'] },
        },
      ];
      vi.mocked(search.getSearchContent).mockResolvedValue(results as any);

      const input: InteractiveMapParameters = {
        display_type: 'search_results',
        zoom: 10,
        parameters: SEARCH_PARAMS,
      } as any;

      const result = await run(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        // The name stays as the primary label; the rich detail goes in `secondary`.
        expect(result.markers![0].label).toBe('Cafe Central');
        const secondary = result.markers![0].secondary as string;
        expect(secondary).toContain('Coffeehouse');
        expect(secondary).toContain('14 Herrengasse, Vienna, Austria');
        expect(secondary).toContain('320 m away');
        expect(secondary).toContain('+43 1 533 3763');
        expect(secondary).toContain('https://cafecentral.wien');
      }
    });

    it('should fall back to coordinates in the details line when a result has no address', async () => {
      const results = [{ name: 'Pin', coordinates: [2.3522, 48.8566] as [number, number] }];
      vi.mocked(search.getSearchContent).mockResolvedValue(results as any);

      const input: InteractiveMapParameters = {
        display_type: 'search_results',
        zoom: 10,
        parameters: SEARCH_PARAMS,
      } as any;

      const result = await run(input);

      if (!('error' in result)) {
        expect(result.markers![0].secondary).toContain('48.85660, 2.35220');
      }
    });

    it('should fall back to a formatted label when a search result has no name', async () => {
      // No `name`, so `wp.name || formatWaypointLabel(wp)` takes the fallback branch and
      // builds the label from the remaining fields (description + address).
      const results = [
        {
          coordinates: [2.3522, 48.8566] as [number, number],
          description: 'Bakery',
          address: { 'street name': 'Rue Cler', city: 'Paris', country: 'France' },
        },
      ];
      vi.mocked(search.getSearchContent).mockResolvedValue(results as any);

      const input: InteractiveMapParameters = {
        display_type: 'search_results',
        zoom: 10,
        parameters: SEARCH_PARAMS,
      } as any;

      const result = await run(input);

      if (!('error' in result)) {
        expect(result.markers![0].label).toBe('Bakery · Rue Cler, Paris, France');
      }
    });

    it('should set center to first result coordinates', async () => {
      vi.mocked(search.getSearchContent).mockResolvedValue([MOCK_WAYPOINT] as any);

      const input: InteractiveMapParameters = {
        display_type: 'search_results',
        zoom: 10,
        parameters: SEARCH_PARAMS,
      } as any;

      const result = await run(input);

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

      const result = await run(input);

      expect(result).toHaveProperty('error');
    });

    it('should fall back to [0,0] center when first result has no coordinates', async () => {
      vi.mocked(search.getSearchContent).mockResolvedValue([{ name: 'Unknown Place', coordinates: undefined }] as any);

      const input: InteractiveMapParameters = {
        display_type: 'search_results',
        zoom: 10,
        parameters: SEARCH_PARAMS,
      } as any;

      const result = await run(input);

      if (!('error' in result)) {
        expect(result.center).toEqual([0, 0]);
      }
    });
  });

  // ── geofence display type ──────────────────────────────────────────────────

  describe('display_type: geofence', () => {
    const GEO_PARAMS = { geofence_ids: ['g1'] };

    it('should render a polygon geofence from its GeoJSON ring', async () => {
      vi.mocked(geofence.getGeofenceAreas).mockResolvedValue([
        {
          id: 'g1',
          name: 'Zone A',
          type_geofence: 'polygon',
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [2.3, 48.8],
                [2.4, 48.8],
                [2.4, 48.9],
                [2.3, 48.9],
                [2.3, 48.8],
              ],
            ],
          },
        },
      ] as any);

      const result = await run({ display_type: 'geofence', zoom: 12, parameters: GEO_PARAMS });

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.geofences).toHaveLength(1);
        expect(result.geofences![0].label).toBe('Zone A');
        expect(result.geofences![0].coordinates).toHaveLength(5);
        expect(result.displayLabel).toBe('1 geofence');
      }
    });

    it('should polygonize a circle geofence from center + radius', async () => {
      vi.mocked(geofence.getGeofenceAreas).mockResolvedValue([
        {
          id: 'g2',
          name: 'Circle',
          type_geofence: 'circle',
          circle_center: [2.35, 48.85],
          circle_radius: 500,
          geometry: { type: 'Circle', coordinates: [] },
        },
      ] as any);

      const result = await run({ display_type: 'geofence', zoom: 12, parameters: { geofence_ids: ['g2'] } });

      if (!('error' in result)) {
        expect(result.geofences).toHaveLength(1);
        // 64-segment ring closes back to the start -> 65 points.
        expect(result.geofences![0].coordinates.length).toBe(65);
      }
    });

    it('should expand a rectangle geofence from its bounds', async () => {
      vi.mocked(geofence.getGeofenceAreas).mockResolvedValue([
        {
          id: 'g3',
          name: 'Rect',
          type_geofence: 'rectangle',
          rectangle_min_xy: [2.3, 48.8],
          rectangle_max_xy: [2.4, 48.9],
          geometry: { type: 'Rectangle', coordinates: [] },
        },
      ] as any);

      const result = await run({ display_type: 'geofence', zoom: 12, parameters: { geofence_ids: ['g3'] } });

      if (!('error' in result)) {
        expect(result.geofences![0].coordinates).toHaveLength(5);
      }
    });

    it('should fall back to the geofence id for the label/info when the feature has no name', async () => {
      vi.mocked(geofence.getGeofenceAreas).mockResolvedValue([
        {
          id: 'gf-42',
          name: '',
          type_geofence: 'rectangle',
          rectangle_min_xy: [2.3, 48.8],
          rectangle_max_xy: [2.4, 48.9],
          geometry: { type: 'Rectangle', coordinates: [] },
        },
      ] as any);

      const result = await run({ display_type: 'geofence', zoom: 12, parameters: { geofence_ids: ['gf-42'] } });

      if (!('error' in result)) {
        // Empty name -> label falls back to "Geofence <id>" and info uses the id.
        expect(result.geofences![0].label).toBe('Geofence gf-42');
        expect(result.geofences![0].info).toContain('gf-42');
      }
    });

    it('should error when only proximity (no-geometry) results are returned', async () => {
      vi.mocked(geofence.getGeofenceAreas).mockResolvedValue([
        { id: 'g4', name: 'Near', contains_point: true, distance_to_border: 10 },
      ] as any);

      const result = await run({
        display_type: 'geofence',
        zoom: 12,
        parameters: {
          geofence_ids: ['g4'],
          proximity_area: { reference_point: { coordinates: { longitude: 2.3, latitude: 48.8 } } },
        },
      });

      expect(result).toHaveProperty('error');
      expect((result as any).status_code).toBe(502);
    });

    it('should propagate an error from the geofence service', async () => {
      vi.mocked(geofence.getGeofenceAreas).mockResolvedValue({
        error: 'Geofence lookup failed',
        status_code: 500,
      } as any);

      const result = await run({ display_type: 'geofence', zoom: 12, parameters: GEO_PARAMS });

      expect(result).toHaveProperty('error');
    });

    it('should render multiple geofences returned from one query', async () => {
      vi.mocked(geofence.getGeofenceAreas).mockResolvedValue([
        {
          id: 'g1',
          name: 'A',
          type_geofence: 'rectangle',
          rectangle_min_xy: [2.3, 48.8],
          rectangle_max_xy: [2.4, 48.9],
          geometry: { type: 'Rectangle', coordinates: [] },
        },
        {
          id: 'g2',
          name: 'B',
          type_geofence: 'rectangle',
          rectangle_min_xy: [2.5, 48.9],
          rectangle_max_xy: [2.6, 49.0],
          geometry: { type: 'Rectangle', coordinates: [] },
        },
      ] as any);

      const result = await run({ display_type: 'geofence', zoom: 12, parameters: { geofence_ids: ['g1', 'g2'] } });

      if (!('error' in result)) {
        expect(result.geofences).toHaveLength(2);
        // Each geofence shape gets its own palette color.
        expect(result.geofences![0].color).toBe('#3d9bff');
        expect(result.geofences![1].color).toBe('#34d399');
        expect(result.geofences![0].color).not.toBe(result.geofences![1].color);
        expect(result.displayLabel).toBe('2 geofences');
      }
    });

    it('should skip geofence features with no usable geometry and render the rest', async () => {
      vi.mocked(geofence.getGeofenceAreas).mockResolvedValue([
        {
          id: 'good',
          name: 'Good',
          type_geofence: 'rectangle',
          rectangle_min_xy: [2.3, 48.8],
          rectangle_max_xy: [2.4, 48.9],
          geometry: { type: 'Rectangle', coordinates: [] },
        },
        // Polygon type but empty geometry and no circle/rectangle fields -> no ring (null).
        { id: 'bad', name: 'Bad', type_geofence: 'polygon', geometry: { type: 'Polygon', coordinates: [] } },
      ] as any);

      const result = await run({ display_type: 'geofence', zoom: 12, parameters: { geofence_ids: ['good', 'bad'] } });

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.geofences).toHaveLength(1);
        expect(result.geofences![0].label).toBe('Good');
      }
    });

    it('should error when no geofence feature has usable geometry', async () => {
      vi.mocked(geofence.getGeofenceAreas).mockResolvedValue([
        { id: 'bad', name: 'Bad', type_geofence: 'polygon', geometry: { type: 'Polygon', coordinates: [] } },
      ] as any);

      const result = await run({ display_type: 'geofence', zoom: 12, parameters: { geofence_ids: ['bad'] } });

      expect(result).toHaveProperty('error');
      expect((result as any).status_code).toBe(502);
    });
  });

  // ── multiple overlays (parameters array) ───────────────────────────────────

  describe('multiple overlays (parameters array)', () => {
    const ISO_PARAMS = {
      transport: 'car',
      type: 'fastest',
      departure: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
      ranges: [600],
      avoid: [] as string[],
      locale: 'en',
    };

    it('should render multiple routes as separate overlays with distinct predefined colors', async () => {
      vi.mocked(routing.getRoutingApiResponse).mockResolvedValue(MOCK_ROUTE_RESULT as any);

      const input: InteractiveMapParameters = {
        display_type: 'routing',
        zoom: 12,
        parameters: [BASE_ROUTING_PARAMS, BASE_ROUTING_PARAMS],
      } as any;

      const result = await run(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.routes).toHaveLength(2);
        expect(result.routes![0].color).toBe('#3d9bff');
        expect(result.routes![1].color).toBe('#34d399');
        // Each routing entry contributes its origin + destination markers, and those
        // markers are recolored to match their own route so the two routes are distinct.
        expect(result.markers).toHaveLength(4);
        expect(result.markers![0].color).toBe('#3d9bff');
        expect(result.markers![1].color).toBe('#3d9bff');
        expect(result.markers![2].color).toBe('#34d399');
        expect(result.markers![3].color).toBe('#34d399');
        expect(result.displayLabel).toContain('2 routes');
        // Per-overlay routeInfo is aggregated into a single, bulleted summary.
        expect(result.routeInfo).toContain('▸ Route');
        expect(result.routeInfo).toContain('Transport:  car');
        // Labels now include origin/destination names (MOCK route: Paris -> Louvre).
        expect(result.routes![0].label).toBe('Route Paris to Louvre');
        expect(result.routes![0].info).toContain('Transport:  car');
      }
    });

    it('should give each alternative its own color and count the alternatives apart', async () => {
      const alternative = {
        points: {
          coordinates: [
            [2.3522, 48.8566],
            [2.36, 48.85],
          ],
        },
        distance: 6200,
        time: 780,
      };
      vi.mocked(routing.getRoutingApiResponse)
        .mockResolvedValueOnce({ ...MOCK_ROUTE_RESULT, alternatives: [alternative, alternative] } as any)
        .mockResolvedValueOnce(MOCK_ROUTE_RESULT as any);

      const result = await run({
        display_type: 'routing',
        zoom: 12,
        parameters: [{ ...BASE_ROUTING_PARAMS, number_of_routes: 3 }, BASE_ROUTING_PARAMS],
      });

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.routes!.map((route) => [route.label, route.color, route.alternative ?? false])).toEqual([
          ['Route Paris to Louvre', '#3d9bff', false],
          ['Route Paris to Louvre - Alternative 1', '#34d399', true],
          ['Route Paris to Louvre - Alternative 2', '#f59e0b', true],
          ['Route Paris to Louvre', '#e53935', false],
        ]);
        expect(result.displayLabel).toContain('2 routes (+2 alternatives)');
      }

      vi.mocked(routing.getRoutingApiResponse)
        .mockResolvedValueOnce({ ...MOCK_ROUTE_RESULT, alternatives: [alternative] } as any)
        .mockResolvedValueOnce({ error: 'No route', status_code: 404 } as any);
      const one = await run({
        display_type: 'routing',
        zoom: 12,
        parameters: [{ ...BASE_ROUTING_PARAMS, number_of_routes: 2 }, BASE_ROUTING_PARAMS],
      });
      expect((one as any).displayLabel).toContain('1 route (+1 alternative)');
    });

    it('should render multiple isochrones as separate overlays', async () => {
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue(
        isoResults({
          points: {
            coordinates: [
              [2.33, 48.84],
              [2.37, 48.84],
              [2.37, 48.87],
            ],
          },
          distance: 5000,
          time: 600,
        })
      );
      vi.mocked(search.getLocation).mockResolvedValue(MOCK_WAYPOINT as any);

      const input: InteractiveMapParameters = {
        display_type: 'isochrone',
        zoom: 12,
        parameters: [ISO_PARAMS, { ...ISO_PARAMS, ranges: [1200] }],
      } as any;

      const result = await run(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.isochrones).toHaveLength(2);
        expect(result.isochrones![0].color).toBe('#3d9bff');
        expect(result.isochrones![1].color).toBe('#34d399');
        expect(result.displayLabel).toContain('2 isochrones');
      }
    });

    it('should merge a routing overlay and a geofence overlay of mixed types on one map', async () => {
      vi.mocked(routing.getRoutingApiResponse).mockResolvedValue(MOCK_ROUTE_RESULT as any);
      vi.mocked(geofence.getGeofenceAreas).mockResolvedValue([
        {
          id: 'g1',
          name: 'Zone',
          type_geofence: 'rectangle',
          rectangle_min_xy: [2.3, 48.8],
          rectangle_max_xy: [2.4, 48.9],
          geometry: { type: 'Rectangle', coordinates: [] },
        },
      ] as any);

      // Called directly (not via `run`) so the two entries can have different display types.
      const result = await resolveOverlayData({
        zoom: 12,
        overlayParameters: [
          { display_type: 'routing', parameters: BASE_ROUTING_PARAMS },
          { display_type: 'geofence', parameters: { geofence_ids: ['g1'] } },
        ],
      } as any);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.routes).toHaveLength(1);
        expect(result.geofences).toHaveLength(1);
        // Geofence is the second entry -> second palette color.
        expect(result.geofences![0].color).toBe('#34d399');
        expect(result.displayLabel).toContain('1 route');
        expect(result.displayLabel).toContain('1 geofence');
      }
    });

    it('should give every drawn shape its own color, even within a single entry', async () => {
      vi.mocked(routing.getRoutingApiResponse).mockResolvedValue(MOCK_ROUTE_RESULT as any);
      vi.mocked(geofence.getGeofenceAreas).mockResolvedValue([
        {
          id: 'g1',
          name: 'A',
          type_geofence: 'rectangle',
          rectangle_min_xy: [2.3, 48.8],
          rectangle_max_xy: [2.4, 48.9],
          geometry: { type: 'Rectangle', coordinates: [] },
        },
        {
          id: 'g2',
          name: 'B',
          type_geofence: 'rectangle',
          rectangle_min_xy: [2.5, 48.9],
          rectangle_max_xy: [2.6, 49.0],
          geometry: { type: 'Rectangle', coordinates: [] },
        },
      ] as any);

      // One routing entry (1 shape) + one geofence entry that yields 2 shapes = 3 shapes.
      const result = await resolveOverlayData({
        zoom: 12,
        overlayParameters: [
          { display_type: 'routing', parameters: BASE_ROUTING_PARAMS },
          { display_type: 'geofence', parameters: { geofence_ids: ['g1', 'g2'] } },
        ],
      } as any);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        const shapeColors = [result.routes![0].color, result.geofences![0].color, result.geofences![1].color];
        expect(shapeColors).toEqual(['#3d9bff', '#34d399', '#f59e0b']);
        expect(new Set(shapeColors).size).toBe(3);
      }
    });

    it('should treat a single-entry array exactly like a single overlay', async () => {
      vi.mocked(routing.getRoutingApiResponse).mockResolvedValue(MOCK_ROUTE_RESULT as any);

      const input: InteractiveMapParameters = {
        display_type: 'routing',
        zoom: 12,
        parameters: [BASE_ROUTING_PARAMS],
      } as any;

      const result = await run(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        // Single overlay keeps the legacy shape (routeCoordinates, not routes[]).
        expect(result.routeCoordinates).toBeDefined();
        expect(result.routes).toBeUndefined();
      }
    });

    it('should skip entries that fail and still render the successful ones', async () => {
      vi.mocked(routing.getRoutingApiResponse)
        .mockResolvedValueOnce({ error: 'Route failed', status_code: 500 } as any)
        .mockResolvedValue(MOCK_ROUTE_RESULT as any);

      const input: InteractiveMapParameters = {
        display_type: 'routing',
        zoom: 12,
        parameters: [BASE_ROUTING_PARAMS, BASE_ROUTING_PARAMS],
      } as any;

      const result = await run(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.routes).toHaveLength(1);
      }
    });

    it('should return an error when every entry fails to resolve', async () => {
      vi.mocked(routing.getRoutingApiResponse).mockResolvedValue({
        error: 'Route failed',
        status_code: 500,
      } as any);

      const input: InteractiveMapParameters = {
        display_type: 'routing',
        zoom: 12,
        parameters: [BASE_ROUTING_PARAMS, BASE_ROUTING_PARAMS],
      } as any;

      const result = await run(input);

      expect(result).toHaveProperty('error');
      expect((result as any).status_code).toBe(502);
    });

    it('should return a 400 error when the parameters array is empty', async () => {
      const input: InteractiveMapParameters = {
        display_type: 'location',
        zoom: 12,
        parameters: [],
      } as any;

      const result = await run(input);

      expect(result).toHaveProperty('error');
      expect((result as any).status_code).toBe(400);
      expect((result as any).error).toContain('No overlay parameters provided');
    });

    it('should tolerate a non-array overlayParameters value (treated as a single entry)', async () => {
      // Called directly (not via the `run` adapter) so overlayParameters is a single
      // object rather than an array, exercising the non-array normalization branch.
      vi.mocked(search.getLocation).mockResolvedValue(MOCK_WAYPOINT as any);

      const result = await resolveOverlayData({
        zoom: 12,
        overlayParameters: {
          display_type: 'location',
          parameters: { referenceLocation: { coordinates: { longitude: 2.3522, latitude: 48.8566 } } },
        },
      } as any);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        // Normalized to a single overlay -> legacy shape (no routes[] array).
        expect(result.markers).toBeDefined();
        expect(result.routes).toBeUndefined();
        expect(result.displayLabel).toContain('Paris');
      }
    });

    it('should fall back to [0,0] center and "Map overlays" label when overlays have no drawable geometry', async () => {
      // Two unlabeled locations resolve successfully but produce no route/isochrone
      // coordinates and no markers, so the merged coordinate list stays empty.
      vi.mocked(search.getLocation).mockResolvedValue(MOCK_WAYPOINT as any);

      const input: InteractiveMapParameters = {
        display_type: 'location',
        zoom: 12,
        parameters: [
          { referenceLocation: { coordinates: { longitude: 2.3522, latitude: 48.8566 } } },
          { referenceLocation: { coordinates: { longitude: 2.4, latitude: 48.88 } } },
        ],
      } as any;

      const result = await run(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.center).toEqual([0, 0]);
        expect(result.displayLabel).toBe('Map overlays');
        expect(result.routes).toHaveLength(0);
        expect(result.isochrones).toHaveLength(0);
        expect(result.markers).toHaveLength(0);
        expect(result.routeInfo).toBeUndefined();
      }
    });

    it('should ignore non-finite marker coordinates when computing the center', async () => {
      // First labelled location resolves with NaN coordinates; the center must be
      // derived only from the finite coordinate (never NaN / out of range).
      vi.mocked(search.getLocation)
        .mockResolvedValueOnce({ coordinates: [NaN, NaN], name: 'Bad' } as any)
        .mockResolvedValueOnce({ coordinates: [2.3522, 48.8566], name: 'Good' } as any);

      const input: InteractiveMapParameters = {
        display_type: 'location',
        zoom: 12,
        parameters: [
          { referenceLocation: { coordinates: { longitude: 0, latitude: 0 } }, label: 'Bad' },
          { referenceLocation: { coordinates: { longitude: 2.3522, latitude: 48.8566 } }, label: 'Good' },
        ],
      } as any;

      const result = await run(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.markers).toHaveLength(2);
        expect(result.center[0]).toBe(2.3522);
        expect(result.center[1]).toBe(48.8566);
        expect(Number.isNaN(result.center[0])).toBe(false);
        expect(result.displayLabel).toContain('2 markers');
      }
    });

    it('should use singular summary labels when exactly one isochrone and one marker resolve', async () => {
      // First entry fails and is skipped; only one isochrone (with one departure
      // marker) resolves, so the summary uses the singular "isochrone"/"marker" form.
      vi.mocked(isochrone.getIsochroneContent)
        .mockResolvedValueOnce({ error: 'Isochrone failed', status_code: 500 } as any)
        .mockResolvedValueOnce(
          isoResults({
            points: {
              coordinates: [
                [2.33, 48.84],
                [2.37, 48.84],
                [2.37, 48.87],
              ],
            },
            distance: 5000,
            time: 600,
          })
        );
      vi.mocked(search.getLocation).mockResolvedValue(MOCK_WAYPOINT as any);

      const input: InteractiveMapParameters = {
        display_type: 'isochrone',
        zoom: 12,
        parameters: [ISO_PARAMS, ISO_PARAMS],
      } as any;

      const result = await run(input);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.skipped).toEqual(['Overlay 1 (isochrone): Isochrone failed']);
        expect(result.details).toEqual([{ isochrones: [expect.objectContaining({ distance: 5000, time: 600 })] }]);
        expect(result.isochrones).toHaveLength(1);
        expect(result.markers).toHaveLength(1);
        expect(result.displayLabel).toBe('1 isochrone, 1 marker');
      }
    });

    it('should fall back to a numbered label when a resolved overlay has an empty display label', async () => {
      // Bare waypoints (no name/address) with reverse geocoding returning nothing
      // resolve to an empty displayLabel, exercising the `|| "Overlay N"` fallback.
      vi.mocked(search.getLocation).mockResolvedValue({ coordinates: [2.3522, 48.8566] } as any);
      vi.mocked(reverseGeocode.getReverseGeocodeContent).mockResolvedValue([] as any);

      const input: InteractiveMapParameters = {
        display_type: 'location',
        zoom: 12,
        parameters: [
          { referenceLocation: { coordinates: { longitude: 2.3522, latitude: 48.8566 } } },
          { referenceLocation: { coordinates: { longitude: 2.4, latitude: 48.88 } } },
        ],
      } as any;

      const result = await run(input);

      // Both overlays resolve (hitting the label fallback) but carry no drawable
      // geometry, so the merged map has no routes/isochrones/markers.
      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.center).toEqual([0, 0]);
        expect(result.displayLabel).toBe('Map overlays');
        expect(result.markers).toHaveLength(0);
      }
    });

    it('should skip malformed markers (missing coordinates) when merging overlays', async () => {
      // One search hit lacks coordinates entirely; the merge must drop that marker
      // instead of crashing on `m.coordinates[0]`, while keeping the valid ones.
      vi.mocked(search.getSearchContent).mockResolvedValue([
        { name: 'Broken', coordinates: undefined },
        { name: 'Good', coordinates: [2.3522, 48.8566] },
      ] as any);

      const searchParams = {
        text: 'cafes',
        reference_location: { location_text: 'Paris' },
        target: 'pois',
        locale: 'en',
        limit: 5,
      };

      const result = await resolveOverlayData({
        zoom: 12,
        overlayParameters: [
          { display_type: 'search_results', parameters: searchParams },
          { display_type: 'search_results', parameters: searchParams },
        ],
      } as any);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        // Each entry contributes 1 valid + 1 malformed marker; only the valid ones survive.
        expect(result.markers).toHaveLength(2);
        expect(result.markers!.every((m) => Array.isArray(m.coordinates))).toBe(true);
        expect(result.center).toEqual([2.3522, 48.8566]);
      }
    });
  });

  // ── path display type ──────────────────────────────────────────────────────

  describe('display_type: path', () => {
    const PATH_COORDS = [
      [2.35, 48.85],
      [2.34, 48.86],
      [2.33, 48.87],
    ];

    it('should render the supplied coordinates as a route line', async () => {
      const result = await run({
        display_type: 'path',
        zoom: 12,
        parameters: { coordinates: PATH_COORDS },
      });

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.routeCoordinates).toEqual(PATH_COORDS);
        // Endpoints are marked: origin (green) at the first point, destination (red) at the last.
        expect(result.markers).toHaveLength(2);
        expect(result.markers![0]).toMatchObject({ coordinates: [2.35, 48.85], color: '#4CAF50' });
        expect(result.markers![0].label).toContain('Origin');
        expect(result.markers![1]).toMatchObject({ coordinates: [2.33, 48.87], color: '#e53935' });
        expect(result.markers![1].label).toContain('Destination');
        // Center is the bounding-box midpoint of the path.
        expect(result.center).toEqual([2.34, 48.86]);
        expect(result.displayLabel).toBe('Path');
      }
    });

    it('should use the provided label as the display label', async () => {
      const result = await run({
        display_type: 'path',
        zoom: 12,
        parameters: { coordinates: PATH_COORDS, label: 'GPS trace' },
      });

      if (!('error' in result)) {
        expect(result.displayLabel).toBe('GPS trace');
      }
    });

    it('should merge into routes[] with a palette color on a multi-overlay map', async () => {
      // Two path entries -> multi-overlay path: each becomes a route with its own color.
      const result = await resolveOverlayData({
        zoom: 12,
        overlayParameters: [
          { display_type: 'path', parameters: { coordinates: PATH_COORDS } },
          {
            display_type: 'path',
            parameters: {
              coordinates: [
                [2.4, 48.9],
                [2.41, 48.91],
              ],
            },
          },
        ],
      } as any);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.routes).toHaveLength(2);
        expect(result.routes![0].color).toBe('#3d9bff');
        expect(result.routes![1].color).toBe('#34d399');
        expect(result.displayLabel).toContain('2 routes');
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

      const result = await run(input);

      expect(result).toHaveProperty('error');
      expect((result as any).status_code).toBe(400);
      expect((result as any).error).toContain('Unknown display_type');
    });
  });

  // ── display_type / parameters cross-validation ───────────────────────────

  describe('display_type vs parameters cross-validation', () => {
    it('should return 400 when parameters do not match the display_type', async () => {
      // Routing-shaped parameters under display_type "isochrone": the tool-level union
      // accepts them (they match RoutingParametersSchema), but the pair is invalid.
      const result = await run({
        display_type: 'isochrone',
        zoom: 12,
        parameters: BASE_ROUTING_PARAMS,
      } as any);

      expect(result).toHaveProperty('error');
      expect((result as any).status_code).toBe(400);
      expect((result as any).error).toContain('do not match display_type "isochrone"');
    });

    it('should return 400 for a mismatched entry inside a multi-overlay call', async () => {
      const result = await resolveOverlayData({
        zoom: 12,
        overlayParameters: [{ display_type: 'geofence', parameters: { coordinates: [[2.3, 48.8]] } }],
      } as any);

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('do not match display_type "geofence"');
    });

    it('should report "(root)" as the issue path when parameters are not an object at all', async () => {
      // A non-object `parameters` fails at the schema root: the zod issue has an empty
      // path, exercising the `|| '(root)'` fallback in the error message.
      const result = await run({
        display_type: 'routing',
        zoom: 12,
        parameters: 42,
      } as any);

      expect(result).toHaveProperty('error');
      expect((result as any).status_code).toBe(400);
      expect((result as any).error).toContain('do not match display_type "routing"');
      expect((result as any).error).toContain('(root)');
    });
  });

  // ── enrichWaypointIfCoordsOnly behavior ──────────────────────────────────

  describe('enrichWaypointIfCoordsOnly (via display types)', () => {
    const BARE_WAYPOINT = { coordinates: [2.3522, 48.8566] as [number, number] } as any;
    const REVERSE_GEOCODED = {
      coordinates: [2.3522, 48.8566] as [number, number],
      name: 'Reverse-Geocoded Place',
      address: { 'street name': 'Some Street', city: 'Paris', country: 'France' },
    };

    it('should call reverse geocode when location waypoint has only coordinates', async () => {
      vi.mocked(search.getLocation).mockResolvedValue(BARE_WAYPOINT);
      vi.mocked(reverseGeocode.getReverseGeocodeContent).mockResolvedValue([REVERSE_GEOCODED] as any);

      const input: InteractiveMapParameters = {
        display_type: 'location',
        zoom: 12,
        parameters: { referenceLocation: { coordinates: { latitude: 48.8566, longitude: 2.3522 } } },
      } as any;

      const result = await run(input);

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

      await run(input);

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

      await run(input);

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

      const result = await run(input);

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

      const result = await run(input);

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

      const result = await run(input);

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

      const result = await run(input);

      expect(reverseGeocode.getReverseGeocodeContent).toHaveBeenCalledTimes(2);
      if (!('error' in result)) {
        expect(result.markers![0].label).toContain('Reverse-Geocoded Place');
      }
    });

    it('should reverse geocode routing waypoints that only have "Input ... coordinates" placeholder names', async () => {
      vi.mocked(routing.getRoutingApiResponse).mockResolvedValue({
        ...MOCK_ROUTE_RESULT,
        waypoints: [
          { coordinates: [2.3522, 48.8566] as [number, number], name: 'Input origin coordinates' },
          { coordinates: [2.4, 48.88] as [number, number], name: 'Input destination coordinates' },
        ],
      } as any);
      vi.mocked(reverseGeocode.getReverseGeocodeContent).mockResolvedValue([REVERSE_GEOCODED] as any);

      const input: InteractiveMapParameters = {
        display_type: 'routing',
        zoom: 12,
        parameters: BASE_ROUTING_PARAMS,
      } as any;

      const result = await run(input);

      // Placeholder names are treated as "no name", so both waypoints are reverse-geocoded.
      expect(reverseGeocode.getReverseGeocodeContent).toHaveBeenCalledTimes(2);
      if (!('error' in result)) {
        expect(result.markers![0].label).toContain('Reverse-Geocoded Place');
        expect(result.markers![0].label).not.toContain('Input origin');
        expect(result.markers![1].label).not.toContain('Input destination');
      }
    });

    it('should never display "Input ... coordinates" placeholder names even if reverse geocode returns nothing', async () => {
      vi.mocked(routing.getRoutingApiResponse).mockResolvedValue({
        ...MOCK_ROUTE_RESULT,
        waypoints: [
          { coordinates: [2.3522, 48.8566] as [number, number], name: 'Input origin coordinates' },
          { coordinates: [2.4, 48.88] as [number, number], name: 'Input destination coordinates' },
        ],
      } as any);
      vi.mocked(reverseGeocode.getReverseGeocodeContent).mockResolvedValue([] as any);

      const input: InteractiveMapParameters = {
        display_type: 'routing',
        zoom: 12,
        parameters: BASE_ROUTING_PARAMS,
      } as any;

      const result = await run(input);

      if (!('error' in result)) {
        expect(result.markers![0].label).not.toContain('Input origin');
        expect(result.markers![1].label).not.toContain('Input destination');
      }
    });

    it('should enrich isochrone departure when provided as bare coordinates', async () => {
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue(
        isoResults({
          points: { coordinates: [[2.33, 48.84]] },
          distance: 1000,
          time: 600,
        })
      );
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

      const result = await run(input);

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

      const result = await run(input);

      expect(reverseGeocode.getReverseGeocodeContent).toHaveBeenCalledTimes(1);
      if (!('error' in result)) {
        expect(result.markers![0].label).toContain('Reverse-Geocoded Place');
      }
    });
  });
});
