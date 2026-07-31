# MagicLane MCP Server - Claude Development Guide

This file contains essential information for Claude when working with the MagicLane MCP Server project. Claude automatically pulls this into context for all conversations.

## Quick Commands

```bash
# Development
npm install                    # Install dependencies
npm run build                  # Build TypeScript -> JavaScript
npm run dev                    # Start dev server with ts-node
npm run watch                  # Auto-restart on changes
npm start                      # Run compiled server

# Testing
npm test                       # Run full test suite (Vitest)
npm run test:watch             # Auto-rerun tests on changes
npm run test:ui                # Open Vitest UI
npm run test:coverage          # Generate coverage report
npm run type-check             # TypeScript validation only

# Maintenance
npm run clean                  # Remove build directory
```

## Project Structure

```
|-- src/                              # Source code directory
|   |-- map-server.ts                 # Main MCP server (stdio transport)
|   |-- map-server-http.ts            # HTTP/SSE server entry point
|   |-- version.ts                    # Package name/version constants
|   |-- config/                       # Configuration management
|   |   |-- env.ts                    # Environment variable validation (Zod): API key, VERBOSE, HTTP timeout
|   |   +-- constants.ts              # API endpoints, HTTP/retry, and tool default constants
|   |-- tools/                        # MCP tool implementations
|   |   |-- base-tool.ts              # Abstract base class for all tools
|   |   +-- *-tool.ts                 # One class per tool (location-search, route-planner, isochrone,
|   |                                 #   round-trip, reverse-geocode, geofence, map-render, interactive-map)
|   |-- schemas/                      # Zod request/response validation schemas
|   |   +-- *-parameters.ts           # Schema + inferred types for each tool/service
|   |-- services/                     # Business logic layer
|   |   |-- geofence.ts               # Geofence management operations
|   |   |-- interactive-map.ts        # Interactive map overlay resolution
|   |   |-- isochrone.ts              # Accessibility analysis
|   |   |-- reverse-geocode.ts        # Reverse geocoding functionality
|   |   |-- round-trip.ts             # Circular route generation
|   |   |-- routing.ts                # Route planning and optimization
|   |   |-- search-along-route.ts     # POI discovery along routes
|   |   |-- search.ts                 # Location search functionality
|   |   |-- static-map-render.ts      # Visual map image generation
|   |   +-- stop-optimization.ts      # Multi-stop route optimization
|   |-- apps/                         # MCP Apps (inline UI) resources
|   |   +-- interactive-map-html.ts   # MapLibre GL JS interactive-map HTML template
|   |-- types/
|   |   |-- enums.ts                  # Shared enums / REST API constants
|   |   +-- index.ts                  # Common types, interfaces, and type guards
|   +-- utils/
|       |-- requests.ts               # HTTP client using native fetch (auth, timeout, JSON/binary helpers)
|       |-- logger.ts                 # stderr logger; info/warn/debug gated by VERBOSE, errors always logged
|       |-- create-ui-resource.ts     # MCP Apps UI resource helper
|       |-- polyline.ts               # Encoded-polyline helpers
|       +-- routing-type.ts           # Routing-type sanitization
|-- test/                             # Vitest test suite (mirrors src/)
|   |-- integration/                  # Integration tests
|   |-- config/                       # Config/env tests
|   |-- schemas/                      # Schema validation tests
|   |-- services/                     # Service tests
|   |-- tools/                        # Tool tests
|   |-- apps/                         # UI app tests
|   +-- utils/                        # Utility tests
|-- dist/                             # Build output (ESM bundles + type declarations)
|-- coverage/                         # Test coverage reports
|-- package.json                      # Project configuration and dependencies
|-- tsconfig.json                     # TypeScript compiler configuration
+-- vitest.config.ts                  # Vitest test configuration
```

## Core Architecture

- **MCP Server**: TypeScript class-based implementation using `@modelcontextprotocol/sdk`
- **Tool Pattern**: Abstract `BaseTool` class extended by concrete tool implementations
- **Eight Tools**: location_search, route_planner, round_trip, isochrone_calculator, reverse_geocode, geofence_manager, static_map_render and interactive_map
- **Validation**: Zod schemas for runtime type safety and input validation
- **API Integration**: MagicLane geospatial services via a native `fetch` HTTP client (auth, per-request timeout)
- **Testing**: Vitest with comprehensive coverage (tools, services, schemas, utils)

## Code Style Guidelines

- **TypeScript**: Strict mode enabled, full type safety required
- **Imports**: Use ES modules (`import/export`), destructure when possible
- **Naming**: camelCase variables, PascalCase types, kebab-case files
- **Indentation**: 2 spaces
- **Quotes**: Single quotes preferred
- **Line length**: 100 characters max
- **JSDoc**: Comprehensive documentation for all functions

