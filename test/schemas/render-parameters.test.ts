/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { RenderParametersSchema } from '../../src/schemas/render-parameters.js';

describe('RenderParametersSchema', () => {
  it('should validate routing render type', () => {
    const params = {
      render_type: 'routing',
      output_format: 'image/png',
      parameters: {
        origin: {
          coordinates: { longitude: 2.3522, latitude: 48.8566 },
        },
        destination: {
          coordinates: { longitude: 4.8357, latitude: 45.764 },
        },
      },
    };

    const result = RenderParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should default output_format to image/png when omitted', () => {
    const params = {
      render_type: 'routing',
      parameters: {
        origin: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
        destination: { coordinates: { longitude: 4.8357, latitude: 45.764 } },
      },
    };

    const result = RenderParametersSchema.safeParse(params);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.output_format).toBe('image/png');
    }
  });

  it('should validate isochrone render type', () => {
    const params = {
      render_type: 'isochrone',
      output_format: 'image/jpeg',
      parameters: {
        departure: {
          coordinates: { longitude: 2.3522, latitude: 48.8566 },
        },
        ranges: [600, 1200, 1800],
      },
    };

    const result = RenderParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should validate round_trip render type', () => {
    const params = {
      render_type: 'round_trip',
      output_format: 'image/webp',
      parameters: {
        departure: {
          coordinates: { longitude: 2.3522, latitude: 48.8566 },
        },
        range: 10000,
      },
    };

    const result = RenderParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should validate map_location render type with corners', () => {
    const params = {
      render_type: 'map_location',
      output_format: 'image/png',
      parameters: {
        corners: [2.3, 48.8, 2.4, 48.9],
        width: 800,
        height: 600,
      },
    };

    const result = RenderParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should validate map_location with around_location', () => {
    const params = {
      render_type: 'map_location',
      output_format: 'image/png',
      parameters: {
        around_location: {
          referenceLocation: {
            coordinates: { longitude: 2.3522, latitude: 48.8566 },
          },
          distance: 1000,
        },
      },
    };

    const result = RenderParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should reject invalid render type', () => {
    const params = {
      render_type: 'invalid_type',
      output_format: 'image/png',
      parameters: {},
    };

    const result = RenderParametersSchema.safeParse(params);
    expect(result.success).toBe(false);
  });

  it('should reject invalid output format', () => {
    const params = {
      render_type: 'routing',
      output_format: 'image/gif',
      parameters: {
        origin: {
          coordinates: { longitude: 2.3522, latitude: 48.8566 },
        },
        destination: {
          coordinates: { longitude: 4.8357, latitude: 45.764 },
        },
      },
    };

    const result = RenderParametersSchema.safeParse(params);
    expect(result.success).toBe(false);
  });

  it('should validate with custom width and height for static_map', () => {
    const params = {
      render_type: 'map_location',
      output_format: 'image/png',
      parameters: {
        corners: [2.3, 48.8, 2.4, 48.9],
        width: 1200,
        height: 800,
      },
    };

    const result = RenderParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });
});
