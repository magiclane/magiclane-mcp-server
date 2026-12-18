/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi } from 'vitest';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

vi.mock('../../src/config/env.js', () => ({
  config: { MAGICLANE_API_KEY: 'test-api-key-123', HTTP_TIMEOUT_SECONDS: 30 },
}));

import { StaticMapRenderTool } from '../../src/tools/static-map-render-tool.js';
import { RoutePlannerTool } from '../../src/tools/route-planner-tool.js';
import { RoundTripTool } from '../../src/tools/round-trip-tool.js';
import { IsochroneTool } from '../../src/tools/isochrone-tool.js';
import { LocationSearchTool } from '../../src/tools/location-search-tool.js';
import { ReverseGeocodeTool } from '../../src/tools/reverse-geocode-tool.js';
import { GeofenceManagerTool } from '../../src/tools/geofence-manager-tool.js';
import { InteractiveMapTool } from '../../src/tools/interactive-map-tool.js';
import { PathDisplayParametersSchema } from '../../src/schemas/interactive-map-parameters.js';

/**
 * Collects the JSON-pointer-ish paths of every `items` keyword whose value is an array.
 * That is the draft-07 tuple form; JSON Schema 2020-12 requires `items` to be a schema
 * (object or boolean), and clients that validate against it drop the whole tool.
 */
function findArrayItems(node: unknown, path: string, found: string[]): string[] {
  if (Array.isArray(node)) {
    node.forEach((child, i) => findArrayItems(child, `${path}/${i}`, found));
  } else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (key === 'items' && Array.isArray(value)) found.push(`${path}/items`);
      findArrayItems(value, `${path}/${key}`, found);
    }
  }
  return found;
}

describe('Tool input schemas as served by tools/list', () => {
  it('never use the array (tuple) form of `items`', async () => {
    const server = new McpServer({ name: 'test', version: '0.0.0' }, { capabilities: { tools: {}, logging: {} } });
    const tools = [
      new StaticMapRenderTool(),
      new RoutePlannerTool(),
      new RoundTripTool(),
      new IsochroneTool(),
      new LocationSearchTool(),
      new ReverseGeocodeTool(),
      new GeofenceManagerTool(),
      new InteractiveMapTool(),
    ];
    for (const tool of tools) tool.installTo(server);

    const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    const client = new Client({ name: 'test-client', version: '0.0.0' });
    await client.connect(clientTransport);

    const { tools: listed } = await client.listTools();
    expect(listed.map((t) => t.name).sort()).toEqual(tools.map((t) => t.name).sort());

    const offenders = listed.flatMap((t) => findArrayItems(t.inputSchema, t.name, []));
    expect(offenders).toEqual([]);

    await client.close();
    await server.close();
  });
});

describe('PathDisplayParametersSchema coordinates', () => {
  const parse = (coordinates: unknown) => PathDisplayParametersSchema.safeParse({ coordinates });

  it('accepts [longitude, latitude] pairs', () => {
    expect(
      parse([
        [2.35, 48.85],
        [2.34, 48.86],
      ]).success
    ).toBe(true);
  });

  it('rejects points that are not exactly two numbers', () => {
    expect(
      parse([
        [2.35, 48.85, 10],
        [2.34, 48.86],
      ]).success
    ).toBe(false);
    expect(parse([[2.35], [2.34, 48.86]]).success).toBe(false);
  });

  it('rejects out-of-range longitude or latitude', () => {
    expect(
      parse([
        [181, 48.85],
        [2.34, 48.86],
      ]).success
    ).toBe(false);
    expect(
      parse([
        [2.35, 91],
        [2.34, 48.86],
      ]).success
    ).toBe(false);
  });

  it('requires at least two points', () => {
    expect(parse([[2.35, 48.85]]).success).toBe(false);
  });
});
