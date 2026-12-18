# Claude Desktop Setup Guide

This guide walks you through configuring the Magic Lane MCP Server with Claude Desktop for seamless geospatial intelligence integration.

![Magic Lane MCP Server Demo via Claude Desktop app](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/examples/claude-demo.gif?raw=true)

## Prerequisites

Before starting, ensure you have:

- [Claude Desktop](https://claude.ai/download) installed
- Node.js 22.12+ (not needed for the Docker option)
- Magic Lane MCP Server built locally, or access to the npm package
- Valid Magic Lane API key from [developer.magiclane.com](https://developer.magiclane.com/api/dashboard)

## Building MCP Server Locally

### Option A: Using Node.js

From the repository root, build the MCP server:

```bash
# Install the dependencies and build the MCP server
npm install
npm run build

# Note your absolute path to node, you will need it for MCP config
# For Mac/Linux
which node

# For Windows
where node
```

The build process will create `dist/map-server.esm.js` which you'll reference in the Claude Desktop configuration.

### Option B: Using Docker

Alternatively, you can build using Docker:

```bash
# Build Docker image
docker build -t magiclane-mcp-server .
```

When using Docker, you'll need to use the Docker configuration option (Option C) shown below instead of the direct node command.

## Configuration Steps

### 1. Locate Claude Desktop Configuration

Find your Claude Desktop configuration file:

**Windows:**

```
%APPDATA%\Claude\claude_desktop_config.json
```

**macOS:**

```
~/Library/Application Support/Claude/claude_desktop_config.json
```

**Linux:**

```
~/.config/Claude/claude_desktop_config.json
```

#### Alternative: Configure via Claude Desktop Settings UI

Instead of manually editing the configuration file, you can use Claude Desktop's built-in settings interface:

1. **Open Claude Desktop settings**: Click the settings/gear icon in Claude Desktop
2. **Navigate to Developer section**: Look for "Local MCP servers" in the settings menu
3. **Click "Edit Config"**: This will open the Claude Desktop configuration file in your default editor

![Local MCP Servers in Claude Desktop App](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/images/claude-setup.png?raw=true)

### 2. Configure MCP Server

Open the configuration file and add the Magic Lane MCP Server configuration:

#### Option A: Local Build (Recommended for Development)

```json
{
  "mcpServers": {
    "MagicLaneServer": {
      "command": "node",
      "args": ["/absolute/path/to/magiclane-mcp-server/dist/map-server.esm.js"],
      "env": {
        "MAGICLANE_API_KEY": "your_api_key"
      }
    }
  }
}
```

#### Option B: NPM Package (No Local Build Required)

```json
{
  "mcpServers": {
    "MagicLaneServer": {
      "command": "npx",
      "args": ["-y", "-p", "@magiclane/mcp-server", "magiclane-mcp"],
      "env": {
        "MAGICLANE_API_KEY": "your_api_key"
      }
    }
  }
}
```

#### Option C: Docker Container

```json
{
  "mcpServers": {
    "MagicLaneServer": {
      "command": "docker",
      "args": ["run", "--rm", "-i", "-e", "MAGICLANE_API_KEY", "magiclane-mcp-server:latest"],
      "env": {
        "MAGICLANE_API_KEY": "your_api_key"
      }
    }
  }
}
```

`-e MAGICLANE_API_KEY` passes the variable from `env` into the container, so the key is not part of the command line.

#### Optional settings

Further variables can be added to `env` (with Docker, also as `"-e", "NAME"` in `args`):

| Variable                   | Default | Purpose                                                                                         |
| -------------------------- | ------- | ----------------------------------------------------------------------------------------------- |
| `HTTP_TIMEOUT_SECONDS`     | `30`    | Timeout for one request to the Magic Lane API, in seconds.                                      |
| `VERBOSE`                  | `false` | `true` prints info and debug logs to the server's log. Errors are always logged.                |
| `MAGICLANE_MAP_EXPORT`     | `true`  | `false` stops the server from saving a standalone HTML copy of every interactive map.           |
| `MAGICLANE_MAP_EXPORT_DIR` | -       | Folder for those copies. Unset: a private `magiclane-maps` folder in your temp or cache folder. |

### 3. Verify Configuration

1. **Replace API Key**: Update `your_api_key` with your actual Magic Lane API key
2. **Update Path**: For Option A, use the full absolute path to your built `map-server.esm.js` file (on Windows with forward slashes or doubled backslashes)
3. **Save File**: Save the configuration file
4. **Restart Claude Desktop**: Quit Claude Desktop completely (also from the system tray or menu bar) and open it again

### 4. Test Integration

Once Claude Desktop restarts, test the integration:

1. **Open a new conversation** in Claude Desktop
2. **Click the "Search and tools" button** (if available in your version)
3. **Verify MagicLaneServer** appears in the available tools list

![Magic Lane tools in tools menu](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/images/claude-tools.png?raw=true)

## Expected Behavior

When properly configured, you should see:

- **Tool availability**: Claude has the ten Magic Lane tools: `location_search`, `route_planner`, `round_trip`, `isochrone`, `distance_matrix`, `reverse_geocode`, `geofence_manager`, `weather`, `static_map_render` and `interactive_map`
- **Location searches**: Accurate location and POI discovery
- **Route planning**: Optimized routing with multiple transport modes
- **Round-trip routes**: Circular routes that start and end at the same location
- **Isochrone analysis**: Reachability maps showing areas accessible within specified time, distance or battery-energy ranges
- **Distance matrix**: Road distances and travel times between every pair of up to 25 locations
- **Reverse geocoding**: Conversion of coordinates to detailed address information
- **Geofences**: Create, find, update and delete geographic boundaries, and check whether points fall inside them
- **Weather**: Current weather, hourly and daily forecasts, and the weather along a route
- **Map visualization**: An interactive map inside the conversation, or PNG/JPEG/WebP images of routes, isochrones and static maps
- **Error handling**: Meaningful error messages with HTTP status codes if API issues occur

## Notes

- The interactive map, every downloaded map and every saved copy contain your API key (the map loads its tiles with it). Share those files only with people who may use the key; see [Standalone Copies and the API Key](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/README.md#standalone-copies-and-the-api-key).
- `geofence_manager` changes data on your account. Claude Desktop asks before it runs a tool; keep that confirmation on for this tool.
- If the server does not appear, open **Settings → Developer**, select the server and read its log: a missing or expired key stops the server at start-up with a message that says so.
- Other clients: [Grok Build](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/grok-build-setup.md), [VS Code](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/vscode-setup.md), [Antigravity](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/antigravity-setup.md), [Claude Code and others](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/other-clients-setup.md).
