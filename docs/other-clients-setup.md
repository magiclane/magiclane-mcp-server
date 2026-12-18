# Other Clients Setup Guide

The Magic Lane MCP Server works with any client that speaks the Model Context Protocol. This guide has the entry for Claude Code and what every other client needs. Claude Desktop, Grok Build (formerly Cursor), VS Code and Antigravity have guides of their own:

- [Claude Desktop Setup Guide](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/claude-desktop-setup.md)
- [Grok Build Setup Guide](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/grok-build-setup.md)
- [VS Code Setup Guide](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/vscode-setup.md)
- [Antigravity Setup Guide](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/antigravity-setup.md)

## Prerequisites

- Node.js 22.12+ (`node --version`)
- A Magic Lane API key from the [developer portal](https://developer.magiclane.com/api/dashboard)

## What every client needs

A client connects in one of two ways.

**It starts the server itself (stdio).** This is the local server. The client needs three things:

| Setting     | Value                                                         |
| ----------- | ------------------------------------------------------------- |
| Command     | `npx`                                                         |
| Arguments   | `-y`, `-p`, `@magiclane/mcp-server`, `magiclane-mcp`          |
| Environment | `MAGICLANE_API_KEY`, and any of the optional variables below. |

From a clone of this repository (`npm install`, then `npm run build`), the command is `node` and the one argument is the absolute path to `dist/map-server.esm.js`.

Most clients take this as JSON:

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

The name of the list differs between clients (`mcpServers`, `servers`), as can the name of the address of an HTTP server (`url`, `serverUrl`), and so does the place of the file: see your client's documentation.

**It connects to a running server (Streamable HTTP).** For a client that cannot start a process, or a server shared by several clients. Start the HTTP server yourself (see the [HTTP Server Setup Guide](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/http-server-setup.md)) and give the client:

| Setting | Value                                                                |
| ------- | -------------------------------------------------------------------- |
| Address | `http://127.0.0.1:3000/mcp`, or your server's `https://` address     |
| Header  | `magiclane-api-key: <API key>`, or `Authorization: Bearer <API key>` |
| Key     | The `MAGICLANE_API_KEY` the server was started with                  |

The server does not use OAuth: a client that can only sign in that way, and cannot send a header, cannot connect to it directly. Over HTTP the server never saves standalone map copies.

## Environment variables

For a server the client starts, every setting goes in the entry's environment. For the HTTP server they are set where the server is started; its own settings (port, allowed origins, rate limit) are in the HTTP guide.

| Variable                   | Required | Default | Purpose                                                                                              |
| -------------------------- | -------- | ------- | ---------------------------------------------------------------------------------------------------- |
| `MAGICLANE_API_KEY`        | yes      | -       | Your Magic Lane API key, from the [developer portal](https://developer.magiclane.com/api/dashboard). |
| `HTTP_TIMEOUT_SECONDS`     | no       | `30`    | Timeout for one request to the Magic Lane API, in seconds.                                           |
| `VERBOSE`                  | no       | `false` | `true` prints info and debug logs to stderr. Errors are always logged.                               |
| `MAGICLANE_MAP_EXPORT`     | no       | `true`  | `false` stops the server from saving a standalone HTML copy of every interactive map.                |
| `MAGICLANE_MAP_EXPORT_DIR` | no       | -       | Folder for those copies. Unset: a private `magiclane-maps` folder in your temp or cache folder.      |

The server also reads a `.env` file in the folder it is started in; a value from the client's entry wins over it.

## Claude Code

Claude Code reads the servers of a project from `.mcp.json` in the project's folder. A value written as `${NAME}` is taken from the environment Claude Code was started in, so the key is not written into the file:

```json
{
  "mcpServers": {
    "magiclane": {
      "command": "npx",
      "args": ["-y", "-p", "@magiclane/mcp-server", "magiclane-mcp"],
      "env": {
        "MAGICLANE_API_KEY": "${MAGICLANE_API_KEY}"
      }
    }
  }
}
```

Set `MAGICLANE_API_KEY` in your shell before starting `claude`. Claude Code asks once whether to use the servers of a project's `.mcp.json`. In a session, `/mcp` lists the servers and their tools.

To have the server in every project instead, add it to your user configuration with `claude mcp add-json --scope user magiclane '<the entry>'`, where the entry is the object under `"magiclane"` above. Do not pass the key itself on that command line (as `--env MAGICLANE_API_KEY=...`): other users of the computer can read the arguments of a running command, and the shell keeps them in its history. Keep the `${MAGICLANE_API_KEY}` form.

For the HTTP server, the entry has the address and the header:

```json
{
  "mcpServers": {
    "magiclane": {
      "type": "http",
      "url": "http://127.0.0.1:3000/mcp",
      "headers": {
        "magiclane-api-key": "${MAGICLANE_API_KEY}"
      }
    }
  }
}
```

Never write a key itself into a `.mcp.json` that is committed.

## Checking the connection

Ask the agent "Find the Eiffel Tower" or "What is the weather in Brașov right now?". A client lists ten tools: `location_search`, `route_planner`, `round_trip`, `isochrone`, `distance_matrix`, `reverse_geocode`, `geofence_manager`, `weather`, `static_map_render` and `interactive_map`.

The interactive map is shown inline by clients that support MCP Apps. In a client that does not, the result names a standalone HTML copy of the map that the server saved; open that file in a browser. The inline map, every downloaded map and every saved copy contain your API key (the map loads its tiles with it), so share those files only with people who may use the key. See [Standalone Copies and the API Key](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/README.md#standalone-copies-and-the-api-key).

When the key is missing or expired, the server stops at start-up and says so in the client's MCP log; the HTTP server does the same. The errors the tools answer with are explained in the [README](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/README.md#troubleshooting).