## Development Workflow

### When Adding New Features

1. **Plan first**: Ask Claude to create a plan before coding
2. **Schema validation**: Define Zod schemas for input validation
3. **Tool class**: Create new tool extending BaseTool if adding a new capability
4. **Service layer**: Implement business logic in appropriate service file
5. **Tool registration**: Add tool to MapServer.tools array
6. **Error handling**: Use consistent error propagation pattern
7. **Tests**: Write Vitest tests for tools, services, and schemas
8. **Documentation**: Update JSDoc comments

### Tool Implementation Pattern

```typescript
// 1. Extend BaseTool abstract class
export class ExampleTool extends BaseTool<typeof ExampleParametersSchema> {
  readonly name = 'example_tool';
  readonly description = 'Tool description for Claude';
  readonly schema = ExampleParametersSchema;

  protected async execute(input: ExampleParameters): Promise<ToolResult> {
    const result = await getExampleContent(input);
    return this.textResponse(JSON.stringify(result));
  }
}

// 2. Register tool in MapServer constructor
this.tools = [
  new ExampleTool(),
  // ... other tools
];

// 3. Implement service function
export async function getExampleContent(params: ExampleParameters): Promise<ExampleResponse | ErrorResponse> {
  // Input validation, API call, response processing
}
```

## Testing Instructions

- **Run tests frequently**: Use `npm test` after making changes
- **Watch mode**: Use `npm run test:watch` for continuous testing
- **Coverage reports**: Use `npm run test:coverage` to check coverage
- **Test organization**: Mirror `src/` structure in `test/` directory
- **Mocking**: Use `vi.spyOn()` for service-level mocking
- **Focus on edge cases**: Test validation, error handling, API failures

## Important Files

- `src/map-server.ts` - Main MCP server class with tool registration
- `src/tools/base-tool.ts` - Abstract base class for all tools
- `src/tools/*Tool.ts` - Individual tool implementations
- `src/services/` - Core business logic for each geospatial capability
- `src/schemas/` - Input validation schemas (critical for type safety)
- `src/utils/requests.ts` - HTTP client (native `fetch`): auth, per-request timeout, JSON/binary helpers
- `src/utils/logger.ts` - stderr logger; info/warn/debug gated by the `VERBOSE` env var, errors always logged
- `src/config/env.ts` - Environment configuration validation (Zod): `MAGICLANE_API_KEY`, `VERBOSE`, `HTTP_TIMEOUT_SECONDS`
- `test/` - Vitest test suite mirroring src/ structure
- `package.json` - Dependencies and npm scripts
- `tsconfig.json` - TypeScript configuration (strict mode)
- `vitest.config.ts` - Test configuration

## API Integration

- **Base URL**: `https://api.magiclane.net/api/v1/`
- **Authentication**: API key via `MAGICLANE_API_KEY` environment variable
- **Error handling**: Consistent `ErrorResponse` pattern throughout
- **Rate limiting**: Built into MagicLane API, depending on MagicLane's free-access policy.
- **Timeout**: 30-second default in HTTP client

## Security & Best Practices

- **Input validation**: All parameters validated via Zod schemas
- **Error sanitization**: Never expose internal errors to users
- **API key protection**: Environment variable only, never hardcoded
- **Type safety**: Strict TypeScript compilation, runtime validation
- **Immutable patterns**: Prefer functional programming approaches

## Common Gotchas

- **Tool names**: Use snake_case identifiers without any prefix (e.g. `location_search`, `interactive_map`); MCP clients namespace them with the server name automatically
- **Schema exports**: Export both schema and inferred type from schema files
- **Error responses**: Use `isErrorResponse()` type guard consistently
- **Async patterns**: All service functions return Promise with error handling
- **Build requirement**: Must run `npm run build` before `npm start`

## Environment Setup

```bash
# Required: Node.js 22+, API key
export MAGICLANE_API_KEY="your_api_key_here"
npm install
npm run build
npm test  # Verify setup
```

## When Working with Claude

- **Be specific**: Mention exact file paths and function names
- **Use examples**: Reference existing tools for implementation patterns
- **Test frequently**: Run tests after each significant change
- **Plan first**: Ask Claude to explain approach before coding
- **Type safety**: Ensure all changes maintain TypeScript strict mode compliance
- **Follow patterns**: Study existing tools before adding new functionality

#

_This guide is optimized for Claude to understand the project structure, conventions, and development practices. Updated as the project evolves._
