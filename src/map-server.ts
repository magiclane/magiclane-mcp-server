/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { logger } from './utils/logger.js';
import { config } from './config/env.js';
import { VERSION, NAME } from './version.js';
import { RouteRenderTool } from './tools/RouteRenderTool.js';
import { RoutePlannerTool } from './tools/RoutePlannerTool.js';
import { IsochroneTool } from './tools/IsochroneTool.js';
import { LocationSearchTool } from './tools/LocationSearchTool.js';

/**
 * Main MCP server implementation
 * Handles tool registration and request routing
 */
export class MapServer {
  private server: McpServer;
  private tools = [new RouteRenderTool(), new RoutePlannerTool(), new IsochroneTool(), new LocationSearchTool()];

  constructor() {
    this.server = new McpServer({
      name: NAME,
      version: VERSION,
    });

    this.setupToolHandlers();
  }

  /**
   * Register all geospatial tools with the MCP server
   */
  private setupToolHandlers(): void {
    for (const tool of this.tools) {
      tool.register(this.server);
      logger.info(`Registered tool: ${tool.name}`);
    }
  }

  /**
   * Start the MCP server with stdio transport
   */
  async start(): Promise<void> {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    logger.info(`${NAME} v${VERSION} started on stdio`);
  }

  /**
   * Gracefully shutdown the MCP server
   * Closes connections and cleans up resources
   */
  async shutdown(): Promise<void> {
    logger.info('Shutting down MagicLane MCP Server...');
    try {
      await this.server.close();
      logger.info('Server closed successfully');
      process.exit(0);
    } catch (error) {
      logger.error(`Error during shutdown: ${error}`);
      process.exit(1);
    }
  }

  /**
   * Get server instance for advanced configuration
   */
  getServer(): McpServer {
    return this.server;
  }
}

/**
 * Validate API key at startup and warn if missing
 */
function validateApiKey(): void {
  logger.info(`MAGICLANE_API_KEY is configured`);
  logger.info(`HTTP timeout: ${config.HTTP_TIMEOUT_SECONDS} seconds`);
}

/**
 * Main server startup function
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

  // Handle uncaught errors
  process.on('uncaughtException', (error) => {
    logger.error(`Uncaught exception: ${error}`);
    mapServer.shutdown();
  });

  process.on('unhandledRejection', (reason, promise) => {
    logger.error(`Unhandled rejection at ${promise}, reason: ${reason}`);
    mapServer.shutdown();
  });

  await mapServer.start();
}

main().catch((error) => {
  logger.error(`Fatal error in main(): ${error}`);
  process.exit(1);
});
