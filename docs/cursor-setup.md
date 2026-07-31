# Cursor AI Setup Guide

This guide will walk you through configuring the Magic Lane MCP Server with Cursor AI for seamless geospatial intelligence integration in your IDE.

## Prerequisites

Before starting, ensure you have:

- [Cursor AI](https://cursor.sh) installed (version 0.43 or later with MCP support)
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

The build process will create `dist/map-server.esm.js` which you'll reference in the Cursor configuration.

### Option B: Using Docker

Alternatively, you can build using Docker:

```bash
# Build Docker image
docker build -t magiclane-mcp-server .
```

When using Docker, you'll need to use the Docker configuration option (Option C) shown below instead of the direct node command.

## Configuration Steps

### 1. Access Cursor MCP Settings

Cursor AI integrates MCP servers through its settings interface. To configure:

1. **Open Cursor Settings**:
   - Press `Ctrl+Shift+J` (Windows/Linux) or `Cmd+Shift+J` (macOS)
   - Or click on the gear icon in the top-right corner and select "Cursor Settings"

2. **Navigate to MCP Configuration**:
   - In the settings panel, look for "Tools & MCP" or "Model Context Protocol" section
   - Alternatively, search for "MCP" in the settings search bar

3. **Edit MCP Configuration**:
   - Click "New MCP Server" / "Add Custom MCP" or similar button to open the configuration file
   - This will open `.cursor/mcp.json` in your workspace or global settings directory

### 2. Configure MCP Server

Create or edit your MCP configuration file (`.cursor/mcp.json` in your workspace or the global location) and add the Magic Lane MCP Server configuration:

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
   - On Windows, use double backslashes (`\\`) or forward slashes (`/`) in paths
   - On macOS/Linux, use standard forward slashes (`/`)
3. **Save File**: Save the configuration file
4. **Reload Cursor**: Reload the Cursor window or restart the application
   - Press `Ctrl+Shift+P` (Windows/Linux) or `Cmd+Shift+P` (macOS)
   - Type "Reload Window" and press Enter

### 4. Test Integration

Once Cursor reloads, test the integration:

1. **Navigate to MCP Configuration**: Access Settings -> "Tools & MCP" or "Model Context Protocol" section

![MagicLane tools in tools menu](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/images/cursor-tools.png?raw=true)

2. **Open Cursor Composer/Chat**: Press `Ctrl+L` or `Cmd+L` to open the AI chat panel
3. **Check MCP Status**: Look for an MCP indicator or status icon in the chat interface
4. **Test a query**: Try asking about routing or location searches:
   ```
   Plan a route from San Francisco to Los Angeles
   ```
5. **Verify tool usage**: Cursor should invoke Magic Lane tools automatically when relevant
