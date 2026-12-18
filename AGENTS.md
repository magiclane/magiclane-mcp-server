# MagicLane MCP Server - Agent Development Guide

## Project Overview

The **MagicLane MCP Server** is a TypeScript-based Model Context Protocol (MCP) server that provides comprehensive geospatial intelligence capabilities to AI agents and applications. This server enables AI systems to seamlessly integrate location-based services and spatial analysis into their workflows.

### Core Capabilities

- **Location Search**: Find addresses, POIs, and geographic coordinates with fuzzy matching and contextual understanding
- **Route Planning**: Generate optimized routes for multiple transport modes (car, truck, bicycle, foot, public transport), with alternatives, EV charging stops and the route line as points or a polyline
- **Multi-Stop Optimization**: Find points of interest along calculated routes and efficient multi-destination journeys
- **Contextual POI Discovery**: Discover relevant points of interest with intelligent filtering and category-based search
- **Accessibility Analysis**: Create isochrone maps for reachability and catchment area analysis
- **Reverse Geocoding**: Convert coordinates to detailed address information
- **Round Trip Planning**: Generate circular routes starting and ending at the same location
- **Distance Matrix**: Road distances and travel times between every pair of up to 25 locations
- **Weather**: Current weather, hourly and daily forecasts, and the weather along a route, with official warnings
- **Geofence Management**: Create and manage geographic boundaries for asset monitoring and location-based services
- **Renderer Visualization**: Generate visual map images of calculated routes, isochrones, and static maps
- **Interactive Map**: Display live vector-tile maps with location, route, isochrone, round trip, search result, geofence, and custom coordinate-path overlays directly inside the conversation

### Tech Stack & Dependencies

- **Runtime**: Node.js 22+ with TypeScript 5.0+
- **Protocol**: Model Context Protocol (MCP) for AI agent integration
- **Validation**: Zod runtime schema validation and type inference
- **HTTP Client**: Native `fetch` API (API-key auth, request timeout via `AbortSignal`, JSON/binary helpers)
- **API Integration**: MagicLane geospatial services
- **Testing**: Vitest 4 with coverage-v8 reporter
- **Build System**: Rollup for ESM bundling + TypeScript compiler with strict mode

### Project Architecture

