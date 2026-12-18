# MagicLane MCP Server - Claude Development Guide

This file contains essential information for Claude when working with the MagicLane MCP Server project. Claude automatically pulls this into context for all conversations.

## Quick Commands

```bash
# Development
npm install                    # Install dependencies
npm run build                  # Build TypeScript -> JavaScript
npm run dev                    # Start dev server with tsx
npm run watch                  # Auto-restart on changes
npm start                      # Run compiled server

# Testing
npm test                       # Run full test suite (Vitest)
npm run test:watch             # Auto-rerun tests on changes
npm run test:ui                # Open Vitest UI
npm run test:coverage          # Generate coverage report
npm run type-check             # TypeScript validation only
npm run check                  # type-check + lint + format check + spellcheck + manifest + tests with coverage

# Maintenance
npm run clean                  # Remove build directory
npm run clean:deep             # Also node_modules, the git hooks and release leftovers (.tgz, .mcpb, a shrinkwrap); never .env; npm ci after

# Release (maintainers)
npm run release                # Checks, builds, starts the bundles and packs the npm .tgz (with npm-shrinkwrap.json); publishes nothing
npm publish magiclane-mcp-server-<version>.tgz   # Then by hand: publishes that checked tarball (needs npm login)
```

Changes wait under `## [Unreleased]` in CHANGELOG.md while they are developed; `npm run check` and the tests accept that. To prepare a release, set the version (`npm version <x.y.z> --no-git-tag-version`, then `npm run sync:manifest`) and rename that heading to `## [<x.y.z>] - <release day>`. `npm run release` (`scripts/release.js`) needs a clean checkout and that entry, dated today and listing changes, and refuses any `## [Unreleased]` heading, even an empty one, and an `[unreleased]:` link definition (`scripts/changelog.mjs`). It installs from the lockfile, runs `npm run check` and `npm audit --omit=dev`, builds, and then, on the production install, starts both bundles with a fake key (`scripts/smoke.mjs`: `initialize` and `tools/list` over stdio, `GET /health` over HTTP, in an empty folder so no `.env` is read), packs the npm tarball and restores the dev install. It ends by printing the two manual steps: `npm publish` of the tarball, and a GitHub release `v<version>` from the same commit. `npm publish` in the project folder is refused by `prepublishOnly` (`scripts/refuse-folder-publish.mjs`), which names the tarball to publish; a tarball publish runs no scripts.

Publishing the GitHub release runs the Build MCPB workflow (`.github/workflows/build-mcpb.yml`), the same as the DevKit server's: it checks, builds and starts the bundles, packs the Claude Desktop extension (`magiclane-mcp-<version>.mcpb`) with the pinned mcpb 2.1.2 and attaches it to the release; it refuses a tag other than `v` plus the version in `package.json`. It also runs on the push of such a tag, and its attach job then waits up to 5 minutes for the release, so the file is attached even when GitHub starts no run for the release itself. When both run, the second finds the file attached and leaves it: a second pack has other bytes (mcpb stamps the time of packing), so the upload never uses `--clobber`; to replace the file, delete it from the release and re-run the attach job. On pushes and pull requests to `main` the workflow runs as a check and keeps the `.mcpb` as an artifact. Its actions are pinned by commit, and only the job that attaches the file may write to the repository.

The tarball pins its dependencies with an `npm-shrinkwrap.json`, the production part of `package-lock.json` (`scripts/shrinkwrap.mjs`), so `npx` installs the versions the release checked. npm 12 no longer packs or honours that file: release with npm 10 or 11 (what Node 22 and 24 ship); with npm 12 the release stops at the check that the tarball holds it. The release writes the file just before `npm pack` and removes it before restoring the dev install, since npm would install from it; never commit one.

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

## Core Architecture

- **MCP Server**: TypeScript class-based implementation using `@modelcontextprotocol/sdk`
- **Tool Pattern**: Abstract `BaseTool` class extended by concrete tool implementations
- **Ten Tools**: location_search, route_planner, round_trip, isochrone, reverse_geocode, geofence_manager, distance_matrix, weather, static_map_render and interactive_map
- **Validation**: Zod schemas for runtime type safety and input validation
- **API Integration**: MagicLane geospatial services via a native `fetch` HTTP client (auth, per-request timeout)
- **Testing**: Vitest with comprehensive coverage (tools, services, schemas, utils)

## Code Style Guidelines

- **TypeScript**: Strict mode enabled, full type safety required
- **Imports**: Use ES modules (`import/export`), destructure when possible
- **Naming**: camelCase variables, PascalCase types, kebab-case files
- **Indentation**: 2 spaces
- **Quotes**: Single quotes preferred
- **Line length**: 120 characters max (Prettier `printWidth`)
- **JSDoc**: Comprehensive documentation for all functions

## Development Workflow

### When Adding New Features

1. **Plan first**: Ask Claude to create a plan before coding
2. **Schema validation**: Define Zod schemas for input validation
3. **Tool class**: Create new tool extending BaseTool if adding a new capability
4. **Service layer**: Implement business logic in appropriate service file
5. **Tool registration**: Add the tool to `createTools()` in `src/tools/index.ts` (both servers use it)
6. **Error handling**: Use consistent error propagation pattern
7. **Tests**: Write Vitest tests for tools, services, and schemas
8. **Documentation**: Update JSDoc comments

### Tool Implementation Pattern

```typescript
// 1. Extend BaseTool with the input schema and the output schema
export class ExampleTool extends BaseTool<typeof ExampleParametersSchema, typeof ExampleResponseSchema> {
  readonly name = 'example_tool';
  readonly description = 'Tool description for Claude';
  readonly annotations = { title: 'Example', readOnlyHint: true, openWorldHint: true };

  constructor() {
    super({ inputSchema: ExampleParametersSchema, outputSchema: ExampleResponseSchema });
  }

  async run(rawInput: unknown): Promise<CallToolResult> {
    const result = await getExampleContent(rawInput as ExampleParameters);
    if (isErrorResponse(result)) return this.errorResponse(result);
    // structuredContent (checked against the output schema) plus a JSON text block
    return this.structuredResponse(result);
  }
}

// 2. Register the tool in createTools() (src/tools/index.ts)
return [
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
- `src/tools/*-tool.ts` - Individual tool implementations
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
- **Timeout**: 30-second default per attempt in the HTTP client (`HTTP_TIMEOUT_SECONDS`)
- **Retries**: requests that never reached the server, and lookups answered 429/502-504, are retried (`HTTP_CONFIG.RETRY`); requests that change data are not repeated after an answer

## Security & Best Practices

- **Input validation**: All parameters validated via Zod schemas
- **Error sanitization**: Never expose internal errors to users
- **API key protection**: Environment variable only, never hardcoded
- **Type safety**: Strict TypeScript compilation, runtime validation
- **Immutable patterns**: Prefer functional programming approaches

## Common Gotchas

- **Tool names**: snake_case identifiers that start with the subject, without any prefix (e.g. `location_search`, `route_planner`, `isochrone`, `static_map_render`); MCP clients namespace them with the server name automatically. The class and file follow the name (`route_planner` -> `RoutePlannerTool` in `route-planner-tool.ts`)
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
