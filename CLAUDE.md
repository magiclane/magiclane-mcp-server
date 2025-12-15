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
src/
|-- map-server.ts               # Main MCP server (class-based architecture)
|-- config/
|   +-- env.ts                  # Environment validation (Zod)
|-- tools/                      # Tool implementations (BaseTool pattern)
|   |-- BaseTool.ts
|   |-- RouteRenderTool.ts
|   |-- RoutePlannerTool.ts
|   |-- IsochroneTool.ts
|   +-- LocationSearchTool.ts
|-- schemas/                    # Zod validation schemas
|   |-- search-parameters.ts
|   |-- routing-parameters.ts
|   |-- routing-stops-parameters.ts
|   |-- isochrone-parameters.ts
|   +-- stop-optimization-parameters.ts
|-- services/                   # Core business logic
|   |-- search.ts               # Location search functionality
|   |-- map-rendering.ts        # Visual map image generation
|   |-- routing.ts              # Route planning and optimization
|   |-- isochrone.ts            # Accessibility analysis
|   |-- search-along-route.ts   # POI discovery along routes
|   +-- stop-optimization.ts    # Multi-stop route optimization
|-- types/                      # TypeScript definitions
+-- utils/                      # HTTP pipeline & logger
    |-- httpPipeline.ts
    +-- logger.ts

test/                           # Vitest test suite
|-- tools/                      # Tool tests
|-- services/                   # Service tests
|-- schemas/                    # Schema validation tests
|-- utils/                      # Utility tests
+-- integration/                # Integration tests

dist/                           # Rollup ESM bundle
build/                          # TypeScript compiled output
coverage/                       # Test coverage reports
```

## Core Architecture

- **MCP Server**: TypeScript class-based implementation using `@modelcontextprotocol/sdk`
- **Tool Pattern**: Abstract `BaseTool` class extended by 4 concrete tool implementations
- **Four Tools**: location_search, route_planner, route_render, isochrone_calculator
- **Validation**: Zod schemas for runtime type safety and input validation
- **API Integration**: MagicLane geospatial services via HTTP pipeline (auth, retry, logging)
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
  readonly name = 'magiclane-example_tool';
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
- `src/tools/BaseTool.ts` - Abstract base class for all tools
- `src/tools/*Tool.ts` - Individual tool implementations
- `src/services/` - Core business logic for each geospatial capability
- `src/schemas/` - Input validation schemas (critical for type safety)
- `src/utils/httpPipeline.ts` - HTTP client with retry/auth/logging policies
- `src/utils/logger.ts` - Logger with info level default
- `src/config/env.ts` - Environment configuration validation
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

- **Tool names**: Must include "magiclane-" prefix for MCP registration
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
