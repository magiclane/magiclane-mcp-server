/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StaticMapRenderTool } from '../../src/tools/static-map-render-tool.js';
import * as routing from '../../src/services/routing.js';
import * as isochrone from '../../src/services/isochrone.js';
import * as roundTrip from '../../src/services/round-trip.js';
import * as staticMapRender from '../../src/services/static-map-render.js';

vi.mock('../../src/services/routing.js');
vi.mock('../../src/services/isochrone.js');
vi.mock('../../src/services/round-trip.js');
vi.mock('../../src/services/static-map-render.js');

describe('StaticMapRenderTool', () => {
  let tool: StaticMapRenderTool;

  beforeEach(() => {
    tool = new StaticMapRenderTool();
    vi.clearAllMocks();
  });

  it('should have correct metadata', () => {
    expect(tool.name).toBe('static_map_render');
    expect(tool.description).toContain('Render visual map images');
    expect(tool.inputSchema).toBeDefined();
    expect(tool.annotations).toBeDefined();
    expect(tool.annotations.title).toBe('Static Map Render');
  });

  describe('execute', () => {
    it('should return image response on success', async () => {
      const mockImageData = new Uint8Array([137, 80, 78, 71]); // PNG header
      const mockInfo = { distance: 12.3, time: 0.5, instructions: [], waypoints: [] };
      vi.mocked(routing.getRoutingFrame).mockResolvedValue({ image: mockImageData, info: mockInfo } as any);

      const result = await (tool as any).run({
        render_type: 'routing',
        parameters: {
          origin: { coordinates: { longitude: 0, latitude: 0 } },
          destination: { coordinates: { longitude: 1, latitude: 1 } },
          transport: 'car',
          type: 'fastest',
          locale: 'en',
          avoid: [],
          number_of_routes: 1,
          details: 'full',
          terrain: false,
          fitness_factor: 0.5,
          accurate_approach: false,
          departure_time: 0,
          intermediate_waypoints: [],
        },
      });

      expect(result.content[0].type).toBe('image');
      expect(result.content[0]).toHaveProperty('data');
      expect(result.content[0]).toHaveProperty('mimeType', 'image/png');
      // The route details are returned alongside the image as a JSON text block,
      // so no separate route call is needed.
      expect(result.content[1].type).toBe('text');
      expect(JSON.parse(result.content[1].text)).toEqual(mockInfo);
    });

    it('should handle error responses', async () => {
      vi.mocked(routing.getRoutingFrame).mockResolvedValue({
        error: 'Rendering failed',
      } as any);

      const result = await (tool as any).run({
        render_type: 'routing',
        parameters: {
          origin: { coordinates: { longitude: 0, latitude: 0 } },
          destination: { coordinates: { longitude: 1, latitude: 1 } },
          transport: 'car',
          type: 'fastest',
          locale: 'en',
          avoid: [],
          number_of_routes: 1,
          details: 'full',
          terrain: false,
          fitness_factor: 0.5,
          accurate_approach: false,
          departure_time: 0,
          intermediate_waypoints: [],
        },
      });

      expect(result.content[0].type).toBe('text');
      expect(result.content[0].text).toContain('Rendering failed');
    });

    it('should handle missing image data', async () => {
      vi.mocked(routing.getRoutingFrame).mockResolvedValue(null as any);

      const result = await (tool as any).run({
        render_type: 'routing',
        parameters: {
          origin: { coordinates: { longitude: 0, latitude: 0 } },
          destination: { coordinates: { longitude: 1, latitude: 1 } },
          transport: 'car',
          type: 'fastest',
          locale: 'en',
          avoid: [],
          number_of_routes: 1,
          details: 'full',
          terrain: false,
          fitness_factor: 0.5,
          accurate_approach: false,
          departure_time: 0,
          intermediate_waypoints: [],
        },
      });

      expect(result.content[0].type).toBe('text');
      expect(result.content[0].text).toContain('No image data available.');
    });

    it('should handle service exceptions', async () => {
      vi.mocked(routing.getRoutingFrame).mockRejectedValue(new Error('Service unavailable'));

      await expect(
        (tool as any).run({
          render_type: 'routing',
          parameters: {
            origin: { coordinates: { longitude: 0, latitude: 0 } },
            destination: { coordinates: { longitude: 1, latitude: 1 } },
            transport: 'car',
            type: 'fastest',
            locale: 'en',
            avoid: [],
            number_of_routes: 1,
            details: 'full',
            terrain: false,
            fitness_factor: 0.5,
            accurate_approach: false,
            departure_time: 0,
            intermediate_waypoints: [],
          },
        })
      ).rejects.toThrow('Service unavailable');
    });

    it('should render isochrone maps', async () => {
      const mockImageData = new Uint8Array([137, 80, 78, 71]);
      vi.mocked(isochrone.getIsochroneFrame).mockResolvedValue({ image: mockImageData, info: {} } as any);

      const result = await (tool as any).run({
        render_type: 'isochrone',
        parameters: {
          transport: 'car',
          type: 'fastest',
          departure: { coordinates: { longitude: 13.405, latitude: 52.52 } },
          ranges: [600, 1200, 1800],
          locale: 'en',
          avoid: [],
        },
      });

      expect(result.content[0].type).toBe('image');
      expect(isochrone.getIsochroneFrame).toHaveBeenCalled();
    });

    it('should handle isochrone rendering errors', async () => {
      vi.mocked(isochrone.getIsochroneFrame).mockResolvedValue({
        error: 'No isochrone data returned',
        status_code: 404,
      } as any);

      const result = await (tool as any).run({
        render_type: 'isochrone',
        parameters: {
          transport: 'car',
          type: 'fastest',
          departure: { coordinates: { longitude: 0, latitude: 0 } },
          ranges: [600],
          locale: 'en',
        },
      });

      expect(result.content[0].type).toBe('text');
      expect(result.content[0].text).toContain('No isochrone data returned');
    });

    it('should render round trip maps', async () => {
      const mockImageData = new Uint8Array([137, 80, 78, 71]);
      vi.mocked(roundTrip.getRoundTripFrame).mockResolvedValue({ image: mockImageData, info: {} } as any);

      const result = await (tool as any).run({
        render_type: 'round_trip',
        parameters: {
          transport: 'bike',
          type: 'fastest',
          departure: { coordinates: { longitude: 4.9041, latitude: 52.3676 } },
          range: 1800,
          locale: 'en',
          avoid: [],
          profile: 'city',
          number_of_routes: 1,
          terrain: false,
          departure_time: 0,
          random_seed: 0,
          hillskip: 0,
        },
      });

      expect(result.content[0].type).toBe('image');
      expect(roundTrip.getRoundTripFrame).toHaveBeenCalled();
    });

    it('should handle round trip rendering errors', async () => {
      vi.mocked(roundTrip.getRoundTripFrame).mockResolvedValue({
        error: 'Unable to compute round trip route',
        status_code: 404,
      } as any);

      const result = await (tool as any).run({
        render_type: 'round_trip',
        parameters: {
          transport: 'car',
          type: 'fastest',
          departure: { coordinates: { longitude: 0, latitude: 0 } },
          range: 1000,
          locale: 'en',
        },
      });

      expect(result.content[0].type).toBe('text');
      expect(result.content[0].text).toContain('Unable to compute round trip route');
    });

    it('should render simple static maps with corners', async () => {
      const mockImageData = new Uint8Array([137, 80, 78, 71]);
      vi.mocked(staticMapRender.getRenderedMap).mockResolvedValue(mockImageData);

      const result = await (tool as any).run({
        render_type: 'map_location',
        parameters: {
          corners: [-0.13, 51.495, -0.125, 51.505],
          width: 800,
          height: 600,
        },
      });

      expect(result.content[0].type).toBe('image');
      expect(staticMapRender.getRenderedMap).toHaveBeenCalled();
    });

    it('should render simple static maps with around_location', async () => {
      const mockImageData = new Uint8Array([137, 80, 78, 71]);
      vi.mocked(staticMapRender.getRenderedMap).mockResolvedValue(mockImageData);

      const result = await (tool as any).run({
        render_type: 'map_location',
        parameters: {
          around_location: {
            referenceLocation: {
              coordinates: { longitude: 2.3522, latitude: 48.8566 },
            },
            distance: 1000,
          },
          width: 800,
          height: 600,
        },
      });

      expect(result.content[0].type).toBe('image');
      expect(staticMapRender.getRenderedMap).toHaveBeenCalled();
    });

    it('should handle simple map rendering errors', async () => {
      vi.mocked(staticMapRender.getRenderedMap).mockResolvedValue({
        error: 'No valid rendering parameters provided',
      } as any);

      const result = await (tool as any).run({
        render_type: 'map_location',
        parameters: {
          width: 800,
          height: 600,
        },
      });

      expect(result.content[0].type).toBe('text');
      expect(result.content[0].text).toContain('No valid rendering parameters provided');
    });

    it('should handle unsupported render types', async () => {
      const result = await (tool as any).run({
        render_type: 'invalid_type',
        parameters: {},
      });

      expect(result.content[0].type).toBe('text');
      expect(result.content[0].text).toContain('Unsupported render type');
    });

    it('should handle missing data in isochrone response', async () => {
      vi.mocked(isochrone.getIsochroneFrame).mockResolvedValue(null as any);

      const result = await (tool as any).run({
        render_type: 'isochrone',
        parameters: {
          transport: 'car',
          type: 'fastest',
          departure: { coordinates: { longitude: 10, latitude: 50 } },
          ranges: [600],
          locale: 'en',
        },
      });

      expect(result.content[0].type).toBe('text');
      expect(result.content[0].text).toContain('No image data available');
    });

    it('should handle missing data in round trip response', async () => {
      vi.mocked(roundTrip.getRoundTripFrame).mockResolvedValue(null as any);

      const result = await (tool as any).run({
        render_type: 'round_trip',
        parameters: {
          transport: 'bike',
          type: 'fastest',
          departure: { coordinates: { longitude: 10, latitude: 50 } },
          range: 1800,
          locale: 'en',
        },
      });

      expect(result.content[0].type).toBe('text');
      expect(result.content[0].text).toContain('No image data available');
    });

    it('should handle missing data in static map response', async () => {
      vi.mocked(staticMapRender.getRenderedMap).mockResolvedValue(null as any);

      const result = await (tool as any).run({
        render_type: 'map_location',
        parameters: {
          corners: [0, 0, 1, 1],
          width: 800,
          height: 600,
        },
      });

      expect(result.content[0].type).toBe('text');
      expect(result.content[0].text).toContain('No image data available');
    });

    it('should return PNG format by default for routing', async () => {
      const mockImageData = new Uint8Array([137, 80, 78, 71]);
      vi.mocked(routing.getRoutingFrame).mockResolvedValue({ image: mockImageData, info: {} } as any);

      const result = await (tool as any).run({
        render_type: 'routing',
        parameters: {
          origin: { coordinates: { longitude: 0, latitude: 0 } },
          destination: { coordinates: { longitude: 1, latitude: 1 } },
          transport: 'car',
          type: 'fastest',
        },
      });

      expect(result.content[0].mimeType).toBe('image/png');
    });

    it('should return JPEG format when specified', async () => {
      const mockImageData = new Uint8Array([255, 216, 255, 224]); // JPEG header
      vi.mocked(routing.getRoutingFrame).mockResolvedValue({ image: mockImageData, info: {} } as any);

      const result = await (tool as any).run({
        render_type: 'routing',
        output_format: 'image/jpeg',
        parameters: {
          origin: { coordinates: { longitude: 0, latitude: 0 } },
          destination: { coordinates: { longitude: 1, latitude: 1 } },
          transport: 'car',
          type: 'fastest',
        },
      });

      expect(result.content[0].mimeType).toBe('image/jpeg');
    });

    it('should return WebP format when specified', async () => {
      const mockImageData = new Uint8Array([82, 73, 70, 70]); // RIFF header for WebP
      vi.mocked(isochrone.getIsochroneFrame).mockResolvedValue({ image: mockImageData, info: {} } as any);

      const result = await (tool as any).run({
        render_type: 'isochrone',
        output_format: 'image/webp',
        parameters: {
          transport: 'car',
          type: 'fastest',
          departure: { coordinates: { longitude: 13.405, latitude: 52.52 } },
          ranges: [600],
        },
      });

      expect(result.content[0].mimeType).toBe('image/webp');
    });

    it('should handle output_format for round trip renders', async () => {
      const mockImageData = new Uint8Array([255, 216, 255, 224]);
      vi.mocked(roundTrip.getRoundTripFrame).mockResolvedValue({ image: mockImageData, info: {} } as any);

      const result = await (tool as any).run({
        render_type: 'round_trip',
        output_format: 'image/jpeg',
        parameters: {
          transport: 'bike',
          type: 'fastest',
          departure: { coordinates: { longitude: 4.9041, latitude: 52.3676 } },
          range: 1800,
        },
      });

      expect(result.content[0].mimeType).toBe('image/jpeg');
    });

    it('should handle output_format for map_location renders', async () => {
      const mockImageData = new Uint8Array([82, 73, 70, 70]);
      vi.mocked(staticMapRender.getRenderedMap).mockResolvedValue(mockImageData);

      const result = await (tool as any).run({
        render_type: 'map_location',
        output_format: 'image/webp',
        parameters: {
          corners: [-0.13, 51.495, -0.125, 51.505],
          width: 800,
          height: 600,
        },
      });

      expect(result.content[0].mimeType).toBe('image/webp');
    });
  });
});
