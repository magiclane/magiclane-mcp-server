/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { InteractiveMapParametersSchema } from '../../src/schemas/interactive-map-parameters.js';

/** Builds a single `location` overlay entry. */
const locationEntry = (coordinates: { latitude: number; longitude: number }, label?: string) => ({
  display_type: 'location' as const,
  parameters: {
    referenceLocation: { coordinates },
    ...(label !== undefined && { label }),
  },
});

/** Wraps overlay entries into the tool input, optionally with a zoom. */
const input = (entries: unknown[], zoom?: number) => ({
  ...(zoom !== undefined ? { zoom } : {}),
  overlayParameters: entries,
});

const ROUTING_ENTRY = {
  display_type: 'routing' as const,
  parameters: {
    origin: { coordinates: { latitude: 48.8566, longitude: 2.3522 } },
    destination: { coordinates: { latitude: 51.5074, longitude: -0.1278 } },
    transport: 'car' as const,
    type: 'fastest' as const,
    avoid: [],
    locale: 'en',
    intermediate_waypoints: [],
  },
};

const ISOCHRONE_ENTRY = {
  display_type: 'isochrone' as const,
  parameters: {
    transport: 'car' as const,
    type: 'fastest' as const,
    departure: { coordinates: { latitude: 48.8566, longitude: 2.3522 } },
    ranges: [600],
    avoid: [],
    locale: 'en',
  },
};

/** Reads the parameters of the first overlay entry with a caller-supplied shape. */
const firstParams = <T>(data: { overlayParameters: Array<{ parameters: unknown }> }): T =>
  data.overlayParameters[0].parameters as T;

