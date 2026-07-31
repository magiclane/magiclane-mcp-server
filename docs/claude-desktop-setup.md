# Claude Desktop Setup Guide

This guide will guide you through configuring the Magic Lane MCP Server with Claude Desktop for seamless geospatial intelligence integration.

![Magic Lane MCP Server Demo via Claude Desktop app](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/examples/claude-demo.gif?raw=true)

## Prerequisites

Before starting, ensure you have:

- [Claude Desktop](https://claude.ai/download) installed
- Magic Lane MCP Server built locally or access to npm package
- Valid Magic Lane API key from [developer.magiclane.com](https://developer.magiclane.com/api/dashboard)

## Building MCP Server Locally

### Option A: Using Node.js

From the repository root, build the MCP server:

```bash
# Build the MCP server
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
      "args": ["/absolute/path/to/magiclane-mcp/dist/map-server.esm.js"],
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
      "args": ["run", "--rm", "-i", "-e", "MAGICLANE_API_KEY=your_api_key", "magiclane-mcp-server:latest"]
    }
  }
}
```

### 3. Verify Configuration

1. **Replace API Key**: Update `your_api_key` with your actual Magic Lane API key
2. **Update Path**: For Option A, use the full absolute path to your built `map-server.esm.js` file
3. **Save File**: Save the configuration file
4. **Restart Claude Desktop**: Close and reopen Claude Desktop application

### 4. Test Integration

Once Claude Desktop restarts, test the integration:

1. **Open a new conversation** in Claude Desktop
2. **Click the "Search and tools" button** (if available in your version)
3. **Verify MagicLaneServer** appears in the available tools list

![Magic Lane tools in tools menu](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/images/claude-tools.png?raw=true)

## Expected Behavior

When properly configured, you should see:

- **Tool availability**: Claude will have access to Magic Lane geospatial tools
- **Location searches**: Accurate location and POI discovery
- **Route planning**: Optimized routing with multiple transport modes
- **Round-trip routes**: Circular routes that start and end at the same location
- **Isochrone analysis**: Reachability maps showing areas accessible within specified time or distance ranges
- **Reverse geocoding**: Conversion of coordinates to detailed address information
- **Map visualization**: Generate an interactive html box or PNG/JPEG/WebP images of routes, isochrones and static maps
- **Error handling**: Meaningful error messages with HTTP status codes if API issues occur
