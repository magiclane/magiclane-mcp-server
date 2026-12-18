# Antigravity Setup Guide

This guide configures the Magic Lane MCP Server with Google Antigravity (the app, the IDE and the `agy` command line tool, which took the place of Gemini CLI), so its agent can search places, plan routes, compute isochrones and distance matrices, manage geofences, get the weather and draw maps.

## Prerequisites

- [Antigravity](https://antigravity.google) installed
- Node.js 22.12+
- A Magic Lane API key from the [developer portal](https://developer.magiclane.com/api/dashboard)

## Configuration

Antigravity reads MCP servers from `mcp_config.json`: `~/.gemini/config/mcp_config.json` for every workspace, and `.agents/mcp_config.json` in a workspace's folder. To open the file Antigravity uses:

- **Antigravity IDE**: click **…** at the top of the agent side panel, then **MCP Servers → Manage MCP Servers → View raw config**.
- **Antigravity app**: click **Customizations** in the sidebar, then **Installed**; in the header of the **MCP Servers** section, **Copy Config File Path** gives the file's place.
- **Command line tool**: edit the file itself; `/mcp` in a session shows the servers and reloads them.

Choose one of the options below and save the file. If the server does not show up, restart it (**More actions → Restart** next to the server in the app, a reload under `/mcp` in the command line tool) or restart Antigravity.

Antigravity's documentation names no way to take a value from your environment in this file, so the key is written in it. Keep the entry in the file of your home folder, and never write a key into a `.agents/mcp_config.json` that is committed.

### Option A: npm package

```json
{
  "mcpServers": {
    "magiclane": {
      "command": "npx",
      "args": ["-y", "-p", "@magiclane/mcp-server", "magiclane-mcp"],
      "env": {
        "MAGICLANE_API_KEY": "your_api_key"
      }
    }
  }
}
```

### Option B: local build

Run `npm install` and `npm run build` in a clone of this repository, then point Antigravity at the built file:

```json
{
  "mcpServers": {
    "magiclane": {
      "command": "node",
      "args": ["/absolute/path/to/magiclane-mcp-server/dist/map-server.esm.js"],
      "env": {
        "MAGICLANE_API_KEY": "your_api_key"
      }
    }
  }
}
```

On Windows write the path with forward slashes or doubled backslashes (`C:/mcp/magiclane-mcp-server/dist/map-server.esm.js`).

### Option C: Docker

Build the image once with `docker build -t magiclane-mcp-server .`. Each `-e NAME` passes the variable of that name from `env` into the container:

```json
{
  "mcpServers": {
    "magiclane": {
      "command": "docker",
      "args": ["run", "-i", "--rm", "-e", "MAGICLANE_API_KEY", "magiclane-mcp-server"],
      "env": {
        "MAGICLANE_API_KEY": "your_api_key"
      }
    }
  }
}
```

In a container the standalone map copies are written inside the container and are gone when it is removed: set `MAGICLANE_MAP_EXPORT` to `false`, or mount a folder and name it in `MAGICLANE_MAP_EXPORT_DIR`.

### Option D: HTTP server

Start the HTTP server yourself (see the [HTTP Server Setup Guide](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/http-server-setup.md)) and give Antigravity its address and the key the server was started with. Antigravity names the address `serverUrl`:

```json
{
  "mcpServers": {
    "magiclane": {
      "serverUrl": "http://127.0.0.1:3000/mcp",
      "headers": {
        "magiclane-api-key": "your_api_key"
      }
    }
  }
}
```

Use an `https://` address for a server on another machine: the key travels in this header on every request. The HTTP server never saves map copies.

### Environment variables

With options A, B and C, every setting goes in `env` (for Docker, also as an `-e NAME` in `args`). With option D they are set where the HTTP server is started.

| Variable                   | Required | Default | Purpose                                                                                              |
| -------------------------- | -------- | ------- | ---------------------------------------------------------------------------------------------------- |
| `MAGICLANE_API_KEY`        | yes      | -       | Your Magic Lane API key, from the [developer portal](https://developer.magiclane.com/api/dashboard). |
| `HTTP_TIMEOUT_SECONDS`     | no       | `30`    | Timeout for one request to the Magic Lane API, in seconds.                                           |
| `VERBOSE`                  | no       | `false` | `true` prints info and debug logs to stderr. Errors are always logged.                               |
| `MAGICLANE_MAP_EXPORT`     | no       | `true`  | `false` stops the server from saving a standalone HTML copy of every interactive map.                |
| `MAGICLANE_MAP_EXPORT_DIR` | no       | -       | Folder for those copies. Unset: a private `magiclane-maps` folder in your temp or cache folder.      |

The server also reads a `.env` file in the folder it is started in; a value in `env` wins over it.

## Using the tools

Once the server is on, the agent picks up its ten tools: `location_search`, `route_planner`, `round_trip`, `isochrone`, `distance_matrix`, `reverse_geocode`, `geofence_manager`, `weather`, `static_map_render` and `interactive_map`. Antigravity asks for your approval before it runs a tool of a server, unless you allowed that tool in its permissions. Typical prompts:

- "Find pharmacies near Piața Sfatului in Brașov."
- "Plan a car route from Brașov to Sibiu with a stop at a gas station, and show two alternatives without the stop."
- "Show on an interactive map everywhere I can reach by bike in 20 minutes from Amsterdam Central Station."
- "Give me the driving times between Brussels, Antwerp and Ghent as a table."
- "What will the weather be in Vienna over the next 3 days?"
- "Create a 500 m circular geofence around 4.3517, 50.8503 named Depot Brussels."

The interactive map is shown inline by clients that support MCP Apps. In a client that does not, the result names a standalone HTML copy of the map that the server saved; open that file in a browser. The inline map, every downloaded map and every saved copy contain your API key (the map loads its tiles with it), so share those files only with people who may use the key. See [Standalone Copies and the API Key](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/README.md#standalone-copies-and-the-api-key).

`geofence_manager` changes data on your account (it creates, updates and deletes geofences); do not allow it without approval.

## Troubleshooting

- **The server does not show up** - check the file Antigravity uses (see [Configuration](#configuration)), then restart the server or Antigravity; the server's log (in the command line tool, under `/mcp`) carries its own message.
- **The HTTP server is not reached** - the address goes in `serverUrl`, and Antigravity connects over Streamable HTTP only; it does not read `httpUrl`.
- **The server stops at start-up** - `MAGICLANE_API_KEY is required` means the key did not reach the server (with Docker, the variable must also be named as `"-e", "MAGICLANE_API_KEY"` in `args`); a message about an expired key means it has to be renewed in the [developer portal](https://developer.magiclane.com/api/dashboard).
- **401 answers from the tools** - the key is wrong or no longer active; check it in the developer portal.
- **`npx` cannot be found, or an old Node.js is used** - the server needs Node.js 22.12 or later; give the absolute path of `npx` (or `node`) as the `command` when the client does not see your shell's `PATH`.
- **The map is not displayed** - the client does not show MCP Apps; use the saved copy the result names, or the **Download as HTML** button where the map is shown.
- **429 answers** - the Magic Lane API rate limit of your plan was reached; the server retries a few times before it reports the error.
- Set `VERBOSE` to `true` in `env` to see a line for every tool call in the server's log.

More errors are explained in the [README](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/README.md#troubleshooting).
