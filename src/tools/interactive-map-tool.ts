/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { ReadResourceResult } from '@modelcontextprotocol/sdk/types.js';
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js';
import { registerAppTool, registerAppResource } from '@modelcontextprotocol/ext-apps/server';
import { createUIResource } from '../utils/create-ui-resource.js';
import type { UIResourceHandle } from '../utils/create-ui-resource.js';
import { BaseTool } from './base-tool.js';
import type { InteractiveMapParameters } from '../schemas/interactive-map-parameters.js';
import { InteractiveMapParametersSchema } from '../schemas/interactive-map-parameters.js';
import { getInteractiveMapHtml } from '../apps/interactive-map-html.js';
import { isErrorResponse } from '../types/index.js';
import { resolveOverlayData } from '../services/interactive-map.js';

const RESOURCE_URI = 'ui://magiclane/interactive-map.html';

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
      ],
    },
  },
};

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
export class InteractiveMapTool extends BaseTool<typeof InteractiveMapParametersSchema> {
  readonly name = 'interactive_map';

  private _widgetUI: UIResourceHandle | null = null;

  readonly description =
    'Display an interactive map using MagicLane vector tiles and MapLibre GL JS directly in the conversation. ' +
    'Supports multiple display types: location view, route visualization with stops, ' +
    'isochrone reachability areas, round trip routes, search result markers, geofence areas, ' +
    'and raw coordinate paths (a user-supplied polyline drawn as-is). ' +
    'The map supports pan, zoom, and click interactions. ' +
    'Returns the interactive map HTML AND, for the "routing", "round_trip", and "isochrone" display ' +
    'types, a JSON text block with the full route/round-trip/isochrone details (distance, duration, ' +
    'turn-by-turn instructions, waypoints, reachability data). Because those details are already ' +
    'included here, do NOT additionally call the route_planner, round_trip, or isochrone_calculator ' +
    'tools when an interactive map is what the user needs — this tool covers both the map and the data ' +
    'in a single call. The `overlayParameters` field is an array of `{ display_type, parameters }` entries: ' +
    'pass one entry for a single overlay, or several entries to draw them all on the same map. Entries may ' +
    'mix display types (e.g. a "routing" entry plus an "isochrone" entry) or repeat one (e.g. multiple ' +
    '"routing" entries to compare routes) — multiple routes are automatically given distinct colors.';

  readonly annotations = {
    title: 'Interactive Map',
    readOnlyHint: true,
    openWorldHint: true,
  };

  constructor() {
    super({ inputSchema: InteractiveMapParametersSchema });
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

    // Create the UI resource handle - URI is the single source of truth.
    const widgetUI = createUIResource({
      uri: RESOURCE_URI,
      content: { type: 'rawHtml', htmlString: '' },
      encoding: 'text',
    });
    this._widgetUI = widgetUI;

    // Register the resource handler.
    registerAppResource(
      server,
      'widget_ui',
      widgetUI.resource.uri,
      {},
      async (): Promise<ReadResourceResult> => ({
        contents: [
          {
            ...widgetUI.resource,
            _meta: CSP_META,
          },
        ],
      })
    );

    // Register the tool with _meta.ui.resourceUri linking it to the resource.
    registerAppTool(
      server,
      this.name,
      {
        title: this.annotations.title as string,
        description: this.description,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        inputSchema: (this.inputSchema as any).shape,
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

    const html = getInteractiveMapHtml(overlayData);
    if (this._widgetUI) {
      this._widgetUI.resource.text = html;
    }

    const displayLabel = overlayData.displayLabel ?? 'Interactive map';

    const content: CallToolResult['content'] = [
      {
        type: 'text',
        text: `${displayLabel} · zoom: ${overlayData.zoom}`,
      },
    ];

    // For routing/round-trip/isochrone display types, include the structured
    // details as a JSON text block so no separate route_planner/round_trip/
    // isochrone_calculator call is needed to obtain the numeric data.
    if (overlayData.details) {
      content.push({
        type: 'text',
        text: JSON.stringify(overlayData.details),
      });
    }

    content.push({
      type: 'resource',
      resource: {
        uri: RESOURCE_URI, // 'ui://magiclane/interactive-map.html'
        mimeType: 'text/html',
        text: html,
      },
    });

    return { content };
  }
}
