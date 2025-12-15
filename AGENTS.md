# MagicLane MCP Server - Agent Development Guide

## Project Overview

The **MagicLane MCP Server** is a TypeScript-based Model Context Protocol (MCP) server that provides comprehensive geospatial intelligence capabilities to AI agents and applications. This server enables AI systems to seamlessly integrate location-based services and spatial analysis into their workflows.

### Core Capabilities

- **Location Search**: Find addresses, POIs, and geographic coordinates with fuzzy matching and contextual understanding
- **Route Planning**: Generate optimized routes for multiple transport modes (car, bicycle, foot, public transport)
- **Multi-Stop Optimization**: Find points of interest along calculated routes and efficient multi-destination journeys
- **Contextual POI Discovery**: Discover relevant points of interest with intelligent filtering and category-based search
- **Accessibility Analysis**: Create isochrone maps for reachability and catchment area analysis
- **Renderer visualization**: Generates visual map images of calculated routes using the MagicLane rendering service.

### Tech Stack & Dependencies

- **Runtime**: Node.js 22+ with TypeScript 5.0+
- **Protocol**: Model Context Protocol (MCP) for AI agent integration
- **Validation**: Zod runtime schema validation and type inference
- **HTTP Client**: Axios with HTTP pipeline (auth, retry, logging policies)
- **API Integration**: MagicLane geospatial services
- **Testing**: Vitest 3.2.4 with coverage-v8 reporter
- **Build System**: Rollup for ESM bundling + TypeScript compiler with strict mode

### Project Architecture

```
.
|-- src/                            # Source code directory
|   |-- map-server.ts               # Main MCP server implementation
|   |-- config/                     # Configuration management
|   |   +-- env.ts                  # Environment variables validation (Zod)
|   |-- tools/                      # MCP tool implementations
|   |   |-- BaseTool.ts             # Abstract base class for all tools
|   |   |-- *Tool.ts                # Individual Class implementation for each tool
|   |-- schemas/                    # Request validation schemas
|   |   +-- *-parameters.ts         # Individual schema parameters for each service tool
|   |-- services/                   # Business logic layer
|   |   |-- search.ts               # Location search functionality
|   |   |-- map-rendering.ts        # Visual map image generation
|   |   |-- routing.ts              # Route planning and optimization
|   |   |-- isochrone.ts            # Accessibility analysis
|   |   |-- search-along-route.ts   # POI discovery along routes
|   |   +-- stop-optimization.ts    # Multi-stop route optimization
|   |-- types/
|   |   |-- enums.ts                # REST API constants
|   |   +-- index.ts                # Common types and interfaces
|   +-- utils/
|       |-- httpPipeline.ts         # HTTP client with retry/auth policies
|       +-- logger.ts               # Logging utility (info level default)
|-- test/                           # Vitest test suite
|   |-- tools/                      # Tool tests
|   |-- services/                   # Service tests
|   |-- schemas/                    # Schema validation tests
|   |-- utils/                      # Utility tests
|   +-- integration/                # Integration tests
|-- dist/                           # Rollup bundled output (ESM)
|-- build/                          # TypeScript compiled output
|-- coverage/                       # Test coverage reports
|-- package.json                    # Project configuration and dependencies
|-- tsconfig.json                   # TypeScript compiler configuration
+-- vitest.config.ts                # Vitest test configuration
```

## Development Guidelines

### Development Philosophy

- **Type Safety First**: Leverage TypeScript's static analysis to catch errors at compile time
- **Functional Programming**: Prefer pure functions and immutable data structures
- **Defensive Programming**: Validate all inputs and handle edge cases gracefully
- **Test-Driven Development**: Write tests to guide implementation and ensure reliability

### Code Implementation Guidelines

#### Planning Phase

- Begin with detailed pseudocode and architecture planning
- Document API contracts and data flow before coding
- Consider error scenarios and edge cases upfront
- Design schemas and validation rules early

#### Code Style Standards

- Use 2-space indentation for consistency
- Prefer single quotes for strings (except when avoiding escaping)
- Use trailing commas in multiline objects and arrays
- Eliminate unused variables and imports
- Limit line length to 100 characters for readability

#### Naming Conventions

- **PascalCase**: Types, interfaces, classes, enums (`SearchParameters`, `ApiResponse`)
- **camelCase**: Variables, functions, methods, properties (`searchLocation`, `maxResults`)
- **UPPER_SNAKE_CASE**: Constants and environment variables (`MAX_RETRY_ATTEMPTS`, `API_BASE_URL`)
- **kebab-case**: File names and directory names (`search-parameters.ts`, `test-utils/`)

## Environment Setup

### Development Requirements

- **Node.js**: Version 22.0.0 or higher
- **npm**: Version 8.0.0 or higher (comes with Node.js)
- **TypeScript**: Version 5.0.0 or higher
- **MagicLane API Key**: Valid API credentials for geospatial services

### Installation Steps

```bash
# 1. Clone the repository
git clone <repository-url>
cd magiclane-mcp

# 2. Install dependencies
npm install

# 3. Set up environment variables
cp .env.example .env
# Edit .env with your MagicLane API key

# 4. Build the project
npm run build

# 5. Run tests to verify setup
npm test

# 6. Start development server
npm run dev
```

## Build and Test Commands

### Development Commands

