/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';

// Mock MCP server for testing
class MockMCPServer {
  private tools: Array<{ name: string; description: string; inputSchema: unknown }> = [];

  registerTool(name: string, description: string, inputSchema: unknown, _handler: (...args: unknown[]) => unknown) {
    this.tools.push({ name, description, inputSchema });
  }

  getTools() {
    return this.tools;
  }

  async callTool(name: string, _args: any) {
    switch (name) {
      case 'search_location':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify([
                {
                  name: 'Paris',
                  coordinates: [2.3522, 48.8566],
                  description: 'Capital of France',
                },
              ]),
            },
          ],
        };
      case 'plan_route':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                waypoints: [
                  { name: 'Start', coordinates: [2.3522, 48.8566] },
                  { name: 'End', coordinates: [2.2945, 48.8584] },
                ],
                travel_time: 900,
                travel_distance: 5000,
              }),
            },
          ],
        };
      case 'calculate_isochrone':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                transport: 'car',
                ranges: [600],
                polygons: [
                  {
                    range: 600,
                    geometry: { type: 'Polygon', coordinates: [] },
                  },
                ],
              }),
            },
          ],
        };
      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  }
}

describe('MCP Protocol Tests', () => {
  it('should register tools correctly', () => {
    const server = new MockMCPServer();

    server.registerTool(
      'search_location',
      'Search for locations, addresses, or points of interest',
      {
        type: 'object',
        properties: {
          text: { type: 'string', description: 'Search query' },
          reference_location: { type: 'string', description: 'Reference location' },
        },
        required: ['text'],
      },
      () => {}
    );

    server.registerTool(
      'plan_route',
      'Calculate routes between locations',
      {
        type: 'object',
        properties: {
          from_coordinate: { type: 'array', description: 'Start coordinates' },
          to_coordinate: { type: 'array', description: 'End coordinates' },
          transport: { type: 'string', description: 'Transport mode' },
        },
        required: ['from_coordinate', 'to_coordinate'],
      },
      () => {}
    );

    server.registerTool(
      'calculate_isochrone',
      'Calculate reachability areas',
      {
        type: 'object',
        properties: {
          departure: { type: 'object', description: 'Departure location' },
          ranges: { type: 'array', description: 'Time/distance ranges' },
          transport: { type: 'string', description: 'Transport mode' },
        },
        required: ['departure', 'ranges'],
      },
      () => {}
    );

    const tools = server.getTools();

    expect(tools).toHaveLength(3);

    const expectedTools = ['search_location', 'plan_route', 'calculate_isochrone'];
    for (const expectedTool of expectedTools) {
      const tool = tools.find((t) => t.name === expectedTool);
      expect(tool).toBeDefined();
      expect(tool!.description.length).toBeGreaterThan(10);
      expect(tool!.inputSchema).toBeDefined();
      expect(typeof tool!.inputSchema).toBe('object');
    }
  });

  it('should execute tools correctly', async () => {
    const server = new MockMCPServer();

    const searchResult = await server.callTool('search_location', {
      text: 'Paris',
      reference_location: 'France',
    });

    expect(searchResult.content).toBeDefined();
    expect(searchResult.content).toBeInstanceOf(Array);

    const searchContent = JSON.parse(searchResult.content[0].text);
    expect(searchContent).toBeInstanceOf(Array);
    expect(searchContent.length).toBeGreaterThan(0);
    expect(searchContent[0].name).toBeDefined();
    expect(searchContent[0].coordinates).toBeDefined();

    const routeResult = await server.callTool('plan_route', {
      from_coordinate: [2.3522, 48.8566],
      to_coordinate: [2.2945, 48.8584],
      transport: 'car',
    });

    const routeContent = JSON.parse(routeResult.content[0].text);
    expect(routeContent.waypoints).toBeDefined();
    expect(routeContent.travel_time).toBeDefined();

    const isochroneResult = await server.callTool('calculate_isochrone', {
      departure: { text: 'Paris' },
      ranges: [600],
      transport: 'car',
    });

    const isochroneContent = JSON.parse(isochroneResult.content[0].text);
    expect(isochroneContent.polygons).toBeDefined();
    expect(isochroneContent.polygons).toBeInstanceOf(Array);
  });

  it('should follow MCP message format', async () => {
    const server = new MockMCPServer();

    const result = await server.callTool('search_location', {
      text: 'London',
    });

    expect(result.content).toBeDefined();
    expect(result.content).toBeInstanceOf(Array);

    const content = result.content[0];
    expect(content.type).toBeDefined();
    expect(content.text).toBeDefined();
    expect(content.type).toBe('text');

    expect(() => JSON.parse(content.text)).not.toThrow();
  });

  it('should handle errors properly', async () => {
    const server = new MockMCPServer();

    await expect(server.callTool('unknown_tool', {})).rejects.toThrow();

    try {
      await server.callTool('unknown_tool', {});
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message.length).toBeGreaterThan(5);
    }
  });

  it('should handle concurrent requests', async () => {
    const server = new MockMCPServer();

    const promises = [
      server.callTool('search_location', { text: 'Paris' }),
      server.callTool('search_location', { text: 'London' }),
      server.callTool('plan_route', {
        from_coordinate: [0, 0],
        to_coordinate: [1, 1],
        transport: 'car',
      }),
    ];

    const results = await Promise.all(promises);

    expect(results).toHaveLength(3);

    for (const result of results) {
      expect(result.content).toBeDefined();
      expect(result.content).toBeInstanceOf(Array);
    }
  });
});
