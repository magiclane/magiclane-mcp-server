/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { InteractiveMapTool } from '../../src/tools/interactive-map-tool.js';
import * as extAppsServer from '@modelcontextprotocol/ext-apps/server';
import * as interactiveMapService from '../../src/services/interactive-map.js';

const RESOURCE_URI = 'ui://magiclane/interactive-map.html';
const MIME_TYPE = 'application/vnd.mcp.app+html';
const MOCK_API_KEY = 'test-api-key-123';

const MOCK_HTML = [
  '<!DOCTYPE html><html><head>',
  '<link href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css" rel="stylesheet" />',
  '<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>',
  '</head><body><script>',
  `const tilesURL = 'https://api.magiclane.net/api/v1/tiles/{z}/{x}/{y}.mvt?authToken=${MOCK_API_KEY}';`,
  "mcpRequest('ui/initialize', {});",
  "send('ui/notifications/initialized', {});",
  "send('ui/notifications/size-changed', {});",
  "if (msg.method === 'ui/notifications/tool-input') {}",
  '</script></body></html>',
].join('\n');

const VALID_INPUT = {
  zoom: 14,
  overlayParameters: [
    {
      display_type: 'location' as const,
      parameters: {
        referenceLocation: {
          coordinates: { latitude: 48.8566, longitude: 2.3522 },
        },
      },
    },
  ],
};

// Mock the ext-apps server module
// NOTE: vi.mock factories are hoisted, so top-level constants cannot be referenced here.
vi.mock('@modelcontextprotocol/ext-apps/server', () => ({
  registerAppTool: vi.fn(),
  registerAppResource: vi.fn(),
  RESOURCE_MIME_TYPE: 'application/vnd.mcp.app+html',
}));

// Mock the env config so tests don't need a real API key
// NOTE: vi.mock factories are hoisted, so top-level constants cannot be referenced here.
vi.mock('../../src/config/env.js', () => ({
  config: {
    MAGICLANE_API_KEY: 'test-api-key-123',
    HTTP_TIMEOUT_SECONDS: 30,
  },
}));

// Mock getInteractiveMapHtml to avoid real API calls during tests
vi.mock('../../src/apps/interactive-map-html.js', () => ({
  getInteractiveMapHtml: vi.fn(),
}));

// Mock search service so location resolution doesn't make real API calls
vi.mock('../../src/services/search.js', () => ({
  getCoordinateLocation: vi.fn(),
  getSearchContent: vi.fn(),
  getLocation: vi.fn(),
}));

import { getInteractiveMapHtml } from '../../src/apps/interactive-map-html.js';
import * as search from '../../src/services/search.js';

/** Helper: call installTo and return the registered resource + tool handlers */
function installAndGetHandlers(tool: InteractiveMapTool) {
  const mockServer = { server: { sendLoggingMessage: vi.fn() } } as any;
  tool.installTo(mockServer);
  // Cast to `any`: the SDK uses generic overloads that TypeScript can't statically resolve
  // through vi.mocked(), so the inferred types for args/return are unusable without casts.

  const resourceHandler = vi.mocked(extAppsServer.registerAppResource).mock.calls[0][4] as any;

  const toolHandler = vi.mocked(extAppsServer.registerAppTool).mock.calls[0][3] as any;
  return { mockServer, resourceHandler, toolHandler };
}