```
.
|-- src/                              # Source code directory
|   |-- map-server.ts                 # Main MCP server (stdio transport)
|   |-- map-server-http.ts            # HTTP/SSE server entry point
|   |-- version.ts                    # Package name/version constants
|   |-- config/                       # Configuration management
|   |   |-- env.ts                    # Environment variable validation (Zod): API key, VERBOSE, HTTP timeout
|   |   +-- constants.ts              # API endpoints, HTTP/retry, and tool default constants
|   |-- tools/                        # MCP tool implementations
|   |   |-- base-tool.ts              # Abstract base class for all tools
|   |   |-- index.ts                  # createTools(): the tool list both servers register
|   |   +-- *-tool.ts                 # One class per tool (location-search, route-planner, isochrone,
|   |                                 #   round-trip, reverse-geocode, geofence-manager, distance-matrix,
|   |                                 #   weather, static-map-render, interactive-map)
|   |-- schemas/                      # Zod request/response validation schemas
|   |   +-- *-parameters.ts           # Schema + inferred types for each tool/service
|   |-- services/                     # Business logic layer
|   |   |-- geofence.ts               # Geofence management operations
|   |   |-- interactive-map.ts        # Interactive map overlay resolution
|   |   |-- isochrone.ts              # Accessibility analysis
|   |   |-- matrix.ts                 # Distance and travel-time matrix
|   |   |-- reverse-geocode.ts        # Reverse geocoding functionality
|   |   |-- round-trip.ts             # Circular route generation
|   |   |-- routing.ts                # Route planning and optimization
|   |   |-- search-along-route.ts     # POI discovery along routes
|   |   |-- search.ts                 # Location search functionality
|   |   |-- static-map-render.ts      # Visual map image generation
|   |   |-- stop-optimization.ts      # Multi-stop route optimization
|   |   +-- weather.ts                # Current weather, forecasts and weather along a route
|   |-- apps/                         # MCP Apps (inline UI) resources
|   |   +-- interactive-map-html.ts   # MapLibre GL JS interactive-map HTML template
|   |-- types/
|   |   |-- enums.ts                  # Shared enums / REST API constants
|   |   +-- index.ts                  # Common types, interfaces, and type guards
|   +-- utils/
|       |-- requests.ts               # HTTP client using native fetch (auth, timeout, JSON/binary helpers)
|       |-- logger.ts                 # stderr logger; info/warn/debug gated by VERBOSE, errors always logged
|       |-- create-ui-resource.ts     # MCP Apps UI resource helper
|       |-- entry-point.ts            # Detects whether a module is the process entry point
|       |-- polyline.ts               # Encoded-polyline helpers
|       |-- routing-type.ts           # Routing-type sanitization
|       |-- strip-descriptions.ts     # Publishes nested output schemas without field descriptions
|       +-- vehicle-payload.ts        # Vehicle / EV block of routing and isochrone requests
|-- test/                             # Vitest test suite (mirrors src/)
|   |-- integration/                  # Integration tests
|   |-- config/                       # Config/env tests
|   |-- schemas/                      # Schema validation tests
|   |-- services/                     # Service tests
|   |-- tools/                        # Tool tests
|   |-- apps/                         # UI app tests
|   |-- scripts/                      # Release, changelog and packaging script tests
|   |-- types/                        # Type-guard tests
|   +-- utils/                        # Utility tests
|-- dist/                             # Build output (ESM bundles + type declarations)
|-- coverage/                         # Test coverage reports
|-- package.json                      # Project configuration and dependencies
|-- tsconfig.json                     # TypeScript compiler configuration
+-- vitest.config.ts                  # Vitest test configuration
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
- Limit line length to 120 characters (Prettier `printWidth`)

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

# Start in development mode with tsx
npm run dev

# Watch mode for development (auto-restart on changes)
npm run watch

# Clean build directory
npm run clean

# Also remove node_modules, the git hooks and release leftovers (never .env); run npm ci after
npm run clean:deep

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

### Release (maintainers)

Changes wait under `## [Unreleased]` in CHANGELOG.md while they are developed. To prepare a release, set the
version and rename that heading to `## [<version>] - <release day>`: `npm run release` refuses any `## [Unreleased]`
heading, even an empty one.

```bash
# Set the version in package.json and package-lock.json, then in manifest.json
npm version <version> --no-git-tag-version
npm run sync:manifest

# From a clean checkout, with the CHANGELOG.md entry for the version dated today:
# checks, builds, starts both bundles and packs the npm tarball; publishes nothing
npm run release

# Then publish the tarball it checked (npm publish in the project folder is refused)
npm login
npm publish magiclane-mcp-server-<version>.tgz
```

Then create a GitHub release `v<version>` from the same commit: the Build MCPB workflow
(`.github/workflows/build-mcpb.yml`) builds the Claude Desktop extension (`.mcpb`) and attaches it to the release.

## Development Patterns & Testing instructions

### Architecture Overview

The MagicLane MCP Server follows a modular architecture with clear separation between:

- **MCP Server Class**: Handles tool registration and request routing
- **Tool Layer**: Abstract BaseTool class extended by concrete tools implementations
- **Service Layer**: Business logic for geospatial operations (search, routing, isochrone, matrix, geofence, weather, maps)
- **Schema Layer**: Zod validation schemas for type safety and input validation
- **Utility Layer**: `fetch`-based HTTP client (auth, timeout), VERBOSE-gated logger, and shared functionality

### Core Patterns

#### 1. MCP Server Implementation

The server uses a class-based architecture with centralized tool registration:

