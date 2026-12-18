/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { createHash, randomBytes } from 'node:crypto';
import type { Stats } from 'node:fs';
import { lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { ReadResourceResult } from '@modelcontextprotocol/sdk/types.js';
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js';
import { registerAppTool, registerAppResource } from '@modelcontextprotocol/ext-apps/server';
import { createUIResource } from '../utils/create-ui-resource.js';
import { BaseTool } from './base-tool.js';
import type { InteractiveMapParameters } from '../schemas/interactive-map-parameters.js';
import { InteractiveMapOutputSchema, InteractiveMapParametersSchema } from '../schemas/interactive-map-parameters.js';
import { getInteractiveMapTemplate } from '../apps/interactive-map-html.js';
import type { InteractiveMapOverlayData } from '../apps/interactive-map-html.js';
import { isErrorResponse } from '../types/index.js';
import { resolveOverlayData } from '../services/interactive-map.js';

/**
 * The UI resource's URI, with a fingerprint of the page in it. Hosts keep the page they
 * fetched for a URI (Claude went on showing a widget from several builds earlier, without
 * its new button), so a page that changes must get a URI that changes with it.
 */
export function resourceUriFor(template: string): string {
  const fingerprint = createHash('sha256').update(template).digest('hex').slice(0, 10);
  return `ui://magiclane/interactive-map-${fingerprint}.html`;
}

/** How many saved map copies are kept in the export folder; older ones are removed. */
const SAVED_MAPS_KEPT = 20;

/**
 * The default folder for saved map copies, private to the user on every platform.
 *
 * Windows and macOS give each user their own temp folder, so the copies go there. On Linux and
 * other Unix systems the temp folder (`/tmp`) is shared by all users, so they go to the user's
 * cache folder instead (`$XDG_CACHE_HOME`, or `~/.cache`).
 */
export function defaultSavedMapsDir(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env
): string {
  if (platform === 'win32' || platform === 'darwin') return join(tmpdir(), 'magiclane-maps');
  return join(env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'magiclane-maps');
}

/** Where standalone copies of the maps are saved: MAGICLANE_MAP_EXPORT_DIR, or the private default. */
const savedMapsDir = (): string => process.env.MAGICLANE_MAP_EXPORT_DIR || defaultSavedMapsDir();

/**
 * Says why a folder is not safe to write map copies into, or returns null when it is.
 *
 * The folder must be a real folder, not a link to one. Where the system has user IDs, it must
 * also belong to the user the server runs as and must not be writable by every user: in a folder
 * that someone else controls, they could plant links that make the server overwrite other files.
 *
 * @param stats - The folder's own `lstat` (links are not followed)
 * @param uid - The current user's ID, or undefined where the system has none (Windows)
 */
export function unsafeDirReason(
  stats: Pick<Stats, 'isDirectory' | 'uid' | 'mode'>,
  uid: number | undefined
): string | null {
  if (!stats.isDirectory()) return 'it is not a folder (or it is a link)';
  if (uid === undefined) return null;
  if (stats.uid !== uid) return 'it belongs to another user';
  if (stats.mode & 0o002) return 'every user can write to it';
  return null;
}

/**
 * Saves a standalone HTML copy of a map (the widget page with the overlay embedded) and
 * returns its path. This is the map for every app that cannot show the widget: no inline
 * app support, a blocked map engine, WebGL switched off. Any browser opens the file.
 *
 * The folder is created private (0700) and checked before writing (see unsafeDirReason), and the
 * file is created new (`wx`): a file or link already at that name makes the save fail instead of
 * being written through.
 *
 * @throws {Error} When the folder is unsafe or the file cannot be created
 */
export function saveMapCopy(html: string, dir: string = savedMapsDir()): string {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const reason = unsafeDirReason(lstatSync(dir), process.getuid?.());
  if (reason) throw new Error(`Map copies are not saved in ${dir}: ${reason}`);

  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const file = join(dir, `magiclane-map-${stamp}-${randomBytes(4).toString('hex')}.html`);
  writeFileSync(file, html, { mode: 0o600, flag: 'wx' });
  // The names sort by time: keep the newest, drop the rest (best effort). Names from earlier
  // versions end in 4 hex characters, current ones in 8.
  const saved = readdirSync(dir)
    .filter((name) => /^magiclane-map-\d{8}-\d{6}-(?:[0-9a-f]{4}){1,2}\.html$/.test(name))
    .sort();
  for (const name of saved.slice(0, Math.max(0, saved.length - SAVED_MAPS_KEPT))) {
    try {
      rmSync(join(dir, name), { force: true });
    } catch {
      // Left for the user: a file that cannot be removed is not worth failing a map over.
    }
  }
  return file;
}

/**
 * Key under the tool result's `_meta` that carries the full overlay data (geometry included)
 * for the map widget. `_meta` reaches the widget with the tool result but is not part of what
 * the model reads, so a long route's thousands of coordinates never enter the model's context
 * (a 270 km route is ~145,000 characters as `structuredContent`, over some hosts' size limit).
 */
export const OVERLAY_META_KEY = 'magiclane/overlay';

/** Rounds a coordinate list to 5 decimals (~1 m): enough for drawing, about a third smaller. */
const roundCoordinates = (coordinates: number[][]): number[][] =>
  coordinates.map((c) => [Math.round(c[0] * 1e5) / 1e5, Math.round(c[1] * 1e5) / 1e5]);

/** The overlay data as the widget draws it, with every geometry rounded for transport. */
const toWidgetPayload = (data: Omit<InteractiveMapOverlayData, 'details'>): Record<string, unknown> => ({
  ...data,
  ...(data.routeCoordinates && { routeCoordinates: roundCoordinates(data.routeCoordinates) }),
  ...(data.isochroneCoordinates && { isochroneCoordinates: roundCoordinates(data.isochroneCoordinates) }),
  ...(data.routes && { routes: data.routes.map((r) => ({ ...r, coordinates: roundCoordinates(r.coordinates) })) }),
  ...(data.isochrones && {
    isochrones: data.isochrones.map((i) => ({ ...i, coordinates: roundCoordinates(i.coordinates) })),
  }),
  ...(data.geofences && {
    geofences: data.geofences.map((g) => ({ ...g, coordinates: roundCoordinates(g.coordinates) })),
  }),
});

/**
 * Content Security Policy configuration for the interactive map app.
 *
 * Allows loading MapLibre GL JS from unpkg CDN, fetching vector tiles
 * from the MagicLane API, and loading font glyphs from MapLibre demo tiles.
 */
// MapLibre GL JS fetches MVT tiles via XHR (connect-src) from api.magiclane.net.
// The auth token is embedded in the tile URL server-side - not exposed as a tool arg.
const CSP_META = {
  ui: {
    csp: {
      connectDomains: [
        'https://api.magiclane.net', // MVT vector tile fetches (connect-src)
        'https://unpkg.com', // MapLibre CDN
        'https://cdn.jsdelivr.net', // MapLibre glyph fonts (connect-src)
      ],
      resourceDomains: [
        'https://unpkg.com', // MapLibre GL JS + CSS (script-src, style-src)
        'https://cdn.jsdelivr.net', // MapLibre glyph fonts (font-src)
        'https://fonts.googleapis.com', // UI font stylesheet (style-src)
        'https://fonts.gstatic.com', // UI font files (font-src)
      ],
    },
  },
};

/**
 * MapLibre runs its tile and geometry work in a Web Worker it starts from a blob: URL. A host
 * that builds a strict Content-Security-Policy from the domains above and adds no blob: source
 * (VS Code does) blocks that worker, and the map stays blank. For those hosts blob: is added
 * to the resource sources; the others keep the plain list, which already works there.
 */
const HOSTS_NEEDING_BLOB_SOURCE = /visual studio code|vscode|code - insiders/i;

/** The CSP metadata for the connected client (see {@link HOSTS_NEEDING_BLOB_SOURCE}). */
export function cspMetaFor(clientName: string | undefined): typeof CSP_META {
  if (!clientName || !HOSTS_NEEDING_BLOB_SOURCE.test(clientName)) return CSP_META;
  const { csp } = CSP_META.ui;
  return { ui: { csp: { ...csp, resourceDomains: [...csp.resourceDomains, 'blob:'] } } };
}

/**
 * Interactive map tool - renders MagicLane vector tiles in an interactive map.
 *
 * Uses MCP Apps to display a MapLibre GL JS map directly inside the conversation.
 * The map uses MagicLane vector tiles (MVT format) and supports markers, labels,
 * and interactive pan/zoom within the chat client.
 *
 * A single call may draw one or many overlays (via the `overlayParameters` array):
 * locations, routes, isochrones, round trips, search results, and geofence areas -
 * repeating a type or mixing types on the same map, each shape in its own color.
 *
 * Overrides {@link BaseTool.installTo} to use MCP Apps registration
 * (`registerAppTool` + `registerAppResource`) instead of the standard
 * `server.registerTool`.
 */
export class InteractiveMapTool extends BaseTool<
  typeof InteractiveMapParametersSchema,
  typeof InteractiveMapOutputSchema
> {
  readonly name = 'interactive_map';

  readonly description =
    'Display an interactive map using MagicLane vector tiles and MapLibre GL JS directly in the conversation. ' +
    'Supports multiple display types: location view, route visualization with stops, ' +
    'isochrone reachability areas, round trip routes, search result markers, geofence areas, ' +
    'and raw coordinate paths (a user-supplied polyline drawn as-is). ' +
    'The map supports pan, zoom, and click interactions. ' +
    'The map renders inline in the client from this result; for the "routing", "round_trip", and "isochrone" display ' +
    'types, a JSON text block with the full route/round-trip/isochrone details (distance, duration, ' +
    'turn-by-turn instructions, waypoints, reachability data). Because those details are already ' +
    'included here, do NOT additionally call the route_planner, round_trip, or isochrone ' +
    'tools when an interactive map is what the user needs — this tool covers both the map and the data ' +
    'in a single call. The rendered map IS the deliverable: do NOT rebuild, re-render, or export it yourself ' +
    'as a separate HTML page or on a different tile background (e.g. OpenStreetMap); the map is already shown, ' +
    'and its "Download as HTML" toolbar button gives the user a standalone copy if they ask for one. When the ' +
    "result names a saved standalone copy and the user's app does not show the map, point them to that file. " +
    'The `overlayParameters` field is an array of `{ display_type, parameters }` entries: ' +
    'pass one entry for a single overlay, or several entries to draw them all on the same map. Entries may ' +
    'mix display types (e.g. a "routing" entry plus an "isochrone" entry) or repeat one (e.g. multiple ' +
    '"routing" entries to compare routes) — multiple routes are automatically given distinct colors. ' +
    'A "routing" entry with `number_of_routes` above 1 also draws the alternative routes, each in its own ' +
    'color under the main route; clicking a route line shows its distance and duration.';

  readonly annotations = {
    title: 'Interactive Map',
    readOnlyHint: true,
    openWorldHint: true,
  };

  /** Overlay of the latest call, embedded in the UI resource as the widget's initial state. */
  private lastOverlay: Record<string, unknown> | null = null;

  /** Whether each map is also saved as a standalone HTML file whose path goes in the result. */
  private readonly saveHtmlCopy: boolean;

  /**
   * @param options.saveHtmlCopy Save every map as a standalone HTML file and report its path
   *   (for the local stdio server; a remote HTTP server must not write files for its callers).
   */
  constructor(options: { saveHtmlCopy?: boolean } = {}) {
    super({ inputSchema: InteractiveMapParametersSchema, outputSchema: InteractiveMapOutputSchema });
    this.saveHtmlCopy = options.saveHtmlCopy ?? false;
  }

  /**
   * Registers the interactive map tool and its UI resource with the MCP server.
   *
   * Uses `createUIResource` to build a shared resource handle, then
   * `registerAppResource` to serve the bundled HTML map app and
   * `registerAppTool` to register the tool with `_meta.ui.resourceUri` so that
   * MCP Apps-compatible hosts render the interactive map inline.
   */
  installTo(server: McpServer): RegisteredTool {
    this.server = server;

    // Create the UI resource handle with the STATIC template. It is never mutated:
    // per-call overlay data is delivered through the tool result (structuredContent),
    // not by rewriting this resource, so resources/read stays deterministic and is
    // correct under the stateless HTTP transport (where the read is a separate request).
    const template = getInteractiveMapTemplate();
    const widgetUI = createUIResource({
      uri: resourceUriFor(template),
      content: { type: 'rawHtml', htmlString: template },
      encoding: 'text',
    });

    // Register the resource handler.
    registerAppResource(server, 'widget_ui', widgetUI.resource.uri, {}, async (): Promise<ReadResourceResult> => ({
      contents: [
        {
          ...widgetUI.resource,
          // With the latest call's overlay embedded, for hosts that read the resource when
          // they show the call and deliver no tool result to the widget.
          text: getInteractiveMapTemplate(this.lastOverlay),
          _meta: cspMetaFor(server.server?.getClientVersion?.()?.name),
        },
      ],
    }));

    // Register the tool with _meta.ui.resourceUri linking it to the resource.
    registerAppTool(
      server,
      this.name,
      {
        title: this.annotations.title as string,
        description: this.description,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        inputSchema: (this.inputSchema as any).shape,
        outputSchema: this.outputSchema,
        annotations: this.annotations,
        _meta: { ui: { resourceUri: widgetUI.resource.uri } },
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async (args: any): Promise<CallToolResult> => {
        try {
          return await this.run(args);
        } catch (error) {
          // Log the real message for operators; return a generic one to the client.
          this.log('error', error instanceof Error ? error.message : 'Unknown error occurred');
          return this.errorResponse({
            error: `${this.name} failed due to an unexpected internal error`,
            status_code: 500,
          });
        }
      }
    );

    // Return a no-op RegisteredTool for type compatibility with BaseTool.
    // The actual registration is handled by registerAppTool above.
    return { remove: () => {}, update: () => {} } as unknown as RegisteredTool;
  }

  async run(
    rawInput: unknown,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    _extra?: RequestHandlerExtra<any, any>
  ): Promise<CallToolResult> {
    const input = rawInput as InteractiveMapParameters;
    const overlays = Array.isArray(input.overlayParameters) ? input.overlayParameters : [];
    const displayTypes = overlays.map((o) => o?.display_type).join(', ');
    this.log('info', `Executing ${this.name} (${overlays.length} overlay(s): ${displayTypes})`);

    const overlayData = await resolveOverlayData(input);
    if (isErrorResponse(overlayData)) {
      return this.errorResponse(overlayData);
    }

    const displayLabel = overlayData.displayLabel ?? 'Interactive map';

    // A map with a line or an area is fitted to it and ignores the zoom: say so instead of
    // reporting a zoom level the view does not have.
    const fitted = [
      overlayData.routeCoordinates,
      overlayData.isochroneCoordinates,
      overlayData.routes,
      overlayData.isochrones,
      overlayData.geofences,
    ].some((shapes) => Array.isArray(shapes) && shapes.length > 0);
    const view = fitted ? 'view fitted to the drawn data' : `zoom: ${overlayData.zoom}`;

    const content: CallToolResult['content'] = [
      {
        type: 'text',
        text:
          `${displayLabel} · ${view}. The interactive map is now displayed to the user in the ` +
          'conversation; do not recreate or export it.',
      },
    ];

    // For routing/round-trip/isochrone display types, include the structured
    // details as a JSON text block so no separate route_planner/round_trip/
    // isochrone call is needed to obtain the numeric data.
    if (overlayData.skipped) {
      content.push({
        type: 'text',
        text: `Not drawn (tell the user): ${overlayData.skipped.join('; ')}`,
      });
    }

    if (overlayData.details) {
      content.push({
        type: 'text',
        text: JSON.stringify(overlayData.details),
      });
    }

    // The widget draws from the tool result, which the host forwards to the rendered
    // static template. The full overlay data (geometry included) travels in `_meta`, which
    // the model does not read; `structuredContent` keeps only the small, geometry-free
    // summary, so a long route cannot push the result over a host's size limit and make
    // the model think the map failed. `details` is already a text block above.
    const { details: _details, ...renderData } = overlayData;
    const {
      routeCoordinates: _route,
      isochroneCoordinates: _isochrone,
      routes: _routes,
      isochrones: _isochrones,
      geofences: _geofences,
      ...summary
    } = renderData;

    const widgetPayload = toWidgetPayload(renderData);
    this.lastOverlay = widgetPayload;

    // The same map as a file, for every app that does not show the widget.
    if (this.saveHtmlCopy) {
      try {
        const file = saveMapCopy(getInteractiveMapTemplate(widgetPayload));
        // For the map's download button, where the app cannot save a file itself. Set after
        // the copy is written, so the copy does not carry its own path.
        widgetPayload.savedCopy = file;
        content.push({
          type: 'text',
          text:
            `Standalone copy of this exact map (same Magic Lane tiles and data; opens in any browser): ${file}\n` +
            "If the interactive map is not displayed in the user's app, give them this file path or open it for " +
            "them. Never build another map page yourself. The file contains the user's Magic Lane API key: " +
            'tell them so if they want to share it.',
        });
      } catch (error) {
        this.log(
          'warning',
          `Could not save a standalone copy of the map: ${error instanceof Error ? error.message : error}`
        );
      }
    }

    return {
      content,
      structuredContent: this.validateOutput(summary),
      _meta: { [OVERLAY_META_KEY]: widgetPayload },
    };
  }
}
