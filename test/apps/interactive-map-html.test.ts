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

  it('should label the info panel header "Extra info"', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('>Extra info<');
    expect(html).not.toContain('>Route Info<');
  });

  it('should render structured, color-tinted info sections with a generic geofence header', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('function collectInfoSections');
    expect(html).toContain('function renderInfoPanel');
    expect(html).toContain('class="info-bullet"');
    // Geofence sections use a generic "Geofence" header (name shown only in the body).
    expect(html).toContain("header: 'Geofence'");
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

  // ── composite / multi-overlay rendering ─────────────────────────────────────

  it('should inject empty routesData, isochronesData and geofencesData arrays by default', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('var routesData = [];');
    expect(html).toContain('var isochronesData = [];');
    expect(html).toContain('var geofencesData = [];');
  });

  it('should serialize multiple routes with their colors and labels', () => {
    const data: InteractiveMapOverlayData = {
      ...BASE_DATA,
      routes: [
        {
          coordinates: [
            [2.35, 48.85],
            [2.36, 48.87],
          ],
          color: '#3d9bff',
          label: 'Route A',
        },
        {
          coordinates: [
            [2.4, 48.9],
            [2.41, 48.92],
          ],
          color: '#34d399',
          label: 'Route B',
        },
      ],
    };
    const html = getInteractiveMapHtml(data);
    expect(html).not.toContain('var routesData = [];');
    expect(html).toContain('"label":"Route A"');
    expect(html).toContain('"label":"Route B"');
    expect(html).toContain('#3d9bff');
    expect(html).toContain('#34d399');
  });

  it('should serialize multiple isochrones', () => {
    const data: InteractiveMapOverlayData = {
      ...BASE_DATA,
      isochrones: [
        {
          coordinates: [
            [2.33, 48.84],
            [2.37, 48.84],
            [2.37, 48.87],
          ],
          color: '#a855f7',
          label: '10 min',
        },
      ],
    };
    const html = getInteractiveMapHtml(data);
    expect(html).not.toContain('var isochronesData = [];');
    expect(html).toContain('"label":"10 min"');
  });

  it('should serialize geofences with their colors and labels', () => {
    const data: InteractiveMapOverlayData = {
      ...BASE_DATA,
      geofences: [
        {
          coordinates: [
            [2.3, 48.8],
            [2.4, 48.8],
            [2.4, 48.9],
            [2.3, 48.9],
            [2.3, 48.8],
          ],
          color: '#f59e0b',
          label: 'Warehouse A',
        },
      ],
    };
    const html = getInteractiveMapHtml(data);
    expect(html).not.toContain('var geofencesData = [];');
    expect(html).toContain('"label":"Warehouse A"');
    expect(html).toContain('#f59e0b');
  });

  it('should include the per-index overlay rendering loop', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    expect(html).toContain('routesData.forEach');
    expect(html).toContain('isochronesData.forEach');
    expect(html).toContain('geofencesData.forEach');
    expect(html).toContain("'route-' + idx");
    expect(html).toContain("'isochrone-' + idx");
    expect(html).toContain("'geofence-' + idx");
  });

  it('should fan overlapping route lines apart with a centred per-route line-offset', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    // Each of the three route line layers (glow/outline/line) carries a line-offset so
    // routes sharing a road render as parallel, individually visible lines.
    expect(html).toContain("'line-offset': lineOffset");
    // The offset is centred on the true path and only applied when >1 route overlaps.
    expect(html).toContain('routeCount > 1 ? (idx - (routeCount - 1) / 2) * ROUTE_OFFSET_STEP : 0');
  });

  it('should render coincident points as one lead pin with a colored halo ring per hidden point', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    // Points keep their exact coordinates; each extra point at the same spot becomes a
    // colored halo ring behind the lead pin so its color still shows.
    expect(html).toContain('function makeStackedPinElement(frontColor, ringColors)');
    expect(html).toContain("ring.style.border = '3px solid ' + ringColors[i]");
    expect(html).toContain('makeStackedPinElement(leadColor, ringColors)');
    // Markers are grouped by exact coordinate and kept index-aligned with markersData.
    expect(html).toContain('markerGroups[key].push(idx)');
    // The stacked-pin popup lists each distinct detail once (identical labels de-duplicated).
    expect(html).toContain('seenLabels');
    // The rejected approaches (fan-out and plain opacity) must not be present.
    expect(html).not.toContain('computeMarkerOffsets');
    expect(html).not.toContain('MARKER_OPACITY');
  });

  it('should render each search result with a secondary details line in the list and popup', () => {
    const html = getInteractiveMapHtml(BASE_DATA);
    // Results list renders a sub-line under the name when a marker carries details.
    expect(html).toContain('result-item-sub');
    expect(html).toContain('mk.secondary');
    // Marker popups show the name + details via the shared helper (single and stacked).
    expect(html).toContain('function markerPopupEntry(mk)');
    expect(html).toContain('markerPopupEntry(lead)');
  });
});
