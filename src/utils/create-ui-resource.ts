/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server';

/**
 * Describes raw HTML content for a UI resource.
 */
export interface UIRawHtmlContent {
  type: 'rawHtml';
  htmlString: string;
}

/**
 * Options accepted by {@link createUIResource}.
 */
export interface CreateUIResourceOptions {
  /** Unique URI for the resource (e.g. `"ui://my-server/widget"`). */
  uri: string;
  /** Content to serve as the initial HTML payload. */
  content: UIRawHtmlContent;
  /** Text encoding for the resource. */
  encoding: 'text';
}

/**
 * A mutable text resource entry compatible with the MCP `ReadResourceResult.contents` array.
 *
 * The `text` property can be updated at any time; the next `resources/read`
 * call will return the latest value.
 */
export interface TextUIResource {
  uri: string;
  mimeType: string;
  text: string;
}

/**
 * Return value of {@link createUIResource}.
 */
export interface UIResourceHandle {
  resource: TextUIResource;
}

/**
 * Create a mutable MCP UI resource handle.
 *
 * Mirrors the `createUIResource` helper from `@mcp-ui/server` so that
 * `registerAppResource` and `registerAppTool` can reference a single shared
 * object rather than duplicating the URI string throughout the code.
 *
 * @example
 * ```ts
 * const widgetUI = createUIResource({
 *   uri: 'ui://my-server/widget',
 *   content: { type: 'rawHtml', htmlString: '<h1>Hello</h1>' },
 *   encoding: 'text',
 * });
 *
 * registerAppResource(server, 'widget_ui', widgetUI.resource.uri, {}, async () => ({
 *   contents: [widgetUI.resource],
 * }));
 *
 * registerAppTool(server, 'show_widget', {
 *   description: 'Show widget',
 *   inputSchema: { query: z.string() },
 *   _meta: { ui: { resourceUri: widgetUI.resource.uri } },
 * }, async ({ query }) => {
 *   widgetUI.resource.text = renderHtml(query);
 *   return { content: [{ type: 'text', text: query }] };
 * });
 * ```
 */
export function createUIResource(options: CreateUIResourceOptions): UIResourceHandle {
  const resource: TextUIResource = {
    uri: options.uri,
    mimeType: RESOURCE_MIME_TYPE,
    text: options.content.htmlString,
  };
  return { resource };
}
