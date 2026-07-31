/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { logger } from './utils/logger.js';
import { config } from './config/env.js';
import { VERSION, NAME } from './version.js';
import { IsochroneTool } from './tools/isochrone-tool.js';
import { LocationSearchTool } from './tools/location-search-tool.js';
import { MapRenderTool } from './tools/map-render-tool.js';
import { ReverseGeocodeTool } from './tools/reverse-geocode-tool.js';
import { RoundTripTool } from './tools/round-trip-tool.js';
import { RoutePlannerTool } from './tools/route-planner-tool.js';
import { GeofenceTool } from './tools/geofence-tool.js';
import { InteractiveMapTool } from './tools/interactive-map-tool.js';

/**
 * Main MCP server implementation.
 *
 * Coordinates tool registration, request handling, and lifecycle management for the
 * Magic Lane MCP Server. Acts as the central hub for all geospatial tools and
 * manages graceful startup and shutdown.
 */
export class MapServer {
  private server: McpServer;

  private tools = [
    new MapRenderTool(),
    new RoutePlannerTool(),
    new RoundTripTool(),
    new IsochroneTool(),
    new ReverseGeocodeTool(),
    new GeofenceTool(),
    new LocationSearchTool(),
    new InteractiveMapTool(),
  ];

  constructor() {
    this.server = new McpServer(
      {
        name: NAME,
        version: VERSION,
      },
      {
        // Declare the logging capability so tool `this.log(...)` calls are delivered
        // to the client instead of being silently dropped by the SDK.
        capabilities: {
          tools: {},
          logging: {},
        },
      }
    );

    this.setupToolHandlers();
  }

  /**
   * Registers all geospatial tools with the MCP server.
   *
   * Iterates through the tools array and registers each tool with the server instance.
   * Logs successful registration for each tool to provide visibility into the server's
   * available capabilities.
   */
  private setupToolHandlers(): void {
    for (const tool of this.tools) {
      tool.installTo(this.server);
      logger.info(`Registered tool: ${tool.name}`);
    }
  }

  /**
   * Starts the MCP server with stdio transport.
   *
   * Initializes the stdio transport layer for communication with MCP clients and
   * begins listening for incoming tool requests.
   */
  async start(): Promise<void> {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    logger.info(`${NAME} v${VERSION} started on stdio`);
  }

  /**
   * Gracefully shuts down the MCP server.
   *
   * Closes all active connections, releases resources, and then terminates the process.
   * Any errors during shutdown are logged and cause a non-zero exit code.
   *
   * @param {number} exitCode - Process exit code on successful shutdown. Pass a
   *   non-zero code when shutting down after a crash so supervisors restart us.
   */
  async shutdown(exitCode = 0): Promise<void> {
    logger.info('Shutting down Magic Lane MCP Server...');
    try {
      await this.server.close();
      logger.info('Server closed successfully');
      process.exit(exitCode);
    } catch (error) {
      logger.error(`Error during shutdown: ${error}`);
      process.exit(1);
    }
  }

  /**
   * Returns the underlying MCP server instance.
   *
   * Intended for advanced configuration or testing scenarios. Direct access to the
   * underlying server should be used sparingly, as it bypasses the MapServer
   * abstraction.
   */
  getServer(): McpServer {
    return this.server;
  }
}

/**
 * Logs basic configuration details at startup.
 *
 * Confirms that the Magic Lane API key and HTTP timeout are present in the
 * environment configuration. Does not validate the key format or API access.
 */
function validateApiKey(): void {
  logger.info('MAGICLANE_API_KEY is configured');
  logger.info(`HTTP timeout: ${config.HTTP_TIMEOUT_SECONDS} seconds`);
}

/**
 * Main server startup function.
 *
 * Initializes the Magic Lane MCP Server, sets up signal handlers for graceful
 * shutdown, and begins listening for MCP requests. Any fatal errors are logged
 * and cause the process to exit with a non-zero status code.
 */
async function main(): Promise<void> {
  validateApiKey();
  const mapServer = new MapServer();

  // Setup graceful shutdown handlers to prevent zombie processes
  process.on('SIGINT', async () => {
    logger.info('Received SIGINT signal');
    await mapServer.shutdown();
  });

  process.on('SIGTERM', async () => {
    logger.info('Received SIGTERM signal');
    await mapServer.shutdown();
  });

  // Handle uncaught errors: exit non-zero so supervisors treat this as a crash.
  process.on('uncaughtException', (error) => {
    logger.error(`Uncaught exception: ${error}`);
    void mapServer.shutdown(1);
  });

  process.on('unhandledRejection', (reason, promise) => {
    logger.error(`Unhandled rejection at ${promise}, reason: ${reason}`);
    void mapServer.shutdown(1);
  });

  await mapServer.start();
}

main().catch((error) => {
  logger.error(`Fatal error in main(): ${error}`);
  process.exit(1);
});