```typescript
/**
 * Main MCP server implementation
 * Handles tool registration and request routing
 */
export class MapServer {
  private server: McpServer;
  // The ten tools come from createTools() in src/tools/index.ts, which the HTTP server uses too.
  private tools = createTools({ saveMapHtml: true });

  constructor() {
    this.server = new McpServer({ name: NAME, version: VERSION }, { capabilities: { tools: {}, logging: {} } });
    this.setupToolHandlers();
  }

  /**
   * Register all geospatial tools with the MCP server
   */
  private setupToolHandlers(): void {
    for (const tool of this.tools) {
      tool.installTo(this.server);
      logger.info(`Registered tool: ${tool.name}`);
    }
  }

  async start(): Promise<void> {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    logger.info(`${NAME} v${VERSION} started on stdio`);
  }
}
```

#### 2. BaseTool Pattern (Template Method)

All tools inherit from an abstract `BaseTool` class that enforces consistent structure and error handling:

```typescript
/**
 * Abstract base class for all MCP tools
 * Enforces consistent structure and error handling across tools
 */
export abstract class BaseTool<InputSchema extends ZodTypeAny, OutputSchema extends ZodTypeAny = ZodTypeAny> {
  /** Unique tool identifier */
  abstract readonly name: string;

  /** Tool description for AI agents */
  abstract readonly description: string;

  /** Tool metadata annotations (title, readOnlyHint, openWorldHint, ...) */
  abstract readonly annotations: ToolAnnotations;

  /** Zod schema for input validation (passed via the constructor) */
  readonly inputSchema: InputSchema;

  /** Zod schema of the structured output; published to clients and checked on every result */
  readonly outputSchema?: OutputSchema;

  constructor(params: { inputSchema: InputSchema; outputSchema?: OutputSchema }) {
    this.inputSchema = params.inputSchema;
    this.outputSchema = params.outputSchema;
  }

  /**
   * Tool logic (implemented by subclasses). Input is validated against
   * `inputSchema` by the MCP SDK before this is invoked.
   */
  abstract run(rawInput: unknown, extra?: RequestHandlerExtra<any, any>): Promise<CallToolResult>;

  /**
   * Register this tool with the MCP server.
   * Wraps execution in try/catch: unexpected exceptions are logged with their
   * real message but returned to the client as a GENERIC error flagged with
   * `isError: true` (internal details never leak).
   */
  installTo(server: McpServer): RegisteredTool {
    return server.registerTool(
      this.name,
      {
        title: this.annotations.title,
        description: this.description,
        inputSchema: (this.inputSchema as unknown as z.ZodObject<any>).shape,
        // The schema itself, not its shape, so object options (strict / strip) are kept
        ...(this.outputSchema && { outputSchema: this.outputSchema }),
        annotations: this.annotations,
      },
      async (args: any, extra: any) => {
        try {
          return await this.run(args, extra);
        } catch (error) {
          this.log('error', error instanceof Error ? error.message : 'Unknown error occurred');
          return this.errorResponse({
            error: `${this.name} failed due to an unexpected internal error`,
            status_code: 500,
          });
        }
      }
    );
  }

  /** Helper to create text response */
  protected textResponse(data: unknown): CallToolResult {
    return {
      content: [{ type: 'text', text: JSON.stringify(data) }],
    };
  }

  /** Helper to create a text response plus structuredContent checked against the output schema */
  protected structuredResponse(structured: z.infer<OutputSchema>, text: unknown = structured): CallToolResult {
    return { ...this.textResponse(text), structuredContent: this.validateOutput(structured) };
  }

  /** Helper to create an error response (marks the result with isError: true) */
  protected errorResponse(error: unknown): CallToolResult {
    return {
      content: [{ type: 'text', text: JSON.stringify(error) }],
      isError: true,
    };
  }

  /** Helper to create image response */
  protected imageResponse(buffer: Uint8Array, mimeType: string = 'image/png'): CallToolResult {
    const base64Image = Buffer.from(buffer).toString('base64');
    return {
      content: [{ type: 'image', data: base64Image, mimeType }],
    };
  }
}
```

#### 3. Tool Implementation Pattern