```bash
# Install dependencies
npm install

# Build the project (TypeScript -> JavaScript)
npm run build

# Start the server (requires build first)
npm start

# Start in development mode with ts-node
npm run dev

# Watch mode for development (auto-restart on changes)
npm run watch

# Clean build directory
npm run clean

# Type checking without building
npm run type-check

```

### Testing Commands

```bash
# Run all tests
npm test

# Run tests in watch mode (auto-rerun on changes)
npm run test:watch

# Run tests with UI
npm run test:ui

# Generate coverage report
npm run test:coverage
```

### Build Verification

```bash
# Verify build output exists
dir dist

# Test the compiled server
node dist/map-server.esm.js

# Check for TypeScript compilation errors
npm run type-check
```

## Development Patterns & Testing instructions

### Architecture Overview

The MagicLane MCP Server follows a modular architecture with clear separation between:

- **MCP Server Class**: Handles tool registration and request routing
- **Tool Layer**: Abstract BaseTool class extended by 4 concrete tool implementations
- **Service Layer**: Business logic for geospatial operations (search, routing, isochrone)
- **Schema Layer**: Zod validation schemas for type safety and input validation
- **Utility Layer**: HTTP pipeline (auth, retry, logging), logger, and shared functionality

### Core Patterns

#### 1. MCP Server Implementation

```typescript
/**
 * Main MCP server implementation
 * Handles tool registration and request routing
 */
export class MapServer {
  private server: McpServer;
  private tools = [new RouteRenderTool(), new RoutePlannerTool(), new IsochroneTool(), new LocationSearchTool()];

  constructor() {
    this.server = new McpServer({
      name: 'Magic lane mcp-server',
      version: '1.0.0',
    });

    this.setupToolHandlers();
  }

  private setupToolHandlers(): void {
    for (const tool of this.tools) {
      tool.register(this.server);
      logger.info(`Registered tool: ${tool.name}`);
    }
  }

  async start(): Promise<void> {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    logger.info('MagicLane MCP Server started');
  }
}
```

#### 2. Tool Implementation Pattern

```typescript
/**
 * Location search tool implementation
 * Extends abstract BaseTool class for consistent structure
 */
export class LocationSearchTool extends BaseTool<typeof SearchParametersSchema> {
  readonly name = 'magiclane-location_search';
  readonly description = 'Search for locations, addresses, and POIs';
  readonly schema = SearchParametersSchema;

  protected async execute(input: SearchParameters): Promise<ToolResult> {
    try {
      // 1. Input already validated by BaseTool
      // 2. Make API request with retry logic
      const response = await getSearchContent(input);

      // 3. Return formatted result using helper
      return this.textResponse(JSON.stringify(response));
    } catch (error) {
      return this.textResponse(`Error: ${sanitizeError(error)}`);
    }
  }
}

// Register in MapServer constructor
this.tools = [new LocationSearchTool(), new RoutePlannerTool(), new RouteRenderTool(), new IsochroneTool()];
```

#### 3. Schema Validation with Zod

All inputs are validated using Zod schemas that provide both compile-time types and runtime validation:

```typescript
export const SearchParametersSchema = z.object({
  text: z.string().min(1, 'Search query cannot be empty').max(500),
  maxResults: z.number().int().positive().max(50).default(10),
  bounds: z
    .object({
      north: z.number().min(-90).max(90),
      south: z.number().min(-90).max(90),
      east: z.number().min(-180).max(180),
      west: z.number().min(-180).max(180),
    })
    .optional(),
});

export type SearchParameters = z.infer<typeof SearchParametersSchema>;
```

### Testing Framework

The project uses Vitest 3.2.4 with comprehensive coverage reporting:

#### Test Structure

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LocationSearchTool } from '../../src/tools/LocationSearchTool';
import * as searchService from '../../src/services/search';

/**
 * Example test implementation with Vitest
 */
describe('LocationSearchTool', () => {
  let tool: LocationSearchTool;

  beforeEach(() => {
    tool = new LocationSearchTool();
    vi.clearAllMocks();
  });

  it('should search for locations successfully', async () => {
    // Arrange
    const mockResponse = { results: [{ name: 'Paris', coordinates: [2.35, 48.85] }] };
    vi.spyOn(searchService, 'getSearchContent').mockResolvedValue(mockResponse);

    // Act
    const result = await tool['execute']({ text: 'Paris', reference_location: 'France' });

    // Assert
    expect(result.content[0].type).toBe('text');
    expect(JSON.parse(result.content[0].text)).toEqual(mockResponse);
  });

  it('should handle search errors gracefully', async () => {
    // Arrange
    vi.spyOn(searchService, 'getSearchContent').mockRejectedValue(new Error('API error'));

    // Act
    const result = await tool['execute']({ text: 'Invalid', reference_location: 'Unknown' });

    // Assert
    expect(result.content[0].text).toContain('Error');
  });
});
```

### Key Implementation Principles

1. **Type Safety**: Full TypeScript support with runtime validation using Zod
2. **Tool Pattern**: Abstract BaseTool class with consistent structure and error handling
3. **Error Handling**: Consistent error propagation and sanitization across all layers
4. **Modularity**: Clear separation between tool, service, schema, and utility layers
5. **Testing**: Comprehensive test coverage with Vitest (tools, services, schemas, utils)
6. **Security**: Input validation, API key protection, and HTTP pipeline with auth/retry policies

Consistency is key to maintainability. When adding new features or tools, study how similar functionality is implemented and maintain the same patterns and conventions throughout the codebase.