describe('InteractiveMapTool', () => {
  let tool: InteractiveMapTool;

  beforeEach(() => {
    tool = new InteractiveMapTool();
    vi.clearAllMocks();
    vi.mocked(getInteractiveMapHtml).mockReturnValue(MOCK_HTML);
    vi.mocked(search.getCoordinateLocation).mockResolvedValue([2.3522, 48.8566] as any);
    vi.mocked(search.getLocation).mockResolvedValue({ name: 'Test Location', coordinates: [2.3522, 48.8566] } as any);
  });

  // ── Static properties ────────────────────────────────────────────────────

  describe('properties', () => {
    it('should have the correct tool name', () => {
      expect(tool.name).toBe('interactive_map');
    });

    it('should describe MagicLane vector tiles in the description', () => {
      expect(tool.description).toContain('MagicLane vector tiles');
    });

    it('should describe MapLibre GL in the description', () => {
      expect(tool.description).toContain('MapLibre GL');
    });

    it('should have correct annotations', () => {
      expect(tool.annotations.title).toBe('Interactive Map');
      expect(tool.annotations.readOnlyHint).toBe(true);
      expect(tool.annotations.openWorldHint).toBe(true);
    });
  });

  // ── Registration (installTo) ─────────────────────────────────────────────

  describe('installTo', () => {
    it('should register the app resource with the correct URI and MIME type', () => {
      const mockServer = { server: { sendLoggingMessage: vi.fn() } } as any;
      tool.installTo(mockServer);

      expect(extAppsServer.registerAppResource).toHaveBeenCalledWith(
        mockServer,
        'widget_ui',
        RESOURCE_URI,
        {},
        expect.any(Function)
      );
    });

    it('should register the app tool with correct name, title, and _meta resourceUri', () => {
      const mockServer = { server: { sendLoggingMessage: vi.fn() } } as any;
      tool.installTo(mockServer);

      expect(extAppsServer.registerAppTool).toHaveBeenCalledWith(
        mockServer,
        'interactive_map',
        expect.objectContaining({
          title: 'Interactive Map',
          description: expect.any(String),
          inputSchema: expect.any(Object),
          _meta: { ui: { resourceUri: RESOURCE_URI } },
        }),
        expect.any(Function)
      );
    });

    it('should expose zoom and overlayParameters in the input schema', () => {
      const mockServer = { server: { sendLoggingMessage: vi.fn() } } as any;
      tool.installTo(mockServer);

      const { inputSchema } = vi.mocked(extAppsServer.registerAppTool).mock.calls[0][2] as any;
      expect(inputSchema).toHaveProperty('zoom');
      expect(inputSchema).toHaveProperty('overlayParameters');
    });

    it('should return a no-op RegisteredTool with callable remove()', () => {
      const mockServer = { server: { sendLoggingMessage: vi.fn() } } as any;
      const registered = tool.installTo(mockServer);

      expect(() => registered.remove()).not.toThrow();
    });

    it('should return a no-op RegisteredTool with callable update()', () => {
      const mockServer = { server: { sendLoggingMessage: vi.fn() } } as any;
      const registered = tool.installTo(mockServer);

      expect(() => (registered as any).update()).not.toThrow();
    });
  });

  // ── HTML resource handler ────────────────────────────────────────────────

  describe('resource handler', () => {
    it('should return HTML with the API key embedded in the tile URL', async () => {
      const { resourceHandler, toolHandler } = installAndGetHandlers(tool);
      await toolHandler(VALID_INPUT);
      const result = await resourceHandler({} as any);

      expect(result.contents[0].text).toContain(MOCK_API_KEY);
    });

    it('should include the MagicLane tile endpoint in the HTML', async () => {
      const { resourceHandler, toolHandler } = installAndGetHandlers(tool);
      await toolHandler(VALID_INPUT);
      const result = await resourceHandler({} as any);

      expect(result.contents[0].text).toContain('api.magiclane.net/api/v1/tiles');
    });

    it('should include MapLibre GL JS in the HTML', async () => {
      const { resourceHandler, toolHandler } = installAndGetHandlers(tool);
      await toolHandler(VALID_INPUT);
      const result = await resourceHandler({} as any);

      expect(result.contents[0].text).toContain('maplibre-gl');
    });

    it('should return the correct MIME type', async () => {
      const { resourceHandler } = installAndGetHandlers(tool);
      const result = await resourceHandler({} as any);

      expect(result.contents[0].mimeType).toBe(MIME_TYPE);
    });

    it('should set the resource URI', async () => {
      const { resourceHandler } = installAndGetHandlers(tool);
      const result = await resourceHandler({} as any);

      expect(result.contents[0].uri).toBe(RESOURCE_URI);
    });

    it('should include CSP metadata with MagicLane in connectDomains', async () => {
      const { resourceHandler } = installAndGetHandlers(tool);
      const result = await resourceHandler({} as any);

      const csp = result.contents[0]._meta?.ui?.csp;
      expect(csp).toBeDefined();
      expect(csp.connectDomains).toContain('https://api.magiclane.net');
    });

    it('should include unpkg CDN in CSP resourceDomains for MapLibre', async () => {
      const { resourceHandler } = installAndGetHandlers(tool);
      const result = await resourceHandler({} as any);

      const csp = result.contents[0]._meta?.ui?.csp;
      expect(csp.resourceDomains).toContain('https://unpkg.com');
    });

    it('should include correct MCP Apps protocol method names in the HTML', async () => {
      const { resourceHandler, toolHandler } = installAndGetHandlers(tool);
      await toolHandler(VALID_INPUT);
      const result = await resourceHandler({} as any);
      const html = result.contents[0].text;

      expect(html).toContain('ui/initialize');
      expect(html).toContain('ui/notifications/initialized');
      expect(html).toContain('ui/notifications/size-changed');
      expect(html).toContain('ui/notifications/tool-input');
    });
  });

  // ── run() ────────────────────────────────────────────────────────────────

  describe('run', () => {
    it('should return a text response', async () => {
      const result = await (tool as any).run(VALID_INPUT);

      expect(result.content).toHaveLength(2);
      expect(result.content[0].type).toBe('text');
    });

    it('should include the zoom level in the response', async () => {
      const result = await (tool as any).run({
        zoom: 8,
        overlayParameters: [
          {
            display_type: 'location' as const,
            parameters: { referenceLocation: { coordinates: { latitude: 0, longitude: 0 } } },
          },
        ],
      });

      expect(result.content[0].text).toContain('zoom: 8');
    });

    it('should handle a non-array overlayParameters value without throwing', async () => {
      // overlayParameters is a single object (not an array), exercising the
      // `Array.isArray(...) ? ... : []` fallback in run().
      const result = await (tool as any).run({
        zoom: 8,
        overlayParameters: {
          display_type: 'location' as const,
          parameters: { referenceLocation: { coordinates: { latitude: 0, longitude: 0 } } },
        },
      });

      expect(result.content).toHaveLength(2);
      expect(result.content[0].type).toBe('text');
    });

    it('should include the label when provided', async () => {
      vi.mocked(search.getLocation).mockResolvedValueOnce({
        name: 'Eiffel Tower',
        coordinates: [2.3522, 48.8566],
      } as any);
      const result = await (tool as any).run({
        ...VALID_INPUT,
        overlayParameters: [
          {
            display_type: 'location' as const,
            parameters: {
              referenceLocation: { coordinates: { latitude: 48.8566, longitude: 2.3522 } },
              label: 'Eiffel Tower',
            },
          },
        ],
      });

      expect(result.content[0].text).toContain('Eiffel Tower');
    });

    it('should not include label separator when no label is provided', async () => {
      const result = await (tool as any).run(VALID_INPUT);

      // displayLabel always comes from the resolved location name, not from params.label
      expect(result.content[0].text).toContain('Test Location');
      expect(result.content[0].text).not.toContain('undefined');
    });

    it('should store generated HTML for the resource handler', async () => {
      const { resourceHandler, toolHandler } = installAndGetHandlers(tool);

      await toolHandler(VALID_INPUT);
      const result = await resourceHandler({} as any);

      expect(result.contents[0].text).toBe(MOCK_HTML);
    });

    it('should return error in run() when resolveOverlayData fails', async () => {
      vi.mocked(search.getLocation).mockResolvedValueOnce({
        error: 'Location not found',
        status_code: 404,
      } as any);

      const result = await (tool as any).run(VALID_INPUT);

      expect(result.content[0].type).toBe('text');
      const parsed = JSON.parse(result.content[0].text);
      expect(parsed.error).toBe('Location not found');
    });

    it('should use fallback displayLabel "Interactive map" when overlayData has no displayLabel', async () => {
      const spy = vi
        .spyOn(interactiveMapService, 'resolveOverlayData')
        .mockResolvedValueOnce({ center: [0, 0] as [number, number], zoom: 10, markers: [] } as any);

      const result = await (tool as any).run(VALID_INPUT);

      expect(result.content[0].text).toBe('Interactive map · zoom: 10');
      spy.mockRestore();
    });

    it('should append route/isochrone details as a JSON text block when overlayData has details', async () => {
      const details = { distance: 12.3, time: 0.5, instructions: [], waypoints: [] };
      const spy = vi.spyOn(interactiveMapService, 'resolveOverlayData').mockResolvedValueOnce({
        center: [2.3522, 48.8566] as [number, number],
        zoom: 12,
        markers: [],
        displayLabel: 'Route',
        routeInfo: 'Transport:  car',
        details,
      } as any);

      const result = await (tool as any).run(VALID_INPUT);

      // content: [displayLabel text, details JSON text, resource]
      expect(result.content).toHaveLength(3);
      expect(result.content[0].type).toBe('text');
      expect(result.content[1].type).toBe('text');
      expect(JSON.parse(result.content[1].text)).toEqual(details);
      expect(result.content[2].type).toBe('resource');
      spy.mockRestore();
    });
  });

  // ── Error handling ───────────────────────────────────────────────────────

  describe('error handling', () => {
    it('should handle errors in the registered tool handler without leaking the message', async () => {
      const { toolHandler } = installAndGetHandlers(tool);
      vi.spyOn(tool as any, 'run').mockRejectedValue(new Error('Service unavailable'));

      const result = await toolHandler(VALID_INPUT);

      expect(result.content[0].type).toBe('text');
      expect(result.isError).toBe(true);
      const parsed = JSON.parse(result.content[0].text);
      // Internal message is logged, not returned.
      expect(parsed.error).toBe('interactive_map failed due to an unexpected internal error');
    });

    it('should handle non-Error exceptions in the registered handler', async () => {
      const { toolHandler } = installAndGetHandlers(tool);

      vi.spyOn(tool as any, 'run').mockRejectedValue('string error');

      const result = await toolHandler(VALID_INPUT);

      expect(result.content[0].type).toBe('text');
      expect(result.isError).toBe(true);
      const parsed = JSON.parse(result.content[0].text);
      expect(parsed.error).toBe('interactive_map failed due to an unexpected internal error');
    });
  });
});
