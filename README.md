# Magic Lane MCP Server

## Introduction

The **Magic Lane Model Context Protocol (MCP) Server** enables any AI agent or application to become a **geospatially intelligent assistant**, capable of acting as a reliable companion for pedestrians, cyclists, and drivers alike.

Built on top of **Magic Lane's advanced mapping and routing technology**, this TypeScript-based MCP server empowers AI agents to:

- Understand and process geospatial data,
- Interpret user intent in a spatial context, and
- Deliver accurate, contextually relevant navigation guidance.

By leveraging **Magic Lane's global map data** and **real-time geospatial intelligence**, the MCP Server enables deeply personalized navigation and trip-planning experiences through four core tools:

- **Intelligent Search** - Find addresses, points of interest (POIs), or coordinates with intelligent search capabilities and POI category filtering.

- **Smart Routing** - Generate optimized routes between multiple waypoints with support for various transport modes, route preferences, and dynamic POI integration.

- **Route Visualization** - Create visual map images of calculated routes for immediate geographical context and presentation.

- **Isochrone Analysis** - Calculate reachability polygons showing areas accessible within specific time or distance constraints, with optional visual rendering.

Together, these capabilities enable AI agents to act as **true geospatial copilots** - understanding spatial context, anticipating user needs, and optimizing every journey with precision and ease.

**Transport Options:** The server supports both **stdio** (for MCP-native clients like Claude Desktop) and **HTTP** (for web applications, serverless deployments, and custom integrations).

![Magic Lane MCP Server Demo](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/examples/claude-demo.gif?raw=true)

## Getting Started

### Prerequisites

The **Magic Lane MCP Server** integrates seamlessly with any AI application or agent, providing access to geospatial data and navigation functionality. Before setup, ensure you have the following:

**System Requirements:**