```typescript
/**
 * Location search tool implementation
 * Extends abstract BaseTool class for consistent structure
 */
export class LocationSearchTool extends BaseTool<typeof LocationSearchParametersSchema, typeof WaypointResultsSchema> {
  readonly name = 'location_search';
  readonly description = 'Search for locations, places, and points of interest ...';
  readonly annotations = {
    title: 'Location Search',
    readOnlyHint: true,
    openWorldHint: true,
  };

  constructor() {
    super({ inputSchema: LocationSearchParametersSchema, outputSchema: WaypointResultsSchema });
  }

  async run(rawInput: unknown): Promise<CallToolResult> {
    const input = rawInput as SearchParameters;
    const searchResponse = await getSearchContent(input);
    if (isErrorResponse(searchResponse)) return this.errorResponse(searchResponse);
    // structuredContent must match the output schema; the text block stays the plain list
    return this.structuredResponse({ results: searchResponse }, searchResponse);
  }
}
```

#### 4. Schema Validation with Zod

All inputs use Zod schemas for both compile-time types and runtime validation:

```typescript
/**
 * Input parameters schema for search operations
 */
export const SearchParametersSchema = z.object({
  text: z.string().describe('Primary search query text (mandatory for all search types)'),

  target: TargetType.describe(
    "Type of result: 'pois' (Points of Interest), 'addresses' (street addresses), or 'cities'. \
    IMPORTANT: When searching for POIs (restaurants, shops, landmarks), \
    you MUST set target to 'pois' AND provide at least one poi_category."
  ),

  // location_search publishes every category of the Search API as an enum; the tools that
  // only resolve a place name accept the same values as a plain string (see poiCategoriesField).
  poi_categories: z.array(PoiCategoriesType).max(25).optional().describe(
    'POI category filters. REQUIRED when target="pois"; ignored otherwise. \
    Broad categories such as "gas_stations", "parking", "food&drink", "accommodation", \
    or detailed ones such as "pharmacy", "bakery", "car_park".'
  ),

  reference_location: ReferenceLocationSchema.describe(
    "Reference location for geographic context. Provide either 'coordinates' (preferred) \
    or 'location_text' (city/region/country name)."
  ),

  locale: z.string().default('en').describe('ISO 639-2 / ISO 639-3 language code (default "en")'),

  limit: z.number().int().positive().default(5).describe(
    'Maximum number of results to return (default: 5). \
    Results are automatically ranked by relevance.'
  ),
});

/** Type definition inferred from schema */
export type SearchParameters = z.infer<typeof SearchParametersSchema>;
```

### Testing Framework

The project uses Vitest 4 with comprehensive coverage reporting:

#### Test Structure

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LocationSearchTool } from '../../src/tools/location-search-tool.js';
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
    const places = [{ name: 'Paris', coordinates: [2.35, 48.85] as [number, number] }];
    vi.spyOn(searchService, 'getSearchContent').mockResolvedValue(places);

    // Act
    const result = await (tool as any).run({
      text: 'Paris',
      target: 'cities',
      reference_location: { location_text: 'France' },
    });

    // Assert
    expect(result.isError).toBeFalsy();
    expect(JSON.parse(result.content[0].text)).toEqual(places);
    expect(result.structuredContent).toEqual({ results: places });
  });

  it('should handle search errors gracefully', async () => {
    // Arrange
    vi.spyOn(searchService, 'getSearchContent').mockResolvedValue({ error: 'No results found', status_code: 404 });

    // Act
    const result = await (tool as any).run({
      text: 'Nowhere',
      target: 'cities',
      reference_location: { location_text: 'Unknown' },
    });

    // Assert
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('No results found');
  });
});
```

### Key Implementation Principles

1. **Type Safety**: Full TypeScript support with runtime validation using Zod
2. **Tool Pattern**: Abstract BaseTool class with consistent structure and error handling
3. **Error Handling**: Consistent error propagation and sanitization across all layers
4. **Modularity**: Clear separation between tool, service, schema, and utility layers
5. **Testing**: Comprehensive test coverage with Vitest (tools, services, schemas, utils)
6. **Security**: Input validation, API key protection, and a `fetch`-based HTTP client with per-request timeouts

Consistency is key to maintainability. When adding new features or tools, study how similar functionality is implemented and maintain the same patterns and conventions throughout the codebase.
