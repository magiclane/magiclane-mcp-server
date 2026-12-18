/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  InteractiveMapTool,
  cspMetaFor,
  defaultSavedMapsDir,
  resourceUriFor,
  saveMapCopy,
  unsafeDirReason,
} from '../../src/tools/interactive-map-tool.js';
import * as extAppsServer from '@modelcontextprotocol/ext-apps/server';
import * as interactiveMapService from '../../src/services/interactive-map.js';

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
  "if (msg.method === 'ui/notifications/tool-result') {}",
  '</script></body></html>',
].join('\n');

// The URI carries a fingerprint of the page, so a changed page is a new resource to the host.
const RESOURCE_URI = resourceUriFor(MOCK_HTML);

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

// Mock the static template builder so tests don't build the full ~90KB document
vi.mock('../../src/apps/interactive-map-html.js', () => ({
  getInteractiveMapTemplate: vi.fn(),
}));

// Mock search service so location resolution doesn't make real API calls
vi.mock('../../src/services/search.js', () => ({
  getCoordinateLocation: vi.fn(),
  getSearchContent: vi.fn(),
  getLocation: vi.fn(),
}));

import { getInteractiveMapTemplate } from '../../src/apps/interactive-map-html.js';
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
    vi.mocked(getInteractiveMapTemplate).mockReturnValue(MOCK_HTML);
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
    it('should serve the static template (API key embedded) without any prior tool call', async () => {
      // The resource is static: resources/read must return the full template even before
      // the tool is ever called (the bug this fixes returned an empty document here).
      const { resourceHandler } = installAndGetHandlers(tool);
      const result = await resourceHandler({} as any);

      expect(result.contents[0].text).toContain(MOCK_API_KEY);
    });

    it('should embed the latest call overlay in the resource for hosts without tool-result delivery', async () => {
      const { resourceHandler, toolHandler } = installAndGetHandlers(tool);
      await resourceHandler({} as any);
      expect(vi.mocked(getInteractiveMapTemplate)).toHaveBeenLastCalledWith(null);

      await toolHandler(VALID_INPUT);
      await resourceHandler({} as any);
      expect(vi.mocked(getInteractiveMapTemplate)).toHaveBeenLastCalledWith(
        expect.objectContaining({ center: [2.3522, 48.8566], zoom: 14 })
      );
    });

    it('should include the MagicLane tile endpoint in the HTML', async () => {
      const { resourceHandler } = installAndGetHandlers(tool);
      const result = await resourceHandler({} as any);

      expect(result.contents[0].text).toContain('api.magiclane.net/api/v1/tiles');
    });

    it('should include MapLibre GL JS in the HTML', async () => {
      const { resourceHandler } = installAndGetHandlers(tool);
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

    it('should give a changed page a different resource URI (hosts cache the page per URI)', () => {
      expect(RESOURCE_URI).toMatch(/^ui:\/\/magiclane\/interactive-map-[0-9a-f]{10}\.html$/);
      expect(resourceUriFor(MOCK_HTML)).toBe(RESOURCE_URI);
      expect(resourceUriFor(MOCK_HTML + ' ')).not.toBe(RESOURCE_URI);
    });

    it('should add a blob: source for VS Code only (its CSP otherwise blocks the map worker)', () => {
      expect(cspMetaFor('Visual Studio Code').ui.csp.resourceDomains).toContain('blob:');
      expect(cspMetaFor('Visual Studio Code - Insiders').ui.csp.resourceDomains).toContain('blob:');
      expect(cspMetaFor('claude-ai').ui.csp.resourceDomains).not.toContain('blob:');
      expect(cspMetaFor(undefined).ui.csp.resourceDomains).not.toContain('blob:');
    });

    it('should include unpkg CDN in CSP resourceDomains for MapLibre', async () => {
      const { resourceHandler } = installAndGetHandlers(tool);
      const result = await resourceHandler({} as any);

      const csp = result.contents[0]._meta?.ui?.csp;
      expect(csp.resourceDomains).toContain('https://unpkg.com');
    });

    it('should include correct MCP Apps protocol method names in the HTML', async () => {
      const { resourceHandler } = installAndGetHandlers(tool);
      const result = await resourceHandler({} as any);
      const html = result.contents[0].text;

      expect(html).toContain('ui/initialize');
      expect(html).toContain('ui/notifications/initialized');
      expect(html).toContain('ui/notifications/size-changed');
      expect(html).toContain('ui/notifications/tool-input');
      // Overlay data is now delivered via tool-result, so the widget must listen for it.
      expect(html).toContain('ui/notifications/tool-result');
    });
  });

  // ── run() ────────────────────────────────────────────────────────────────

  describe('run', () => {
    it('should return a text response and no resource content block', async () => {
      const result = await (tool as any).run(VALID_INPUT);

      // The per-call HTML is no longer returned inline; the widget reads the static
      // resource and receives data via structuredContent instead.
      expect(result.content).toHaveLength(1);
      expect(result.content[0].type).toBe('text');
      expect(result.content.some((c: any) => c.type === 'resource')).toBe(false);
    });

    it('should save a standalone copy and name it in the result when asked to', async () => {
      const dir = mkdtempSync(join(tmpdir(), 'ml-maps-test-'));
      process.env.MAGICLANE_MAP_EXPORT_DIR = dir;
      try {
        const saving = new InteractiveMapTool({ saveHtmlCopy: true });
        const result = await (saving as any).run(VALID_INPUT);

        const files = readdirSync(dir);
        expect(files).toHaveLength(1);
        expect(readFileSync(join(dir, files[0]), 'utf8')).toBe(MOCK_HTML);
        const note = result.content[result.content.length - 1].text;
        expect(note).toContain(join(dir, files[0]));
        expect(note).toContain('Never build another map page yourself');
        // The map's download button names this file where the app cannot save one itself.
        expect(result._meta['magiclane/overlay'].savedCopy).toBe(join(dir, files[0]));
        expect(result.structuredContent).not.toHaveProperty('savedCopy');
        // The page was built with the overlay embedded.
        expect(vi.mocked(getInteractiveMapTemplate)).toHaveBeenLastCalledWith(
          expect.objectContaining({ center: [2.3522, 48.8566] })
        );
      } finally {
        delete process.env.MAGICLANE_MAP_EXPORT_DIR;
        rmSync(dir, { recursive: true, force: true });
      }
    });

    it.each([
      ['an Error', new Error('disk full'), 'disk full'],
      ['a non-Error value', 'read-only folder', 'read-only folder'],
    ])('should still return the map when saving the copy fails with %s', async (_label, failure, reason) => {
      const saving = new InteractiveMapTool({ saveHtmlCopy: true });
      const log = vi.spyOn(saving as any, 'log');
      // The copy is built (and written) only after the overlay is resolved.
      vi.mocked(getInteractiveMapTemplate).mockImplementationOnce(() => {
        throw failure;
      });

      const result = await (saving as any).run(VALID_INPUT);

      expect(result.isError).toBeUndefined();
      expect(result.structuredContent).toMatchObject({ center: [2.3522, 48.8566] });
      expect(result.content.some((c: any) => c.text.includes('Standalone copy'))).toBe(false);
      expect(log).toHaveBeenCalledWith('warning', `Could not save a standalone copy of the map: ${reason}`);
    });

    it('should save into the private default folder when no export dir is set', () => {
      const tempRoot = mkdtempSync(join(tmpdir(), 'ml-tmp-test-'));
      // The default is the temp folder on Windows/macOS (os.tmpdir() reads TMPDIR, TEMP or TMP)
      // and the cache folder elsewhere (XDG_CACHE_HOME); point all of them at the test folder so
      // the user's real folders (and saved maps) are left alone.
      const saved = { ...process.env };
      delete process.env.MAGICLANE_MAP_EXPORT_DIR;
      process.env.TMPDIR = process.env.TEMP = process.env.TMP = process.env.XDG_CACHE_HOME = tempRoot;
      try {
        const file = saveMapCopy('<html>default</html>');

        expect(file.startsWith(join(tempRoot, 'magiclane-maps'))).toBe(true);
        expect(readFileSync(file, 'utf8')).toBe('<html>default</html>');
      } finally {
        for (const key of ['MAGICLANE_MAP_EXPORT_DIR', 'TMPDIR', 'TEMP', 'TMP', 'XDG_CACHE_HOME']) {
          if (saved[key] === undefined) delete process.env[key];
          else process.env[key] = saved[key];
        }
        rmSync(tempRoot, { recursive: true, force: true });
      }
    });

    it('should use the per-user temp folder on Windows and macOS and the cache folder elsewhere', () => {
      expect(defaultSavedMapsDir('win32', {})).toBe(join(tmpdir(), 'magiclane-maps'));
      expect(defaultSavedMapsDir('darwin', {})).toBe(join(tmpdir(), 'magiclane-maps'));
      expect(defaultSavedMapsDir('linux', { XDG_CACHE_HOME: '/x/cache' })).toBe(join('/x/cache', 'magiclane-maps'));
      expect(defaultSavedMapsDir('linux', {})).toBe(join(homedir(), '.cache', 'magiclane-maps'));
      expect(defaultSavedMapsDir()).toContain('magiclane-maps');
    });

    it('should accept only a real folder that belongs to the user and that not every user can write to', () => {
      const stats = (dir: boolean, uid: number, mode: number) => ({ isDirectory: () => dir, uid, mode });
      expect(unsafeDirReason(stats(true, 1000, 0o40700), 1000)).toBeNull();
      expect(unsafeDirReason(stats(true, 1000, 0o40775), 1000)).toBeNull();
      expect(unsafeDirReason(stats(false, 1000, 0o120777), 1000)).toBe('it is not a folder (or it is a link)');
      expect(unsafeDirReason(stats(true, 0, 0o41777), 1000)).toBe('it belongs to another user');
      expect(unsafeDirReason(stats(true, 1000, 0o40777), 1000)).toBe('every user can write to it');
      // No user IDs (Windows): only the folder-not-link check applies.
      expect(unsafeDirReason(stats(true, 0, 0o40777), undefined)).toBeNull();
    });

    it('should refuse a folder that belongs to another user, and write nothing there', () => {
      // Runs on every system, Windows included (which has no process.getuid): the server is made
      // to run as a user ID that cannot own the test folder.
      const dir = mkdtempSync(join(tmpdir(), 'ml-maps-test-'));
      const descriptor = Object.getOwnPropertyDescriptor(process, 'getuid');
      Object.defineProperty(process, 'getuid', { value: () => 999_999, configurable: true, writable: true });
      try {
        expect(() => saveMapCopy('<html/>', dir)).toThrow(/belongs to another user/);
        expect(readdirSync(dir)).toEqual([]);
      } finally {
        if (descriptor) Object.defineProperty(process, 'getuid', descriptor);
        else delete (process as { getuid?: unknown }).getuid;
        rmSync(dir, { recursive: true, force: true });
      }
    });

    it.skipIf(process.platform === 'win32')('should refuse a linked or world-writable folder', () => {
      const root = mkdtempSync(join(tmpdir(), 'ml-maps-test-'));
      try {
        const real = join(root, 'real');
        mkdirSync(real);
        const link = join(root, 'link');
        symlinkSync(real, link);
        expect(() => saveMapCopy('<html/>', link)).toThrow(/is a link/);

        chmodSync(real, 0o777);
        expect(() => saveMapCopy('<html/>', real)).toThrow(/every user can write to it/);
        expect(readdirSync(real)).toEqual([]);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    });

    it('should also prune copies saved by earlier versions (4-character suffix)', () => {
      const dir = mkdtempSync(join(tmpdir(), 'ml-maps-test-'));
      try {
        for (let i = 0; i < 22; i++) {
          writeFileSync(join(dir, `magiclane-map-20260101-0000${String(i).padStart(2, '0')}-abcd.html`), 'old');
        }
        const file = saveMapCopy('<html>new</html>', dir);
        const left = readdirSync(dir);
        expect(left).toHaveLength(20);
        expect(left).toContain(file.slice(dir.length + 1));
        expect(file).toMatch(/-[0-9a-f]{8}\.html$/);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });

    it('should not save copies by default, and keep only the newest saved maps', () => {
      const dir = mkdtempSync(join(tmpdir(), 'ml-maps-test-'));
      try {
        for (let i = 0; i < 23; i++) saveMapCopy(`<html>${i}</html>`, dir);
        expect(readdirSync(dir).length).toBeLessThanOrEqual(20);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });

    it('should name the overlays that could not be drawn, for the model and in structuredContent', async () => {
      const spy = vi.spyOn(interactiveMapService, 'resolveOverlayData').mockResolvedValueOnce({
        center: [2.35, 48.85] as [number, number],
        zoom: 10,
        markers: [],
        displayLabel: '1 route',
        skipped: ['Overlay 2 (routing): HTTP error: 422 Unprocessable Entity'],
      } as any);

      const result = await (tool as any).run(VALID_INPUT);

      expect(result.content[1].text).toBe(
        'Not drawn (tell the user): Overlay 2 (routing): HTTP error: 422 Unprocessable Entity'
      );
      expect(result.structuredContent.skipped).toEqual(['Overlay 2 (routing): HTTP error: 422 Unprocessable Entity']);
      spy.mockRestore();
    });

    it('should say that a map with a line or an area is fitted to it, and give the zoom otherwise', async () => {
      const text = async (overlay: object): Promise<string> => {
        const spy = vi.spyOn(interactiveMapService, 'resolveOverlayData').mockResolvedValueOnce({
          center: [2.35, 48.85],
          zoom: 10,
          markers: [],
          displayLabel: 'Map',
          ...overlay,
        } as any);
        const result = await (tool as any).run(VALID_INPUT);
        spy.mockRestore();
        return result.content[0].text;
      };
      const line = [
        [2.35, 48.85],
        [2.36, 48.86],
      ];

      for (const overlay of [
        { routeCoordinates: line },
        { isochroneCoordinates: line },
        { routes: [{ coordinates: line }] },
        { isochrones: [{ coordinates: line }] },
        { geofences: [{ coordinates: line }] },
      ]) {
        expect(await text(overlay)).toMatch(/^Map · view fitted to the drawn data\. /);
      }
      expect(await text({})).toMatch(/^Map · zoom: 10\. /);
      expect(await text({ routes: [] })).toMatch(/^Map · zoom: 10\. /);
    });

    it('should deliver the overlay render data via structuredContent', async () => {
      const spy = vi.spyOn(interactiveMapService, 'resolveOverlayData').mockResolvedValueOnce({
        center: [2.3522, 48.8566] as [number, number],
        zoom: 12,
        markers: [{ coordinates: [2.3522, 48.8566], label: 'X', color: '#e53935' }],
        displayLabel: 'X',
      } as any);

      const result = await (tool as any).run(VALID_INPUT);

      expect(result.structuredContent).toMatchObject({
        center: [2.3522, 48.8566],
        zoom: 12,
        displayLabel: 'X',
      });
      expect(result.structuredContent.markers).toHaveLength(1);
      spy.mockRestore();
    });

    it('should keep geometry out of structuredContent and send it to the widget in _meta', async () => {
      const routeCoordinates = [
        [2.3522219, 48.8566144],
        [2.3601234, 48.8612345],
      ];
      const spy = vi.spyOn(interactiveMapService, 'resolveOverlayData').mockResolvedValueOnce({
        center: [2.35, 48.85] as [number, number],
        zoom: 10,
        routeCoordinates,
        isochroneCoordinates: routeCoordinates,
        routes: [{ coordinates: routeCoordinates, color: '#3d9bff', label: 'R' }],
        isochrones: [{ coordinates: routeCoordinates, color: '#a855f7', label: 'I' }],
        geofences: [{ coordinates: routeCoordinates, color: '#f59e0b', label: 'G' }],
        markers: [],
        displayLabel: 'Route',
      } as any);

      const result = await (tool as any).run(VALID_INPUT);

      // What the model reads carries no geometry, however long the route is.
      for (const key of ['routeCoordinates', 'isochroneCoordinates', 'routes', 'isochrones', 'geofences']) {
        expect(result.structuredContent[key]).toBeUndefined();
      }
      expect(JSON.stringify(result.content)).not.toContain('48.85661');
      // The widget gets everything, rounded to 5 decimals.
      const overlay = result._meta['magiclane/overlay'];
      expect(overlay.routeCoordinates[0]).toEqual([2.35222, 48.85661]);
      expect(overlay.isochroneCoordinates).toHaveLength(2);
      expect(overlay.routes[0].coordinates[1]).toEqual([2.36012, 48.86123]);
      expect(overlay.isochrones[0].label).toBe('I');
      expect(overlay.geofences[0].coordinates).toHaveLength(2);
      expect(overlay.center).toEqual([2.35, 48.85]);
      spy.mockRestore();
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

      expect(result.content).toHaveLength(1);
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

      expect(result.content[0].text).toContain('Interactive map · zoom: 10');
      expect(result.content[0].text).toContain('do not recreate or export it');
      expect(result.structuredContent).toMatchObject({ center: [0, 0], zoom: 10 });
      expect(result.structuredContent.details).toBeUndefined();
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

      // content: [displayLabel text, details JSON text]; the map itself renders from the
      // static resource + structuredContent, so there is no inline resource block.
      expect(result.content).toHaveLength(2);
      expect(result.content[0].type).toBe('text');
      expect(result.content[1].type).toBe('text');
      expect(JSON.parse(result.content[1].text)).toEqual(details);
      expect(result.content.some((c: any) => c.type === 'resource')).toBe(false);
      // details is already a text block for the model; it must not be duplicated here.
      expect(result.structuredContent.details).toBeUndefined();
      expect(result.structuredContent).toMatchObject({ displayLabel: 'Route' });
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
