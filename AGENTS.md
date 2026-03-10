# MagicLane MCP Server - Agent Development Guide

## Project Overview

The **MagicLane MCP Server** is a TypeScript-based Model Context Protocol (MCP) server that provides comprehensive geospatial intelligence capabilities to AI agents and applications. This server enables AI systems to seamlessly integrate location-based services and spatial analysis into their workflows.

### Core Capabilities

- **Location Search**: Find addresses, POIs, and geographic coordinates with fuzzy matching and contextual understanding
- **Route Planning**: Generate optimized routes for multiple transport modes (car, bicycle, foot, public transport)
- **Multi-Stop Optimization**: Find points of interest along calculated routes and efficient multi-destination journeys
- **Contextual POI Discovery**: Discover relevant points of interest with intelligent filtering and category-based search
- **Accessibility Analysis**: Create isochrone maps for reachability and catchment area analysis
- **Reverse Geocoding**: Convert coordinates to detailed address information
- **Round Trip Planning**: Generate circular routes starting and ending at the same location
- **Geofence Management**: Create and manage geographic boundaries for asset monitoring and location-based services
- **Renderer Visualization**: Generate visual map images of calculated routes, isochrones, and static maps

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
│   ├-- schemas/                    # Request validation schemas
│   │   +-- *-parameters.ts         # Individual schema parameters for each service tool
│   ├-- services/                   # Business logic layer
│   │   ├-- geofence.ts             # Geofence management operations
│   │   ├-- isochrone.ts            # Accessibility analysis
│   │   ├-- reverse-geocode.ts      # Geocoding reverse functionality
│   │   ├-- round-trip.ts           # Circular route generation
│   │   ├-- routing.ts              # Route planning and optimization
│   │   ├-- search-along-route.ts   # POI discovery along routes
│   │   ├-- search.ts               # Location search functionality
│   │   ├-- static-map-render.ts    # Visual map image generation
│   │   +-- stop-optimization.ts    # Multi-stop route optimization
│   ├-- types/
│   │   ├-- enums.ts                # REST API constants
│   │   +-- index.ts                # Common types and interfaces
│   └-- utils/
│       ├-- httpPipeline.ts         # HTTP client with retry/auth policies
│       ├-- logger.ts               # Logging utility (info level default)
│       +-- requests.ts             # HTTP client with retry logic
|-- test/                           # Vitest test suite
|   |-- integration/                # Integration tests
|   |-- schemas/                    # Schema validation tests
|   |-- services/                   # Service tests
|   |-- tools/                      # Tool tests
|   +-- utils/                      # Utility tests
|-- dist/                           # Rollup bundled output (ESM)
|-- build/                          # TypeScript compiled output
|-- coverage/                       # Test coverage reports
|-- package.json                    # Project configuration and dependencies
|-- tsconfig.json                   # TypeScript compiler configuration
+-- vitest.config.ts                # Vitest test configuration
```

```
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

The server uses a class-based architecture with centralized tool registration:

```typescript
/**
 * Main MCP server implementation
 * Handles tool registration and request routing
 */
export class MapServer {
  private server: McpServer;
  private tools = [
    new MapRenderTool(),
    new RoutePlannerTool(),
    new RoundTripTool(),
    new IsochroneTool(),
    new LocationSearchTool(),
    new ReverseGeocodeTool(),
  ];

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
export abstract class BaseTool<TSchema extends z.ZodTypeAny> {
  /** Unique tool identifier */
  abstract readonly name: string;

  /** Tool description for AI agents */
  abstract readonly description: string;

  /** Zod schema for input validation */
  abstract readonly schema: TSchema;

  /**
   * Execute the tool logic (implemented by subclasses)
   */
  protected abstract execute(input: z.infer<TSchema>): Promise<ToolResult>;

  /**
   * Register this tool with the MCP server
   * Wraps execution in try/catch for consistent error handling
   */
  register(server: McpServer): void {
    server.tool(this.name, this.description, (this.schema as any).shape, async (input: z.infer<TSchema>) => {
      try {
        logger.info(`Executing tool: ${this.name}`);
        const result = await this.execute(input);
        logger.info(`Tool ${this.name} completed successfully`);
        return result;
      } catch (error) {
        logger.error(`Error in tool ${this.name}: ${error}`);
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({
                error: error instanceof Error ? error.message : 'Unknown error occurred',
              }),
            },
          ],
        };
      }
    });
  }

  /** Helper to create text response */
  protected textResponse(data: unknown): ToolResult {
    return {
      content: [{ type: 'text', text: JSON.stringify(data) }],
    };
  }

  /** Helper to create image response */
  protected imageResponse(buffer: Uint8Array, mimeType: string = 'image/png'): ToolResult {
    const base64Image = Buffer.from(buffer).toString('base64');
    return {
      content: [{ type: 'image', data: base64Image, mimeType }],
    };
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
  readonly name = 'location_search';
  readonly description = 'Use this tool only when the user explicitly asks to search for a place or coordinates';
  readonly schema = SearchParametersSchema;

  protected async execute(input: SearchParameters): Promise<ToolResult> {
    const searchResponse = await getSearchContent(input);
    return this.textResponse(searchResponse);
  }
}
```

#### 3. Schema Validation with Zod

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

  poi_categories: z.array(PoiCategoriesType).optional().describe(
    "List of POI categories matching the 'text' keyword. \
    Valid categories: 'gas_stations', 'parking', 'food&drink', 'accommodation', \
    'medical_services', 'shopping', 'car_services', 'public_transport', 'wiki', \
    'education', 'entertainment', 'public_services', 'geographic_area', 'business', \
    'sightseeing', 'religious_places', 'sports', etc."
  ),

  reference_location: ReferenceLocationSchema.describe(
    "Reference location for geographic context. Provide either 'coordinates' (preferred) \
    or 'location_text' (city/region/country name)."
  ),

  locale: z.string().default('en').describe("ISO 3166-1 language code (default 'en')"),

  limit: z.number().int().positive().default(5).describe(
    'Maximum number of results to return (default: 5). \
    Results are automatically ranked by relevance.'
  ),
});

/** Type definition inferred from schema */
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