1. **Node.js 22+** installed ([Download here](https://nodejs.org/))
2. **npm** (comes with Node.js)
3. A valid **Magic Lane API Key** (for access to map data)
4. An **MCP-compatible AI client**, such as:
   - [Claude Desktop](https://claude.ai/download)
   - [Cursor IDE](https://cursor.sh/)
   - **Visual Studio Code** with [GitHub Copilot](https://github.com/features/copilot)

**Verify Prerequisites:**

```bash
# Check Node.js version (should be 22+)
node --version

# Check npm version
npm --version
```

### Quick Start

For immediate testing, use npx to run the server without installation:

```bash
# Set your API key as environment variable
export MAGICLANE_API_KEY="your_api_key"

# Run the server directly
npx @magiclane/mcp-server
```

### API Key Setup

To obtain a Magic Lane API token, follow our [step-by-step guide](https://developer.magiclane.com/docs/guides/get-started). The detailed steps are:

1. **Create a Magic Lane Account**
   - Visit [developer.magiclane.com/api/register](https://developer.magiclane.com/api/register) and register for a free account.

2. **Generate an API Key**
   - Log in to your account
   - Navigate to the [Projects Dashboard](https://developer.magiclane.com/api/dashboard)
   - Follow the instructions to generate your unique API key, which will serve as your access token for the MCP Server

### Installation

To explore and integrate the MCP Server locally, follow these steps to install dependencies and build the project:

```bash
# Clone or navigate to the Magic Lane MCP Server directory
cd path/to/magiclane-mcp/mcp-server

# Install dependencies
npm install

# Build the TypeScript project
npm run build

# Verify the build was successful
ls dist/  # Should show map-server.esm.js and other compiled files
```

> **Note:** Ensure Node.js 22+ and npm are properly installed before running these commands.

### Running the Server

**Standard MCP Server (stdio transport):**

```bash
# Option 1: Using .env file (recommended)
cp .env.example .env
# Edit .env with your actual API key
npm start

# Option 2: Using Node's built-in env file support
node --env-file=.env dist/map-server.esm.js

# Option 3: Using environment variable directly
MAGICLANE_API_KEY=your_api_key npm start
```

**HTTP Server (for web and custom clients):**

```bash
# Development mode (with auto-reload)
npm run dev:http

# Production mode (after build)
npm run start:http
```

For complete HTTP server documentation including endpoints, JSON-RPC examples, and client integration, see the **[HTTP Server Setup Guide](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/http-server-setup.md)**.

### Configuration

Configure your MCP client to connect to the Magic Lane server. Follow the detailed setup guide for your specific AI client:

- **[Claude Desktop Setup Guide](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/claude-desktop-setup.md)** - Complete configuration instructions for Claude Desktop
- **[Cursor AI Setup Guide](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/cursor-setup.md)** - Step-by-step setup for Cursor IDE
- **[VS Code Setup Guide](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/vscode-setup.md)** - Integration guide for Visual Studio Code with GitHub Copilot

Each guide includes:

- Client-specific configuration file locations
- Multiple installation options (local build, NPM, Docker)
- Platform-specific instructions (Windows, macOS, Linux)

### Docker

Build and run the server using Docker:

```bash
# Build the Docker image
docker build -t magiclane-mcp-server .

# Run the container (pass API key via environment variable)
docker run --rm -e MAGICLANE_API_KEY=your_api_key magiclane-mcp-server

# Or use an env file
docker run --rm --env-file .env magiclane-mcp-server
```

**Environment Variables:**

| Variable            | Required | Description                                |
| ------------------- | -------- | ------------------------------------------ |
| `MAGICLANE_API_KEY` | Yes      | Your Magic Lane API key for authentication |

The container runs with `--enable-source-maps` for better stack traces in production.

---

## Available Tools

The **Magic Lane MCP Server** provides several integrated geospatial tools that enable AI systems to search, plan, analyze, and visualize routes and locations.

## 1. Location Search

The **Location Search Tool** uses the [Magic Lane Search REST API](https://developer.magiclane.com/docs/cloud-rest-api/guides/locations-search/search-api) to find:

- Coordinates, addresses, or administrative areas.
- Points of Interest (POIs) around a reference location (restaurants, gas stations, pharmacies, etc.).

#### Input Parameters

|        Parameter        |  Type   |   Default   | Description                                                                                                                                                                                                  |
| :---------------------: | :-----: | :---------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
|         `text`          | string  |      -      | Free-text query (e.g., city, address, or landmark)                                                                                                                                                           |
|    `poi_categories`     |  array  |    `[]`     | List of POI categories to filter results. Valid categories include `gas_stations`, `food&drink`, `medical_services`, `shopping`, `education`, `public_transport`, `sightseeing`, `entertainment`, and others |
|        `target`         |  array  | `addresses` | Defines the result categories to return ( `addresses`, `POIs`, or `both`).                                                                                                                                   |
|  `reference_location`   | string  |      -      | Coordinates or region used as search anchor                                                                                                                                                                  |
|       `language`        | string  |   `"en"`    | Response language (ISO 3166 code)                                                                                                                                                                            |
|      `max_results`      | number  |     `5`     | Maximum number of results                                                                                                                                                                                    |
| `estimate_house_number` | boolean |   `true`    | Interpolates missing house numbers                                                                                                                                                                           |

#### Example Prompts

- **Urban Exploration & Tourism**
  - "Search for authentic Italian restaurants in downtown Chicago within walking distance of Millennium Park."
  - "Where are the ATMs near Brandenburg Gate, Berlin?"

- **Business & Logistics**
  - "Locate the closest 'DHL Service Point' near Berlin Central Station."
  - "Find all Starbucks locations within 1km of our office at 1 Market Street, San Francisco."
  - "Where are the parking garages near Amsterdam Central Station?"

- **Real Estate & Property**
  - "Show all elementary schools near 456 Maple Avenue, Portland, Oregon with their exact distances from the property."
  - "Locate pharmacies, grocery stores, and public transport stops near the property at Baker Street 221B, London."

## 2. Routing Planner

The **Routing Planner Tool** generates optimized routes between multiple points using the [Magic Lane Routing REST API](https://developer.magiclane.com/docs/cloud-rest-api/guides/routing-navigation/routing-api) and the [Magic Lane Fleet Management Rest API](https://developer.magiclane.com/docs/cloud-rest-api/guides/fleet-management/introduction). This tool supports the following capabilities:

- Point-to-point and multi-stop routing (A -> B -> C).
- Inclusion of POIs (e.g., gas stations, restaurants).
- Advanced VRP optimization for multi-delivery routes.
- Traffic, restriction, and terrain considerations.
- Multilingual route instructions.

#### Input Parameters

|        Parameter         |  Type   |    Default     | Description                                                                                                                        |
| :----------------------: | :-----: | :------------: | ---------------------------------------------------------------------------------------------------------------------------------- |
|     `transport_mode`     | string  |    `"car"`     | Transport type (`car`, `lorry`, `truck`, `pedestrian`, `bike`, `public transport`)                                                 |
|      `routing_type`      | string  |  `"fastest"`   | Optimization type (`fastest`, `shortest`, `eco`, `scenic`)                                                                         |
|         `origin`         | string  |       -        | Start location (name or coordinates)                                                                                               |
|      `destination`       | string  |       -        | End location (name or coordinates)                                                                                                 |
|         `avoid`          |  array  |      `[]`      | Elements to avoid (`highway`, `toll`, `ferry`, `unpaved`, `turnaround`, `traffic`, `roadblocks`)                                   |
|        `details`         | string  |    `"full"`    | Response detail level (`full`, `path`, `timedistance`)                                                                             |
|    `number_of_routes`    | number  |      `1`       | Number of routes (1-3 car/bike; <= 11 public transport)                                                                            |
|     `fitness_factor`     | number  |     `0.5`      | Bike / pedestrian terrain preference (0-1)                                                                                         |
|    `emergency_status`    | boolean |    `false`     | Enable emergency vehicle mode                                                                                                      |
|        `language`        | string  |     `"en"`     | Output language                                                                                                                    |
| `intermediate_waypoints` |  array  |      `[]`      | List of stops between start and end. Order determines route generation. Each waypoint defines specific preferences and constraints |
|        `geometry`        | string  | `"lineString"` | Route geometry type                                                                                                                |

#### Intermediate Waypoint Structure

|       Parameter       |  Type  |        Default         | Description                                                                                                                                                      |
| :-------------------: | :----: | :--------------------: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|      `location`       | string |           -            | Location or address of the stop; can also specify a POI category                                                                                                 |
| `location_preference` | string | `"close to departure"` | Preferred placement of this stop along the route. Options: `close to destination`, `close to departure`, `midpoint of the route`, `static location`, `no matter` |
|  `maximum_deviation`  | number |         `500`          | Maximum allowed deviation (in meters)                                                                                                                            |

#### Example Prompts

- **International Travel & Tourism**
  - "Generate a scenic bike route from Vienna to Bratislava, avoiding highways."
  - "Plan a road trip from Munich to Venice with stops at Innsbruck and Bolzano, optimized for scenic views."

- **Public Transit & Commuting**
  - "Find a public transport route from London to Oxford with minimal transfers."
  - "What's the quickest way to get from JFK Airport to Manhattan using public transport?"

- **Multi-Stop Sightseeing & Events**
  - "Create a walking tour from the Colosseum to the Trevi Fountain, stopping at the Pantheon and a gelato shop."
  - "I'm at the Eiffel Tower and need to visit Notre-Dame, Louvre Museum, and return to my hotel near Gare du Nord. Plan the best route by car."

- **Emergency & Priority Routing**
  - "Find the fastest route from St. John Ambulance Station, Westminster to General Hospital, avoiding traffic and roadblocks."
  - "Calculate the quickest route for emergency services from Fire Station 23 to the reported incident at Pike Place Market."

## 3. Isochrone Calculator

The **Isochrone Calculator Tool** provides spatial analysis to determine all areas reachable from a reference point within specific travel time or distance constraints using the using the [Magic Lane Isochrones REST API](https://developer.magiclane.com/docs/cloud-rest-api/guides/routing-navigation/isochrones-api). This enables AI systems to analyze accessibility zones, service coverage areas, and reachability studies.

**Key Features:**

- Calculate reachability polygons based on time or distance constraints
- Support for multiple transport modes (walking, cycling, driving, public transport)
- Optional visual rendering of isochrone polygons as map images
- Departure location resolution through coordinates or geocoding
- Multi-range analysis for complex accessibility studies

#### Input Parameters

|    Parameter     |  Type  |   Default   | Description                                                                                      |
| :--------------: | :----: | :---------: | ------------------------------------------------------------------------------------------------ |
| `transport_mode` | string |   `"car"`   | Transport mode (`car`, `bike`, `pedestrian`)                                                     |
|  `routing_type`  | string | `"fastest"` | Routing type (`fastest`, `shortest`, `eco`, `scenic`)                                            |
|   `departure`    | string |      -      | Starting point location (name or coordinates)                                                    |
|     `ranges`     | array  |      -      | Range list (meters if routing type is `shortest`, seconds if routing type is `fastest`)          |
|     `avoid`      | array  |    `[]`     | Elements to avoid (`highway`, `toll`, `ferry`, `unpaved`, `turnaround`, `traffic`, `roadblocks`) |
| `fitness_factor` | number |    `0.5`    | Fitness factor for bike/pedestrian routing. Value within range [0, 1]                            |
|    `language`    | string |   `"en"`    | Result language (ISO 3166-1_3 or ISO 3166-1_2)                                                   |

#### Example Prompts

- "Where can I cycle to in 45 minutes from Amsterdam Central Station?"
- "Display all areas within a 10-minute walk from Atlantic Avenue-Barclays Center Station in Brooklyn."
- "Display the 1-hour driving catchment area from the proposed warehouse location in Frankfurt."

## 4. Renderer

The **Renderer Tool** generates visual map images of calculated routes using the Magic Lane rendering service. This tool provides immediate geographical context by creating images that display the route path overlaid on a map.

#### Key Features:

- Visual route/isochrone representation as PNG (default, supports transparency), JPEG, or WebP (modern, efficient)
- Automatic viewport calculation for optimal map framing
- Support for all transport modes and route types
- Embedded in MCP client as base64-encoded images

#### Input Parameters

Uses the same parameters as the **Route Planner** and **Isochrone Calculator** tools.

#### Example Prompts

- **Route representation**
  - I'm at 10 Downing Street, London - please show a driving route to St Paul's Cathedral.

![Route representation Overview](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/images/route.png?raw=true)

- **Isochrone representation**
  - Please display a map of Paris with a 15-minute walking isochrone.

![Isochrone representation Overview](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/images/isochrone.png?raw=true)

---

## Troubleshooting

### Common Issues

#### Server Won't Start

```bash
# Check if Node.js version is 22+
node --version

# Verify API key is set
echo $MAGICLANE_API_KEY

# Check for build errors
npm run build
```

#### API Key Issues

- Ensure your API key is valid and active in the [Magic Lane Dashboard](https://developer.magiclane.com/api/dashboard)
- Verify the environment variable is correctly set: `MAGICLANE_API_KEY=your_key`
- Check for extra spaces or quotes in the API key

#### Connection Problems

- Verify your MCP client configuration matches the server path
- Ensure the server is running before connecting the client
- Check firewall settings if using remote connections

#### Rate Limiting

- Magic Lane API has rate limits; check your dashboard for current usage
- Implement request caching for frequently accessed routes
- Consider upgrading your API plan if limits are exceeded

### Common Error Messages

- **Unauthorized access (401)**: Invalid API key. Check your configuration.
- **No results found (404)**: The location could not be found. Try a different query.
- **Too many requests (429)**: Rate limit exceeded. Check your usage dashboard.
- **Bad request (400)**: Invalid parameters. Check your input format.

## Data Usage & Privacy

Magic Lane is committed to protecting your privacy and handling your data responsibly.

### Privacy Principles

- **No Request Logging**: Magic Lane does not store or log the content of your routing requests, location queries, or search parameters
- **Transient Processing**: All requests are processed in real-time and immediately discarded after response delivery
- **No User Profiling**: We do not build user profiles, track usage patterns, or correlate requests across sessions
- **API Key Authentication**: Your API key is used solely for authentication and rate limiting purposes

### Data Transmission

- All API communications are encrypted using industry-standard TLS/SSL protocols
- Route calculations and location searches are processed server-side without persistent storage
- Map rendering is performed dynamically and images are not retained after transmission

### Third-Party Data

- Magic Lane uses OpenStreetMap data and other publicly available geographic datasets
- No personal or proprietary location data is shared with third parties
- Traffic and routing data is aggregated and anonymized at the source

For detailed information, review our [Terms of Service](https://www.magiclane.com/web/terms-and-conditions). and [Privacy Policy](https://www.magiclane.com/web/terms-and-conditions#privacy).

---

### Getting Help

- **Documentation**: [developer.magiclane.com/docs](https://developer.magiclane.com/docs)
- **API Dashboard**: [developer.magiclane.com/api/dashboard](https://developer.magiclane.com/api/dashboard)
- **Support**: Contact support through the developer portal
