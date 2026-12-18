# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.0] - 2026-12-18

### Added

- Distance Matrix tool (`distance_matrix`): road distances and travel times between every pair of 2 to 25 locations
- Weather tool (`weather`): current weather, hourly and daily forecasts and the weather along a route, with official weather warnings
- Route Planner: the EV options of the Routing API, route `sections`, alternative routes (`alternatives`), `route_format` to get the route as instructions, points or an encoded polyline, and `notes` when a result needs a word of caution (a replaced `type`, charging planned at AC power, a place resolved far from its reference location)
- Round Trip: `notes` when the loop is far from the requested range
- Isochrone: energy isochrones for electric cars and trucks, and the `profile`, `fitness_factor`, `emergency` and geofence-avoidance options
- Geofence Manager: search by keywords with paging, update of properties and geometry, delete by keywords, and `not_found` for unknown IDs
- Search: every POI category the Search API accepts (279), detailed and broad
- Interactive Map: alternative routes drawn under the main route; overlays that could not be drawn are named (`skipped`)
- All tools: an output schema with `structuredContent`; requests to the Magic Lane API are retried after connection failures and, for lookups, after busy or gateway answers
- HTTP server: `TRUST_PROXY` for rate limiting behind a reverse proxy
- Docs: setup guides for Grok Build (formerly Cursor), Antigravity, Claude Code and other clients

### Changed

- **Breaking:** `isochrone_calculator` is renamed to `isochrone` and its result lists every requested range (`{ isochrones: [...] }`); inputs the APIs reject are no longer offered (electric vehicles and `transport: public` on round trips, `transport: public` and the charging-stop fields on isochrones, twelve POI categories such as `parking_garage`)
- Geofence Manager: a read needs at least one filter; `properties` values must be strings, numbers, booleans or arrays of those
- HTTP server: `/metrics` needs the API key; an invalid `MCP_PORT` or rate-limit setting stops the server at start-up; tool arguments are no longer logged
- All tools: array inputs have upper bounds, so one call cannot fan out into unbounded API requests; `tools/list` is a third smaller (262 KB to 171 KB)
- Package: dependencies are pinned with `npm-shrinkwrap.json`; importing the package no longer starts a server

### Fixed

- Search: place names resolve to the intended place far more often (a landmark works as reference location, results near the reference point come first, an exact name match is preferred)
- Route Planner: `details`, `number_of_routes` and `vehicle.ev.batt_capacity` take effect
- Round Trip: a start point without a name no longer fails the result
- Isochrone: a departure in a pedestrian zone no longer gives an area a few meters wide
- Geofence Manager: point checks work (every check failed output validation), unknown IDs answer 404 instead of 500, REST-style field names are accepted, and an ID filter is honoured in area searches
- Reverse Geocode: polygon searches work, a circle center given by name is resolved, and a place the API lists several times is returned once
- Interactive Map: wrong overlay parameters are reported with the field that is wrong, isochrone ranges are shown in their own unit, labels include the street again, a map keeps its lines when a host forwards a result without geometry, and the Download button waits for the app's dialog, offers the map as a text file when the app refuses HTML, and says how to get the file where the app cannot download. Security: the map accepts messages only from its host window and takes only hex colors from map data, MapLibre is loaded with integrity hashes, saved copies go to a private folder, and the map says that its files contain the API key
- All tools: error messages carry the Magic Lane API's own reason, not only the HTTP status
- HTTP server: `ALLOWED_ORIGINS` accepts every listed origin, `/metrics` is valid Prometheus text, and a malformed body gets a JSON-RPC parse error. Security: `/metrics` is rate limited, requests are authenticated before their body is read, and answers carry no stack trace or `X-Powered-By` header
- Docs and deployment: the HTTP guide called the tools `magiclane-<name>`, names the server does not register; the Nginx example serves HTTPS; the Docker image runs as a non-root user with production dependencies only

## [1.2.2] - 2026-07-28

### Added

- Interactive Map: multiple overlays on one map via the `overlayParameters` array — mix routes, isochrones, geofences, search results, and locations, each shape drawn in its own color with a color-coded "Extra info" panel
- Interactive Map: new `geofence` and `path` display types
- `VERBOSE` environment variable gating info/debug logging (errors always logged)

### Changed

- Route labels reverse-geocode coordinate-only waypoints instead of showing "Input origin coordinates" placeholders
- HTTP server: the `magiclane-api-key` (or `Authorization: Bearer`) header must now match the configured `MAGICLANE_API_KEY`; previously any non-empty value was accepted
- Demo HTML files no longer embed a real API token

### Fixed

- Interactive Map widget: escape all externally-sourced text interpolated into the map document (script payloads and legend labels)
- Complete `_spedelec` e-bike profiles to the vehicle profile enum (previously documented but rejected by validation)

## [1.2.1] - 2026-06-03

### Added

- Vehicle specifications for Round Trip and Isochrone tools: dimensions, EV battery/charging parameters, and bike/pedestrian sub-profiles

### Changed

- Search-along-route now widens its window progressively and falls back gracefully in sparse areas

### Fixed

- General stability and bug fixes across routing and searching services

## [1.2.0] - 2026-05-06

### Added

- Interactive Map tool. Supports five display types: `location`, `routing`, `isochrone`, `round_trip`, and `search_results`
- MCP Apps resource registration with Content Security Policy configuration for MagicLane and MapLibre CDN domains

## [1.1.1] - 2026-03-30

### Changed

- Added `readOnlyHint` and `openWorldHint` annotations to all tools for better agent integration
- Added a `release` script to automate the release process

### Fixed

- Ensure consistent version information across distributed artifacts

## [1.1.0] - 2026-02-25

### Added

- Round Trip Planning tool
- Reverse Geocoding tool
- Static Map Rendering tool
- Geofence Management tool

### Changed

- Extends routing parameters to include vehicle specifications

## [1.0.1] - 2025-12-17

### Fixed

- Remove postinstall build script to prevent install failures for consumers

## [1.0.0] - 2025-12-14

- Initial release of **MagicLane MCP Server**:
  - Complete implementation of various geospatial tools
  - Comprehensive test framework with shared utilities
  - Schema validation with Zod
  - TypeScript strict mode compliance
