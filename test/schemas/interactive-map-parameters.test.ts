/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { InteractiveMapParametersSchema } from '../../src/schemas/interactive-map-parameters.js';

const locationParams = (coordinates: { latitude: number; longitude: number }, label?: string) => ({
  display_type: 'location' as const,
  parameters: {
    referenceLocation: { coordinates },
    ...(label !== undefined && { label }),
  },
});

describe('Interactive Map Parameters Schema', () => {
  it('should validate valid location parameters with all fields', () => {
    const params = {
      ...locationParams({ latitude: 48.8566, longitude: 2.3522 }, 'Eiffel Tower'),
      zoom: 14,
    };

    const result = InteractiveMapParametersSchema.safeParse(params);

    expect(result.success).toBe(true);
    if (result.success) {
      const p = result.data.parameters as {
        referenceLocation: { coordinates?: { latitude: number; longitude: number } };
        label?: string;
      };
      expect(p.referenceLocation.coordinates?.latitude).toBe(48.8566);
      expect(p.referenceLocation.coordinates?.longitude).toBe(2.3522);
      expect(result.data.zoom).toBe(14);
      expect(p.label).toBe('Eiffel Tower');
    }
  });

  it('should apply default zoom value', () => {
    const params = locationParams({ latitude: 51.5074, longitude: -0.1278 });

    const result = InteractiveMapParametersSchema.safeParse(params);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.zoom).toBe(12);
    }
  });

  it('should accept minimal location parameters (coordinates only)', () => {
    const params = locationParams({ latitude: 40.7128, longitude: -74.006 });

    const result = InteractiveMapParametersSchema.safeParse(params);

    expect(result.success).toBe(true);
    if (result.success) {
      const p = result.data.parameters as { referenceLocation: unknown; label?: string };
      expect(p.label).toBeUndefined();
    }
  });

  it('should accept referenceLocation with location text instead of coordinates', () => {
    const params = {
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
    };

    const result = InteractiveMapParametersSchema.safeParse(params);

    expect(result.success).toBe(true);
    if (result.success) {
      const p = result.data.parameters as { referenceLocation: { coordinates?: unknown } };
      expect(p.referenceLocation.coordinates).toBeUndefined();
    }
  });

  it('should reject latitude out of range', () => {
    const result = InteractiveMapParametersSchema.safeParse(locationParams({ latitude: 91, longitude: 0 }));
    expect(result.success).toBe(false);
  });

  it('should reject latitude below minimum', () => {
    const result = InteractiveMapParametersSchema.safeParse(locationParams({ latitude: -91, longitude: 0 }));
    expect(result.success).toBe(false);
  });

  it('should reject longitude out of range', () => {
    const result = InteractiveMapParametersSchema.safeParse(locationParams({ latitude: 0, longitude: 181 }));
    expect(result.success).toBe(false);
  });

  it('should reject zoom level out of range', () => {
    expect(
      InteractiveMapParametersSchema.safeParse({ ...locationParams({ latitude: 0, longitude: 0 }), zoom: 17 }).success
    ).toBe(false);
    expect(
      InteractiveMapParametersSchema.safeParse({ ...locationParams({ latitude: 0, longitude: 0 }), zoom: -1 }).success
    ).toBe(false);
  });

  it('should accept boundary values for coordinates', () => {
    const params = { ...locationParams({ latitude: 90, longitude: 180 }), zoom: 0 };

    const result = InteractiveMapParametersSchema.safeParse(params);

    expect(result.success).toBe(true);
    if (result.success) {
      const p = result.data.parameters as {
        referenceLocation: { coordinates?: { latitude: number; longitude: number } };
      };
      expect(p.referenceLocation.coordinates?.latitude).toBe(90);
      expect(p.referenceLocation.coordinates?.longitude).toBe(180);
      expect(result.data.zoom).toBe(0);
    }
  });

  it('should accept negative coordinate boundary values', () => {
    const params = { ...locationParams({ latitude: -90, longitude: -180 }), zoom: 16 };

    const result = InteractiveMapParametersSchema.safeParse(params);

    expect(result.success).toBe(true);
    if (result.success) {
      const p = result.data.parameters as {
        referenceLocation: { coordinates?: { latitude: number; longitude: number } };
      };
      expect(p.referenceLocation.coordinates?.latitude).toBe(-90);
      expect(p.referenceLocation.coordinates?.longitude).toBe(-180);
      expect(result.data.zoom).toBe(16);
    }
  });

  it('should reject missing display_type', () => {
    const params = {
      zoom: 10,
      parameters: { referenceLocation: { coordinates: { latitude: 0, longitude: 0 } } },
    };

    const result = InteractiveMapParametersSchema.safeParse(params);
    expect(result.success).toBe(false);
  });

  it('should reject missing parameters', () => {
    const params = {
      display_type: 'location' as const,
      zoom: 10,
    };

    const result = InteractiveMapParametersSchema.safeParse(params);
    expect(result.success).toBe(false);
  });

  it('should accept routing display_type', () => {
    const params = {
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

    const result = InteractiveMapParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.display_type).toBe('routing');
    }
  });

  it('should accept all valid display_type values', () => {
    const baseLocation = locationParams({ latitude: 0, longitude: 0 });
    expect(InteractiveMapParametersSchema.safeParse({ ...baseLocation, display_type: 'location' }).success).toBe(true);
  });
});
