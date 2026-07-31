# VS Code Setup

This guide explains how to configure VS Code for use with the Magic Lane MCP Server.

## Requirements

- VS Code installed and configured
- Magic Lane MCP Server built locally
- Valid Magic Lane API key from [developer.magiclane.com](https://developer.magiclane.com/api/dashboard)
- Node.js 22+ installed on your system

```bash
# from repository root:
# using node
npm install
npm run build

# note your absolute path to node, you will need it for MCP config
# Mac/Linux
which node
# Example output: /usr/local/bin/node

# Windows
where node
# Example output: C:\Program Files\nodejs\node.exe

# or alternatively, using docker
docker build -t magiclane-mcp-server .
```

## Development Environment

The project includes pre-configured VS Code settings for an optimal development experience.

### Included Configurations

When you open the project in VS Code, you'll have access to:

- **`.vscode/launch.json`** - Debug configurations for running and testing
- **`.vscode/tasks.json`** - Build, test, and development tasks

### Launch Configurations

Access via the **Run and Debug** panel (`Ctrl+Shift+D` / `Cmd+Shift+D`) or press `F5`:

| Configuration                          | Description                                  |
| -------------------------------------- | -------------------------------------------- |
| **MagicLane: Start Dev Server**        | Run with tsx for fast development            |
| **MagicLane: Start Production Server** | Build and run compiled dist with source maps |
| **MagicLane: Run Tests**               | Execute Vitest test suite                    |
| **MagicLane: Run Tests (Watch)**       | Vitest in watch mode for TDD                 |
| **MagicLane: Debug Current Test File** | Run Vitest on the currently open test file   |

### Available Tasks

Access via **Terminal > Run Task** or the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`) and click on **`Tasks: Run Task`**.

Use `Ctrl+Shift+B` / `Cmd+Shift+B` to run the default build task directly.

**Build Tasks:**

| Task                               | Description                              |
| ---------------------------------- | ---------------------------------------- |
| MagicLane: Start Dev Server        | `npm run dev` - Development (default)    |
| MagicLane: Start Watch Server      | `npm run watch` - Auto-reload on changes |
| MagicLane: Build                   | Compile TypeScript to dist/              |
| MagicLane: Type Check              | Validate types without building          |
| MagicLane: Clean                   | Remove dist directory                    |
| MagicLane: Start Production Server | Build then run compiled server           |

**Test Tasks:**

| Task                            | Description                            |
| ------------------------------- | -------------------------------------- |
| MagicLane: Run Tests            | Execute test suite (default test task) |
| MagicLane: Run Tests (Watch)    | Tests with auto-reload                 |
| MagicLane: Run Tests (Coverage) | Tests with coverage report             |
| MagicLane: Lint                 | Run ESLint                             |
| MagicLane: Lint Fix             | Auto-fix ESLint issues                 |
| MagicLane: Lint Report File     | Generate JSON lint report              |
| MagicLane: Spellcheck           | Check spelling in .md and .ts files    |

**Other Tasks:**

| Task                            | Description               |
| ------------------------------- | ------------------------- |
| MagicLane: Format               | Run Prettier on all files |
| MagicLane: Format Check         | Check code formatting     |
| MagicLane: Install Dependencies | Run npm install           |

### Environment Variables

All launch configurations automatically load environment variables from `.env` file. Copy the example file and add your API key:

```bash
cp .env.example .env
# Edit .env with your actual API key
```

## MCP Client Setup

Configure VS Code to use Magic Lane MCP Server as an AI tool provider.

### Find your VS Code MCP configuration file:

**Method 1: Locate the mcp.json file** using the paths above:

**Windows:**

```
%APPDATA%\Code\User\mcp.json
```

**macOS:**

```
~/Library/Application Support/Code/User/mcp.json
```

**Linux:**

```
~/.config/Code/User/mcp.json
```

**Method 2: Via Command Palette**

1. **Open Command Palette**: Press `Ctrl+Shift+P` (Windows/Linux) or `Cmd+Shift+P` (macOS)
2. **Type and select**: `Preferences: Open User Settings (JSON)`
3. **Navigate to mcp.json**: VS Code uses a dedicated `mcp.json` file for MCP server configuration

#### NPM version (Recommended for most users)

This method uses the published npm package and doesn't require local building:

```json
{
  "servers": {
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

#### Node version

This method runs the server directly using Node.js from your local build:

```json
{
  "servers": {
    "MagicLaneServer": {
      "type": "stdio",
      "command": "node",
      "args": ["--enable-source-maps", "/absolute/path/to/magiclane-mcp/dist/map-server.esm.js"],
      "env": {
        "MAGICLANE_API_KEY": "your_api_key"
      }
    }
  }
}
```

#### Docker version (For containerized environments)

This method uses Docker to run the MCP server in an isolated container:

```json
{
  "servers": {
    "MagicLaneServer": {
      "type": "stdio",
      "command": "docker",
      "args": ["run", "-i", "--rm", "-e", "MAGICLANE_API_KEY=your_api_key", "magiclane-mcp-server:latest"],
      "env": {
        "DOCKER_HOST": "unix:///var/run/docker.sock"
      }
    }
  }
}
```

**Note**: Ensure Docker is running and the image is built before using this method.

### Restart and Verify

1. **Restart VS Code** completely (close all windows and reopen)
2. **Check MCP Status**: Look for MCP server indicators in VS Code
3. **Verify in Tools Menu**: You should see "MagicLane Server" appear in the GitHub Copilot tools menu

![MagicLane Server in tools menu](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/images/vscode-tools.png?raw=true)
