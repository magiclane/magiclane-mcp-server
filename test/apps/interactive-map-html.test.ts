/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi } from 'vitest';
import { getInteractiveMapHtml } from '../../src/apps/interactive-map-html.js';
import type { InteractiveMapOverlayData } from '../../src/apps/interactive-map-html.js';

vi.mock('../../src/config/env.js', () => ({
  config: {
    MAGICLANE_API_KEY: 'test-api-key-123',
    HTTP_TIMEOUT_SECONDS: 30,
  },
}));

const BASE_DATA: InteractiveMapOverlayData = {
  center: [2.3522, 48.8566],
  zoom: 12,
};

describe('getInteractiveMapHtml', () => {
  it('should return a valid HTML string', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(typeof html).toBe('string');
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('</html>');
  });

  it('should embed the API key in the tile URL', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('test-api-key-123');
    expect(html).toContain('authToken=test-api-key-123');
  });

  it('should embed the center longitude and latitude', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('2.3522');
    expect(html).toContain('48.8566');
  });

  it('should embed the zoom level', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('zoom: 12');
  });

  it('should include MapLibre GL JS script tag', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('maplibre-gl');
    expect(html).toContain('https://unpkg.com/maplibre-gl');
  });

  it('should include MapLibre GL JS CSS link', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('maplibre-gl.css');
  });

  it('should include the MagicLane vector tile endpoint', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('api.magiclane.net/api/v1/tiles');
  });

  it('should include MCP Apps postMessage protocol methods', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('ui/initialize');
    expect(html).toContain('ui/notifications/initialized');
    expect(html).toContain('ui/notifications/size-changed');
    expect(html).toContain('ui/notifications/tool-input');
  });

  it('should inject routeData as null when no routeCoordinates provided', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('var routeData = null;');
  });

  it('should inject isochroneData as null when no isochroneCoordinates provided', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('var isochroneData = null;');
  });

  it('should inject empty markersData when no markers provided', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('var markersData = [];');
  });

  it('should inject routeInfoData as null when no routeInfo provided', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('var routeInfoData = null;');
  });

  it('should inject route GeoJSON when routeCoordinates provided', () => {
    const data: InteractiveMapOverlayData = {
      ...BASE_DATA,
      routeCoordinates: [
        [2.35, 48.85],
        [2.36, 48.87],
      ],
    };
    const html = getInteractiveMapHtml(data);
    expect(html).toContain('"type":"LineString"');
    expect(html).toContain('"coordinates"');
    expect(html).not.toContain('var routeData = null;');
  });

  it('should inject isochrone GeoJSON when isochroneCoordinates provided', () => {
    const data: InteractiveMapOverlayData = {
      ...BASE_DATA,
      isochroneCoordinates: [
        [2.33, 48.84],
        [2.37, 48.84],
        [2.37, 48.87],
        [2.33, 48.87],
      ],
    };
    const html = getInteractiveMapHtml(data);
    expect(html).toContain('"type":"Polygon"');
    expect(html).not.toContain('var isochroneData = null;');
  });

  it('should inject serialized markers when markers provided', () => {
    const data: InteractiveMapOverlayData = {
      ...BASE_DATA,
      markers: [{ coordinates: [2.3522, 48.8566], label: 'Eiffel Tower', color: '#ff0000' }],
    };
    const html = getInteractiveMapHtml(data);
    expect(html).toContain('"label":"Eiffel Tower"');
    expect(html).toContain('"color":"#ff0000"');
    expect(html).not.toContain('var markersData = [];');
  });

  it('should inject routeInfo string when provided', () => {
    const data: InteractiveMapOverlayData = {
      ...BASE_DATA,
      routeInfo: 'Distance: 5 km\nDuration: 10 min',
    };
    const html = getInteractiveMapHtml(data);
    expect(html).toContain('Distance: 5 km');
    expect(html).not.toContain('var routeInfoData = null;');
  });

  it('should show info-btn element in the DOM', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('id="info-btn"');
  });

  it('should show info-panel element in the DOM', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('id="info-panel"');
  });

  it('should include toggleInfo function', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('function toggleInfo()');
  });

  it('should include the map container element', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('id="map"');
  });

  it('should include zoom-info element', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('id="zoom-info"');
  });

  it('should include fitBoundsFromCoords function', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('function fitBoundsFromCoords');
  });

  it('should include glyph font CDN URL', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('cdn.jsdelivr.net');
  });

  it('should include vector tile source configuration', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain("'vector-tiles'");
    expect(html).toContain("type: 'vector'");
  });

  it('should set maxZoom to 16', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('maxZoom: 16');
  });

  it('should include the MCP Apps initialize request', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain("mcpRequest('ui/initialize'");
  });

  it('should handle markers with no label or color gracefully', () => {
    const data: InteractiveMapOverlayData = {
      ...BASE_DATA,
      markers: [{ coordinates: [2.3522, 48.8566] }],
    };
    const html = getInteractiveMapHtml(data);
    expect(html).toContain('"coordinates"');
    expect(typeof html).toBe('string');
  });

  it('should handle both route and isochrone overlays simultaneously', () => {
    const data: InteractiveMapOverlayData = {
      ...BASE_DATA,
      routeCoordinates: [
        [2.35, 48.85],
        [2.36, 48.87],
      ],
      isochroneCoordinates: [
        [2.33, 48.84],
        [2.37, 48.84],
        [2.37, 48.87],
      ],
    };
    const html = getInteractiveMapHtml(data);
    expect(html).toContain('"type":"LineString"');
    expect(html).toContain('"type":"Polygon"');
  });
});