describe('Interactive Map Parameters Schema', () => {
  it('should validate a valid location entry with all fields', () => {
    const result = InteractiveMapParametersSchema.safeParse(
      input([locationEntry({ latitude: 48.8566, longitude: 2.3522 }, 'Eiffel Tower')], 14)
    );

    expect(result.success).toBe(true);
    if (result.success) {
      const p = firstParams<{
        referenceLocation: { coordinates?: { latitude: number; longitude: number } };
        label?: string;
      }>(result.data);
      expect(result.data.overlayParameters[0].display_type).toBe('location');
      expect(p.referenceLocation.coordinates?.latitude).toBe(48.8566);
      expect(p.referenceLocation.coordinates?.longitude).toBe(2.3522);
      expect(result.data.zoom).toBe(14);
      expect(p.label).toBe('Eiffel Tower');
    }
  });

  it('should apply default zoom value', () => {
    const result = InteractiveMapParametersSchema.safeParse(
      input([locationEntry({ latitude: 51.5074, longitude: -0.1278 })])
    );

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.zoom).toBe(12);
    }
  });

  it('should accept a minimal location entry (coordinates only)', () => {
    const result = InteractiveMapParametersSchema.safeParse(
      input([locationEntry({ latitude: 40.7128, longitude: -74.006 })])
    );

    expect(result.success).toBe(true);
    if (result.success) {
      const p = firstParams<{ referenceLocation: unknown; label?: string }>(result.data);
      expect(p.label).toBeUndefined();
    }
  });

  it('should accept referenceLocation with location text instead of coordinates', () => {
    const result = InteractiveMapParametersSchema.safeParse(
      input([
        {
          display_type: 'location' as const,
          parameters: {
            referenceLocation: {
              location: {
                text: 'Paris, France',
                target: 'addresses',
                reference_location: { location_text: 'France' },
              },
            },
          },
        },
      ])
    );

    expect(result.success).toBe(true);
    if (result.success) {
      const p = firstParams<{ referenceLocation: { coordinates?: unknown } }>(result.data);
      expect(p.referenceLocation.coordinates).toBeUndefined();
    }
  });

  it('should reject latitude out of range', () => {
    const result = InteractiveMapParametersSchema.safeParse(input([locationEntry({ latitude: 91, longitude: 0 })]));
    expect(result.success).toBe(false);
  });

  it('should reject latitude below minimum', () => {
    const result = InteractiveMapParametersSchema.safeParse(input([locationEntry({ latitude: -91, longitude: 0 })]));
    expect(result.success).toBe(false);
  });

  it('should reject longitude out of range', () => {
    const result = InteractiveMapParametersSchema.safeParse(input([locationEntry({ latitude: 0, longitude: 181 })]));
    expect(result.success).toBe(false);
  });

  it('should reject zoom level out of range', () => {
    expect(
      InteractiveMapParametersSchema.safeParse(input([locationEntry({ latitude: 0, longitude: 0 })], 17)).success
    ).toBe(false);
    expect(
      InteractiveMapParametersSchema.safeParse(input([locationEntry({ latitude: 0, longitude: 0 })], -1)).success
    ).toBe(false);
  });

  it('should accept boundary values for coordinates', () => {
    const result = InteractiveMapParametersSchema.safeParse(
      input([locationEntry({ latitude: 90, longitude: 180 })], 0)
    );

    expect(result.success).toBe(true);
    if (result.success) {
      const p = firstParams<{ referenceLocation: { coordinates?: { latitude: number; longitude: number } } }>(
        result.data
      );
      expect(p.referenceLocation.coordinates?.latitude).toBe(90);
      expect(p.referenceLocation.coordinates?.longitude).toBe(180);
      expect(result.data.zoom).toBe(0);
    }
  });

  it('should accept negative coordinate boundary values', () => {
    const result = InteractiveMapParametersSchema.safeParse(
      input([locationEntry({ latitude: -90, longitude: -180 })], 16)
    );

    expect(result.success).toBe(true);
    if (result.success) {
      const p = firstParams<{ referenceLocation: { coordinates?: { latitude: number; longitude: number } } }>(
        result.data
      );
      expect(p.referenceLocation.coordinates?.latitude).toBe(-90);
      expect(p.referenceLocation.coordinates?.longitude).toBe(-180);
      expect(result.data.zoom).toBe(16);
    }
  });

  it('should reject an entry missing display_type', () => {
    const result = InteractiveMapParametersSchema.safeParse(
      input([{ parameters: { referenceLocation: { coordinates: { latitude: 0, longitude: 0 } } } }])
    );
    expect(result.success).toBe(false);
  });

  it('should reject missing overlayParameters', () => {
    const result = InteractiveMapParametersSchema.safeParse({ zoom: 10 });
    expect(result.success).toBe(false);
  });

  it('should reject a non-array overlayParameters value', () => {
    const result = InteractiveMapParametersSchema.safeParse({
      overlayParameters: locationEntry({ latitude: 0, longitude: 0 }),
    });
    expect(result.success).toBe(false);
  });

  it('should reject an empty overlayParameters array', () => {
    const result = InteractiveMapParametersSchema.safeParse(input([]));
    expect(result.success).toBe(false);
  });

  it('should accept a routing entry', () => {
    const result = InteractiveMapParametersSchema.safeParse(input([ROUTING_ENTRY]));
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.overlayParameters[0].display_type).toBe('routing');
    }
  });

  it('should accept multiple routing entries (many routes on one map)', () => {
    const result = InteractiveMapParametersSchema.safeParse(
      input([
        ROUTING_ENTRY,
        { ...ROUTING_ENTRY, parameters: { ...ROUTING_ENTRY.parameters, type: 'shortest' as const } },
      ])
    );
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.overlayParameters).toHaveLength(2);
    }
  });

  it('should accept mixed overlay entries (route + isochrone on one map)', () => {
    const result = InteractiveMapParametersSchema.safeParse(input([ROUTING_ENTRY, ISOCHRONE_ENTRY]));
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.overlayParameters.map((o) => o.display_type)).toEqual(['routing', 'isochrone']);
    }
  });

  it('should accept a geofence entry', () => {
    const result = InteractiveMapParametersSchema.safeParse(
      input([{ display_type: 'geofence' as const, parameters: { geofence_ids: ['g1', 'g2'] } }])
    );
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.overlayParameters[0].display_type).toBe('geofence');
    }
  });

  it('should reject a composite display_type (removed)', () => {
    const result = InteractiveMapParametersSchema.safeParse(
      input([
        {
          display_type: 'composite',
          parameters: { referenceLocation: { coordinates: { latitude: 0, longitude: 0 } } },
        },
      ])
    );
    expect(result.success).toBe(false);
  });

  describe("errors name the overlay's own display_type", () => {
    const issuesOf = (entry: unknown) =>
      InteractiveMapParametersSchema.safeParse(input([entry])).error?.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));

    it('reports an invalid search category as such, not as missing geofence fields', () => {
      const issues = issuesOf({
        display_type: 'search_results',
        parameters: {
          text: 'coffee',
          target: 'pois',
          poi_categories: ['coffee'],
          reference_location: { location_text: 'Louvre, Paris' },
        },
      });

      expect(issues).toHaveLength(1);
      expect(issues?.[0].path).toBe('overlayParameters.0.parameters.poi_categories.0');
      expect(issues?.[0].message).toMatch(/^parameters of display_type "search_results": Invalid option/);
      expect(issues?.[0].message).toContain('"coffee_shop"');
      expect(issues?.[0].message).not.toContain('geofence_ids');
    });

    it('reports parameters that belong to another display type, three problems at most', () => {
      const issues = issuesOf({ display_type: 'routing', parameters: { ranges: [600], limit: 'x', zoom: {} } });

      expect(issues?.length).toBeLessThanOrEqual(3);
      expect(issues?.every((issue) => issue.message.startsWith('parameters of display_type "routing": '))).toBe(true);
      expect(issues?.map((issue) => issue.path)).toContain('overlayParameters.0.parameters.origin');
    });

    it('leaves an unknown display type, missing parameters and a non-object entry to the object schema', () => {
      expect(issuesOf({ display_type: 'heatmap', parameters: {} })?.[0].path).toBe('overlayParameters.0.display_type');
      expect(issuesOf({ display_type: 'path' })?.[0].path).toBe('overlayParameters.0.parameters');
      expect(issuesOf('routing')?.[0].path).toBe('overlayParameters.0');
      expect(issuesOf(null)?.[0].path).toBe('overlayParameters.0');
    });
  });
});
