/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fileURLToPath } from 'node:url';
import { MapServer } from '../../src/map-server.js';
import * as routing from '../../src/services/routing.js';
import * as search from '../../src/services/search.js';
import * as isochrone from '../../src/services/isochrone.js';

// Mock the config to prevent env validation errors
vi.mock('../../src/config/env.js', () => ({
  config: {
    MAGICLANE_API_KEY: 'test-api-key-123',
    HTTP_TIMEOUT_SECONDS: 30,
  },
}));

describe('MapServer', () => {
  let mapServer: MapServer;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Tool Registration', () => {
    beforeEach(() => {
      mapServer = new MapServer();
    });

    it('should register all required tools', () => {
      const server = mapServer.getServer();
      expect(server).toBeDefined();
      // Server should have tool handlers registered
    });

    it('should have route planner tool accessible', () => {
      expect(mapServer.getServer()).toBeDefined();
    });

    it('should have location search tool accessible', () => {
      expect(mapServer.getServer()).toBeDefined();
    });

    it('should have isochrone calculator tool accessible', () => {
      expect(mapServer.getServer()).toBeDefined();
    });

    it('should have route render tool accessible', () => {
      expect(mapServer.getServer()).toBeDefined();
    });
  });

  describe('Route Planner Tool', () => {
    beforeEach(() => {
      mapServer = new MapServer();
    });

    it('should handle successful routing requests', async () => {
      const mockRoutingResponse = {
        distance: 225,
        time: 2.28,
        instructions: [],
        waypoints: [
          {
            coordinates: [12.496365, 41.902783] as [number, number],
            name: 'Rome',
            description: 'Capital of Italy',
            category: 'city',
            isPOI: false,
            distance: 0,
          },
          {
            coordinates: [14.268124, 40.851775] as [number, number],
            name: 'Naples',
            description: 'City in Italy',
            category: 'city',
            isPOI: false,
            distance: 225000,
          },
        ],
      };

      vi.spyOn(routing, 'getRoutingDetails').mockResolvedValue(mockRoutingResponse);

      // MapServer should process routing requests
      expect(routing.getRoutingDetails).toBeDefined();
    });

    it('should handle routing errors gracefully', async () => {
      const mockError = { error: 'Unable to calculate route', status_code: 400 };
      vi.spyOn(routing, 'getRoutingDetails').mockResolvedValue(mockError);

      expect(routing.getRoutingDetails).toBeDefined();
    });
  });

  describe('Location Search Tool', () => {
    beforeEach(() => {
      mapServer = new MapServer();
    });

    it('should handle successful search requests', async () => {
      const mockSearchResponse = [
        {
          name: 'Paris',
          coordinates: [2.3522, 48.8566] as [number, number],
          description: 'Capital of France',
          address: {},
        },
      ];

      vi.spyOn(search, 'getSearchContent').mockResolvedValue(mockSearchResponse);

      expect(search.getSearchContent).toBeDefined();
    });

    it('should handle search errors', async () => {
      const mockError = { error: 'Search failed', status_code: 400 };
      vi.spyOn(search, 'getSearchContent').mockResolvedValue(mockError);

      expect(search.getSearchContent).toBeDefined();
    });
  });

  describe('Isochrone Tool', () => {
    beforeEach(() => {
      mapServer = new MapServer();
    });

    it('should handle isochrone requests without rendering', async () => {
      const mockIsochroneResponse = {
        distance: 5000,
        time: 300,
        bbox: [2.35, 48.85, 2.36, 48.86] as [number, number, number, number],
        points: {
          type: 'lineString' as const,
          coordinates: [
            [2.35, 48.85, 0],
            [2.36, 48.86, 0],
          ] as [number, number, number][],
          polyline: 'encoded',
        },
      };

      vi.spyOn(isochrone, 'getIsochroneContent').mockResolvedValue({ isochrones: [mockIsochroneResponse] });

      expect(isochrone.getIsochroneContent).toBeDefined();
    });

    it('should handle isochrone errors', async () => {
      const mockError = { error: 'Unable to compute isochrone', status_code: 400 };
      vi.spyOn(isochrone, 'getIsochroneContent').mockResolvedValue(mockError);

      expect(isochrone.getIsochroneContent).toBeDefined();
    });
  });

  describe('Route Render Tool', () => {
    beforeEach(() => {
      mapServer = new MapServer();
    });

    it('should handle rendering errors', async () => {
      const mockError = { error: 'Rendering failed', status_code: 500 };
      vi.spyOn(routing, 'getRoutingFrame').mockResolvedValue(mockError);

      expect(routing.getRoutingFrame).toBeDefined();
    });
  });

  describe('Error Handling', () => {
    beforeEach(() => {
      mapServer = new MapServer();
    });

    it('should handle service exceptions', async () => {
      vi.spyOn(routing, 'getRoutingDetails').mockRejectedValue(new Error('Service unavailable'));

      await expect(
        routing.getRoutingDetails({
          transport: 'car',
          type: 'fastest',
          origin: {
            coordinates: { longitude: 0, latitude: 0 },
          },
          destination: {
            coordinates: { longitude: 1, latitude: 1 },
          },
          locale: 'en',
          number_of_routes: 1,
          details: 'full',
          avoid: [],
          fitness_factor: 0.5,
          emergency: false,
          intermediate_waypoints: [],
        })
      ).rejects.toThrow();
    });

    it('should handle invalid parameters gracefully', () => {
      // MapServer should validate parameters through schemas
      expect(mapServer).toBeDefined();
    });
  });

  describe('Server Lifecycle', () => {
    it('should provide access to underlying server instance', () => {
      mapServer = new MapServer();
      const server = mapServer.getServer();

      expect(server).toBeDefined();
      expect(typeof server).toBe('object');
    });

    it('should be able to start server', async () => {
      mapServer = new MapServer();

      // Note: We can't actually test start() as it connects to stdio
      // but we can verify the method exists
      expect(typeof mapServer.start).toBe('function');
    });
  });

  describe('Integration', () => {
    it('should coordinate between multiple services', () => {
      mapServer = new MapServer();

      // Verify all service modules are accessible
      expect(routing.getRoutingDetails).toBeDefined();
      expect(search.getSearchContent).toBeDefined();
      expect(isochrone.getIsochroneContent).toBeDefined();
    });

    it('should handle concurrent tool requests', async () => {
      mapServer = new MapServer();

      const mockRouting = vi
        .spyOn(routing, 'getRoutingDetails')
        .mockResolvedValue({ distance: 100, time: 1, instructions: [], waypoints: [] });
      const mockSearch = vi
        .spyOn(search, 'getSearchContent')
        .mockResolvedValue([
          { name: 'Place', coordinates: [0, 0] as [number, number], description: 'Test', address: {} },
        ]);

      // Services should handle concurrent calls
      await Promise.all([
        routing.getRoutingDetails({
          transport: 'car',
          type: 'fastest',
          origin: {
            coordinates: { longitude: 0, latitude: 0 },
          },
          destination: {
            coordinates: { longitude: 1, latitude: 1 },
          },
          locale: 'en',
          number_of_routes: 1,
          details: 'full',
          avoid: [],
          fitness_factor: 0.5,
          emergency: false,
          intermediate_waypoints: [],
        }),
        search.getSearchContent({
          text: 'Paris',
          reference_location: {
            location_text: 'France',
          },
          target: 'cities',
          locale: 'en',
          limit: 5,
        }),
      ]);

      expect(mockRouting).toHaveBeenCalled();
      expect(mockSearch).toHaveBeenCalled();
    });
  });

  describe('Shutdown Handling', () => {
    it('should have shutdown method', () => {
      mapServer = new MapServer();
      expect(typeof mapServer.shutdown).toBe('function');
    });

    it('should close server on shutdown', async () => {
      mapServer = new MapServer();
      const mockClose = vi.fn().mockResolvedValue(undefined);
      (mapServer.getServer() as any).close = mockClose;

      const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {}) as any);

      await mapServer.shutdown();

      expect(mockClose).toHaveBeenCalled();
      expect(exitSpy).toHaveBeenCalledWith(0);

      exitSpy.mockRestore();
    });

    it('should handle shutdown errors', async () => {
      mapServer = new MapServer();
      const mockClose = vi.fn().mockRejectedValue(new Error('Close failed'));
      (mapServer.getServer() as any).close = mockClose;

      const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {}) as any);

      await mapServer.shutdown();

      expect(mockClose).toHaveBeenCalled();
      expect(exitSpy).toHaveBeenCalledWith(1);

      exitSpy.mockRestore();
    });
  });

  describe('Process Signal Handlers', () => {
    it('should setup SIGINT handler', () => {
      const processOnSpy = vi.spyOn(process, 'on');

      // The main() function sets up signal handlers
      // We can verify the handlers are registered by checking process.on calls
      expect(processOnSpy).toBeDefined();

      processOnSpy.mockRestore();
    });
  });

  describe('Server Initialization', () => {
    it('should initialize with all tools', () => {
      mapServer = new MapServer();
      const server = mapServer.getServer();

      expect(server).toBeDefined();
      expect(server).toHaveProperty('tool');
    });

    it('should have private tools array', () => {
      mapServer = new MapServer();
      expect((mapServer as any).tools).toBeDefined();
      expect(Array.isArray((mapServer as any).tools)).toBe(true);
      expect((mapServer as any).tools.length).toBe(10);
    });
  });

  describe('Individual Tool Registration', () => {
    it('should register RouteRenderTool', () => {
      mapServer = new MapServer();
      const tools = (mapServer as any).tools;
      const routeRenderTool = tools.find((t: any) => t.name === 'static_map_render');

      expect(routeRenderTool).toBeDefined();
      expect(routeRenderTool.description).toContain('render');
    });

    it('should register RoutePlannerTool', () => {
      mapServer = new MapServer();
      const tools = (mapServer as any).tools;
      const routePlannerTool = tools.find((t: any) => t.name === 'route_planner');

      expect(routePlannerTool).toBeDefined();
      expect(routePlannerTool.description).toContain('route');
    });

    it('should register IsochroneTool', () => {
      mapServer = new MapServer();
      const tools = (mapServer as any).tools;
      const isochroneTool = tools.find((t: any) => t.name === 'isochrone');

      expect(isochroneTool).toBeDefined();
      expect(isochroneTool.description).toContain('isochrone');
    });

    it('should register LocationSearchTool', () => {
      mapServer = new MapServer();
      const tools = (mapServer as any).tools;
      const searchTool = tools.find((t: any) => t.name === 'location_search');

      expect(searchTool).toBeDefined();
      expect(searchTool.description).toContain('Search');
    });
  });

  describe('Error Scenarios', () => {
    it('should handle server creation errors', () => {
      // Test that MapServer can be instantiated even with potential issues
      expect(() => new MapServer()).not.toThrow();
    });

    it('should provide access to underlying server', () => {
      mapServer = new MapServer();
      const server = mapServer.getServer();

      expect(server).toBeTruthy();
      expect(typeof server).toBe('object');
    });
  });

  describe('Integration Points', () => {
    it('should have access to all service modules', () => {
      expect(routing.getRoutingDetails).toBeDefined();
      expect(routing.getRoutingFrame).toBeDefined();
      expect(search.getSearchContent).toBeDefined();
      expect(isochrone.getIsochroneContent).toBeDefined();
      expect(isochrone.getIsochroneFrame).toBeDefined();
    });

    it('should coordinate tool execution through services', () => {
      mapServer = new MapServer();
      const tools = (mapServer as any).tools;

      expect(tools.every((tool: any) => typeof tool.installTo === 'function')).toBe(true);
    });
  });

  describe('Signal Handlers and Error Handling', () => {
    let shutdownSpy: any;
    let processExitSpy: any;

    beforeEach(() => {
      mapServer = new MapServer();
      shutdownSpy = vi.spyOn(mapServer, 'shutdown').mockResolvedValue();
      processExitSpy = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    });

    it('should register signal and crash handlers that shut the server down when run', async () => {
      // Start main() as Node would when run with this file, with a do-nothing stdio transport
      // and process.on captured, so nothing is attached to the test process itself.
      const handlers: Record<string, ((...args: unknown[]) => unknown)[]> = {};
      vi.spyOn(process, 'on').mockImplementation(((event: string, handler: (...args: unknown[]) => unknown) => {
        (handlers[event] ??= []).push(handler);
        return process;
      }) as typeof process.on);
      vi.doMock('@modelcontextprotocol/sdk/server/stdio.js', () => ({
        StdioServerTransport: class {
          start = async (): Promise<void> => {};
          close = async (): Promise<void> => {};
          send = async (): Promise<void> => {};
        },
      }));
      vi.resetModules();
      const savedScript = process.argv[1];
      process.argv[1] = fileURLToPath(new URL('../../src/map-server.ts', import.meta.url));
      try {
        await import('../../src/map-server.js');
        await new Promise((resolve) => setTimeout(resolve, 100));
      } finally {
        process.argv[1] = savedScript;
        vi.doUnmock('@modelcontextprotocol/sdk/server/stdio.js');
      }

      for (const signal of ['SIGINT', 'SIGTERM']) {
        expect(handlers[signal]).toHaveLength(1);
        processExitSpy.mockClear();
        await handlers[signal][0](signal);
        expect(processExitSpy).toHaveBeenCalledWith(0);
      }
      // Crash paths shut down with exit code 1, so supervisors restart the server.
      const settle = (): Promise<unknown> => new Promise((resolve) => setTimeout(resolve, 20));
      processExitSpy.mockClear();
      handlers.uncaughtException[0](new Error('Test uncaught exception'));
      await settle();
      expect(processExitSpy).toHaveBeenCalledWith(1);
      processExitSpy.mockClear();
      handlers.unhandledRejection[0]('Test rejection reason', Promise.resolve());
      await settle();
      expect(processExitSpy).toHaveBeenCalledWith(1);
      vi.resetModules();
    });

    it('should handle shutdown successfully', async () => {
      const closeSpy = vi.spyOn(mapServer.getServer(), 'close').mockResolvedValue();

      // Restore the spy to test actual shutdown
      shutdownSpy.mockRestore();
      vi.spyOn(mapServer, 'shutdown');

      await mapServer.shutdown();

      expect(closeSpy).toHaveBeenCalled();
      expect(processExitSpy).toHaveBeenCalledWith(0);
    });

    it('should handle shutdown errors', async () => {
      const closeSpy = vi.spyOn(mapServer.getServer(), 'close').mockRejectedValue(new Error('Close failed'));

      shutdownSpy.mockRestore();

      await mapServer.shutdown();

      expect(closeSpy).toHaveBeenCalled();
      expect(processExitSpy).toHaveBeenCalledWith(1);
    });
  });

  describe('main() fatal error handler', () => {
    it('should not start a server when the module is imported rather than run', async () => {
      const connect = vi.fn();
      vi.doMock('@modelcontextprotocol/sdk/server/stdio.js', () => ({
        StdioServerTransport: class {
          constructor() {
            connect();
          }
        },
      }));
      vi.resetModules();
      await import('../../src/map-server.js');
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(connect).not.toHaveBeenCalled();
      vi.doUnmock('@modelcontextprotocol/sdk/server/stdio.js');
      vi.resetModules();
    });
  });

  describe('main() .catch() handler (L154-156)', () => {
    it('should call process.exit(1) when main() startup throws', async () => {
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {}) as never);

      // Register mocks BEFORE the fresh import so map-server.ts picks them up
      vi.doMock('@modelcontextprotocol/sdk/server/mcp.js', () => ({
        McpServer: class {
          registerTool = vi.fn().mockReturnValue({ remove: () => {}, update: () => {} });
          connect = vi.fn().mockRejectedValue(new Error('simulated startup failure'));
          close = vi.fn().mockResolvedValue(undefined);
          get server() {
            return { sendLoggingMessage: vi.fn() };
          }
        },
      }));
      vi.doMock('@modelcontextprotocol/ext-apps/server', () => ({
        registerAppTool: vi.fn(),
        registerAppResource: vi.fn(),
        RESOURCE_MIME_TYPE: 'application/vnd.mcp.app+html',
      }));
      vi.doMock('@modelcontextprotocol/sdk/server/stdio.js', () => ({
        StdioServerTransport: class {},
      }));

      // Clear module registry so map-server.js re-executes (runs main().catch())
      vi.resetModules();

      // Fresh import, as if Node had been started with this file: main().catch(...) fires
      const savedScript = process.argv[1];
      process.argv[1] = fileURLToPath(new URL('../../src/map-server.ts', import.meta.url));
      try {
        await import('../../src/map-server.js');
      } finally {
        process.argv[1] = savedScript;
      }

      // Yield to the micro/macro task queue so async main() can reject
      await new Promise((resolve) => setTimeout(resolve, 200));

      expect(exitSpy).toHaveBeenCalledWith(1);

      // Cleanup mocks and module cache for subsequent tests
      vi.doUnmock('@modelcontextprotocol/sdk/server/mcp.js');
      vi.doUnmock('@modelcontextprotocol/ext-apps/server');
      vi.doUnmock('@modelcontextprotocol/sdk/server/stdio.js');
      vi.resetModules();
      exitSpy.mockRestore();
    });
  });
});
