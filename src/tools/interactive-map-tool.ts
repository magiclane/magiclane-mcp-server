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
import type { ErrorResponse } from '../types/index.js';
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
    'isochrone reachability areas, round trip routes, and search result markers. ' +
    'The map supports pan, zoom, and click interactions.';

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
          this.log('error', error instanceof Error ? error.message : 'Unknown error occurred');
          return this.textResponse({
            error: error instanceof Error ? error.message : 'Unknown error occurred',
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
    this.log('info', `Executing ${this.name} (display_type: ${input.display_type})`);

    const overlayData = await resolveOverlayData(input);
    if (isErrorResponse(overlayData)) {
      return this.textResponse({ error: overlayData.error });
    }

    const html = getInteractiveMapHtml(overlayData);
    if (isErrorResponse(html)) {
      return this.textResponse({ error: (html as ErrorResponse).error });
    }
    if (this._widgetUI) {
      this._widgetUI.resource.text = html;
    }

    const displayLabel = overlayData.displayLabel ?? 'Interactive map';

    return {
      content: [
        {
          type: 'text',
          text: `${displayLabel} · zoom: ${overlayData.zoom}`,
        },
        {
          type: 'resource',
          resource: {
            uri: RESOURCE_URI, // 'ui://magiclane/interactive-map.html'
            mimeType: 'text/html',
            text: html,
          },
        },
      ],
    };
  }
}
