# HTTP Server Setup Guide

This guide explains how to run the Magic Lane MCP Server with HTTP transport for integration with custom clients, web applications, and serverless deployments.

## Overview

The HTTP server provides a **stateless JSON-RPC 2.0 interface** using a fresh-instance-per-request architecture.

## Prerequisites

Before starting, ensure you have:

- **Node.js 22+** installed ([download here](https://nodejs.org/))
- **Magic Lane MCP Server** repository cloned locally
- **Magic Lane API key** for making requests (get one from [developer.magiclane.com](https://developer.magiclane.com/api/dashboard))

## Building MCP Server Locally

### Option A: Using Node.js (Recommended for Development)

```bash
# Install dependencies
npm install

# Build the server
npm run build

# Verify Node.js installation
node --version  # Should show v22.0.0 or higher
```

### Option B: Using Docker

```bash
docker build -t magiclane-mcp-server .
```

## Configuration

### Environment Variables

| Variable               | Default     | Description                                                               |
| ---------------------- | ----------- | ------------------------------------------------------------------------- |
| `MAGICLANE_API_KEY`    | -           | Your Magic Lane API key (required)                                        |
| `MCP_PORT`             | `3000`      | HTTP server port                                                          |
| `MCP_HOST`             | `127.0.0.1` | HTTP server bind address                                                  |
| `ALLOWED_ORIGINS`      | `*`         | Comma-separated allowed CORS origins                                      |
| `RATE_LIMIT_MAX`       | `1000`      | Max requests per rate limit window                                        |
| `RATE_LIMIT_WINDOW`    | `900000`    | Rate limit window in ms (15 min)                                          |
| `VERBOSE`              | `false`     | Set to `true` to print info/debug/warning logs. Errors are always logged. |
| `HTTP_TIMEOUT_SECONDS` | `30`        | Timeout (seconds) for outgoing Magic Lane API requests. Positive integer. |

### Setup Environment

Create or edit your `.env` file in the project root:

```bash
# Optional
MCP_PORT=3000
MCP_HOST=127.0.0.1
ALLOWED_ORIGINS=https://yourdomain.com
```

**Or set environment variables in your shell:**

```bash
# Linux/macOS
export MCP_PORT=3000
export ALLOWED_ORIGINS="https://yourdomain.com"

# Windows (PowerShell)
$env:MCP_PORT=3000

# Windows (CMD)
set MCP_PORT=3000
```

## Starting the Server

### Option A: Development Mode

```bash
npm run dev:http
```

### Option B: Production Mode

```bash
npm run build
npm run start:http
```

### Option C: Using Docker

The image's default command starts the stdio server, so override it with the HTTP entry
point and pass your API key:

```bash
docker run --rm -p 3000:3000 -e MAGICLANE_API_KEY=your_api_key \
  magiclane-mcp-server node --enable-source-maps dist/map-server-http.esm.js
```

## Endpoints

| Endpoint   | Method | Auth     | Description               |
| ---------- | ------ | -------- | ------------------------- |
| `/mcp`     | POST   | Required | MCP JSON-RPC 2.0 requests |
| `/health`  | GET    | No       | Health check              |
| `/metrics` | GET    | No       | Prometheus format metrics |

## Authentication

All `/mcp` requests require:

- `magiclane-api-key` header (or `Authorization: Bearer <key>`) carrying the key the
  server was started with — the value must match the server's `MAGICLANE_API_KEY`
  environment variable, not just be present
- `Accept: application/json, text/event-stream` header

```bash
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -H "magiclane-api-key: your_api_key" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

Get your API key from [developer.magiclane.com](https://developer.magiclane.com/api/dashboard).

## API Examples

> **Required Headers:** All `/mcp` requests must include:
>
> - `Content-Type: application/json`
> - `Accept: application/json, text/event-stream`
> - `magiclane-api-key: your_api_key`

> **Response Format:**
>
> ```
> event: message
> data: {"result":...,"jsonrpc":"2.0","id":1}
> ```

### Health Check

```bash
curl http://localhost:3000/health
```

Response:

```json
{
  "status": "healthy",
  "timestamp": "2025-01-15T10:30:45.123Z",
  "pattern": "stateless",
  "uptime": 3600.5,
  "version": "1.2.2"
}
```

### List Available Tools

```bash
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -H "magiclane-api-key: your_api_key" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/list"
  }'
```

### Location Search

```bash
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -H "magiclane-api-key: your_api_key" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "magiclane-location_search",
      "arguments": {
        "text": "Eiffel Tower",
        "target": "pois",
        "poi_categories": ["sightseeing"],
        "reference_location": {
          "location_text": "Paris, France"
        },
        "limit": 5
      }
    }
  }'
```

### Route Planning

```bash
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -H "magiclane-api-key: your_api_key" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "magiclane-route_planner",
      "arguments": {
        "origin": {
          "location": {
            "text": "Berlin Central Station",
            "target": "addresses",
            "reference_location": { "location_text": "Berlin, Germany" }
          }
        },
        "destination": {
          "location": {
            "text": "Brandenburg Gate",
            "target": "addresses",
            "reference_location": { "location_text": "Berlin, Germany" }
          }
        },
        "transport": "car"
      }
    }
  }'
```

Or using coordinates:

```bash
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -H "magiclane-api-key: your_api_key" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "magiclane-route_planner",
      "arguments": {
        "origin": {
          "coordinates": { "longitude": 13.3694, "latitude": 52.5251 }
        },
        "destination": {
          "coordinates": { "longitude": 13.3777, "latitude": 52.5163 }
        },
        "transport": "car"
      }
    }
  }'
```

### Isochrone Calculation

```bash
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -H "magiclane-api-key: your_api_key" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "magiclane-isochrone_calculator",
      "arguments": {
        "departure": {
          "location": {
            "text": "Amsterdam Central Station",
            "target": "addresses",
            "reference_location": { "location_text": "Amsterdam, Netherlands" }
          }
        },
        "ranges": [600, 1200],
        "transport": "bike"
      }
    }
  }'
```

### Round Trip Route

```bash
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -H "magiclane-api-key: your_api_key" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "magiclane-round_trip",
      "arguments": {
        "departure": {
          "location": {
            "text": "Central Park",
            "target": "pois",
            "reference_location": { "location_text": "New York, USA" },
            "poi_categories": ["geographic_area"]
          }
        },
        "range": 3600,
        "transport": "bike",
        "type": "fastest"
      }
    }
  }'
```

### Reverse Geocoding

```bash
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -H "magiclane-api-key: your_api_key" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "magiclane-reverse_geocode",
      "arguments": {
        "coordinates": {
          "longitude": -0.1276,
          "latitude": 51.5074
        },
        "locale": "en"
      }
    }
  }'
```

### Geofence Management

```bash
# Create a geofence
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -H "magiclane-api-key: your_api_key" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "magiclane-geofence_manager",
      "arguments": {
        "operation": "create",
        "parameters": {
          "geofences": [{
            "name": "Downtown Zone",
            "geojson_type": "circle",
            "geojson_area": {
              "circle": {
                "center": {
                  "coordinates": {
                    "longitude": -0.1276,
                    "latitude": 51.5074
                  }
                },
                "radius": 1000
              }
            },
            "keywords": ["city-center", "restricted"]
          }]
        }
      }
    }
  }'
```

### Static Map Rendering

```bash
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -H "magiclane-api-key: your_api_key" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "magiclane-static_map_render",
      "arguments": {
        "render_type": "routing",
        "output_format": "image/png",
        "parameters": {
          "origin": {
            "location": {
              "text": "10 Downing Street",
              "target": "addresses",
              "reference_location": { "location_text": "London, UK" }
            }
          },
          "destination": {
            "location": {
              "text": "Buckingham Palace",
              "target": "addresses",
              "reference_location": { "location_text": "London, UK" }
            }
          },
          "transport": "pedestrian"
        }
      }
    }
  }'
```

### Interactive Map

```bash
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -H "magiclane-api-key: your_api_key" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "magiclane-interactive_map",
      "arguments": {
        "zoom": 12,
        "overlayParameters": [
          {
            "display_type": "routing",
            "parameters": {
              "origin": {
                "location": {
                  "text": "Amsterdam Centraal",
                  "target": "addresses",
                  "reference_location": { "location_text": "Amsterdam, Netherlands" }
                }
              },
              "destination": {
                "location": {
                  "text": "Brussels Central",
                  "target": "addresses",
                  "reference_location": { "location_text": "Brussels, Belgium" }
                }
              },
              "transport": "car",
              "type": "fastest"
            }
          }
        ]
      }
    }
  }'
```

### Prometheus Metrics

```bash
curl http://localhost:3000/metrics
```

Response:

```
# HELP nodejs_memory_usage_bytes Node.js memory usage by type
# TYPE nodejs_memory_usage_bytes gauge
nodejs_memory_usage_bytes{type="rss"} 52428800
nodejs_memory_usage_bytes{type="heapUsed"} 15728640

# HELP mcp_request_duration_milliseconds HTTP request duration histogram
# TYPE mcp_request_duration_milliseconds histogram
mcp_request_duration_milliseconds{quantile="0.5"} 45
mcp_request_duration_milliseconds{quantile="0.95"} 120
mcp_request_duration_milliseconds{quantile="0.99"} 250

# HELP mcp_tool_duration_milliseconds Tool execution duration histogram
# TYPE mcp_tool_duration_milliseconds histogram
mcp_tool_duration_milliseconds{tool="route-planner",quantile="0.5"} 89
mcp_tool_duration_milliseconds{tool="route-planner",quantile="0.95"} 340
```

## Client Integration

### JavaScript/TypeScript

```typescript
const MCP_URL = 'http://localhost:3000/mcp';

async function callTool(apiKey: string, toolName: string, args: object) {
  const response = await fetch(MCP_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'magiclane-api-key': apiKey,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: Date.now(),
      method: 'tools/call',
      params: { name: toolName, arguments: args },
    }),
  });

  const text = await response.text();
  // Response is SSE format: "event: message\ndata: {...}"
  const dataLine = text.split('\n').find((line) => line.startsWith('data: '));
  if (!dataLine) throw new Error('Invalid response format');

  const data = JSON.parse(dataLine.replace('data: ', ''));
  if (data.error) throw new Error(data.error.message);
  return data.result;
}

// Example: Search for a location
const result = await callTool('your_api_key', 'magiclane-location_search', {
  text: 'Central Park',
  target: 'pois',
  poi_categories: ['sightseeing'],
  reference_location: { location_text: 'New York, USA' },
  limit: 5,
});
console.log(result);

// Example: Plan a route
const route = await callTool('your_api_key', 'magiclane-route_planner', {
  origin: {
    location: {
      text: 'Times Square',
      target: 'addresses',
      reference_location: { location_text: 'New York, USA' },
    },
  },
  destination: {
    location: {
      text: 'Central Park',
      target: 'addresses',
      reference_location: { location_text: 'New York, USA' },
    },
  },
  transport: 'pedestrian',
});
console.log(route);
```

### Browser

```html
<!DOCTYPE html>
<html>
  <head>
    <title>Magic Lane MCP Client</title>
  </head>
  <body>
    <h1>Location Search</h1>
    <input id="searchInput" type="text" placeholder="Enter location" />
    <button onclick="searchLocation()">Search</button>
    <pre id="result"></pre>

    <script>
      const API_KEY = 'your_api_key';

      async function searchLocation() {
        const text = document.getElementById('searchInput').value;

        const response = await fetch('http://localhost:3000/mcp', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json, text/event-stream',
            'magiclane-api-key': API_KEY,
          },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'tools/call',
            params: {
              name: 'magiclane-location_search',
              arguments: {
                text: text,
                target: 'addresses',
                reference_location: { location_text: 'USA' },
                limit: 5,
              },
            },
          }),
        });

        const responseText = await response.text();
        // Parse SSE format: "event: message\ndata: {...}"
        const dataLine = responseText.split('\n').find((line) => line.startsWith('data: '));
        const result = dataLine ? JSON.parse(dataLine.replace('data: ', '')) : { error: 'Invalid response' };

        document.getElementById('result').textContent = JSON.stringify(result, null, 2);
      }
    </script>
  </body>
</html>
```

## Available Tools

|               Tool               |                        Description                         |                            Key Parameters                             |
| :------------------------------: | :--------------------------------------------------------: | :-------------------------------------------------------------------: |
|   `magiclane-location_search`    |         Search for locations, addresses, and POIs          |                `text`, `target`, `reference_location`                 |
|    `magiclane-route_planner`     |         Plan routes with multiple transport modes          |        `origin.location`, `destination.location`, `transport`         |
|  `magiclane-static_map_render`   |       Generate visual map images of routes and areas       |             `render_type`, `parameters`, `output_format`              |
|      `magiclane-round_trip`      |     Create circular routes starting/ending at one spot     |          `departure.location`, `range`, `transport`, `type`           |
| `magiclane-isochrone_calculator` |       Calculate reachable areas by time or distance        |              `departure.location`, `ranges`, `transport`              |
|   `magiclane-reverse_geocode`    |              Convert coordinates to addresses              |                  `coordinates` (longitude/latitude)                   |
|   `magiclane-geofence_manager`   |        Manage geofences for location-based services        |   `operation` (create/read/update/delete/check_point), `parameters`   |
|   `magiclane-interactive_map`    | Display an interactive vector tile map in the conversation | `zoom`, `overlayParameters` (array of `{ display_type, parameters }`) |

For detailed tool parameters, see the [main README](../README.md#available-tools).

## Troubleshooting

### Server Won't Start

**"Port 3000 already in use"**

```bash
# Change port
MCP_PORT=3001 npm run start:http

# Or find and stop conflicting process
lsof -i :3000
kill <PID>
```

### Request Errors

**"Not Acceptable: Client must accept both application/json and text/event-stream"**

- Add header: `Accept: application/json, text/event-stream`

**401 Unauthorized**

- Missing or invalid `magiclane-api-key` header

**403 Forbidden**

- Origin not allowed (check `ALLOWED_ORIGINS` setting)

**413 Request Too Large**

- Request body exceeds 1MB limit

**429 Too Many Requests**

- Rate limit exceeded, wait and retry

**"Tool not found"**

- Use correct tool names: `magiclane-location_search`, `magiclane-route_planner`, `magiclane-static_map_render`, `magiclane-round_trip`, `magiclane-isochrone_calculator`, `magiclane-reverse_geocode`, `magiclane-geofence_manager`, `magiclane-interactive_map`

**"Invalid arguments" / validation errors**

- Use `transport` not `transport_mode`
- `location_search`: use `{ "text": "...", "target": "...", "reference_location": {...} }` directly
- `route_planner`, `round_trip`, and `isochrone_calculator`: wrap in `location` object for location searches: `{ "location": { "text": "...", "target": "...", "reference_location": {...} } }` or use `{ "coordinates": {...} }` for direct coordinates
- `static_map_render`: provide `render_type` and a `parameters` object matching the render type; `output_format` is optional (defaults to `image/png`)
- `reverse_geocode`: use `{ "coordinates": { "longitude": ..., "latitude": ... } }`
- `geofence_manager`: specify `operation` and corresponding `parameters` for that operation type
- `interactive_map`: pass `overlayParameters` as an array of `{ "display_type": "...", "parameters": {...} }` entries; each entry's `parameters` must match its `display_type`

### CORS Errors (Browser)

If you see CORS errors in the browser console:

1. Ensure `ALLOWED_ORIGINS` includes your domain
2. Check that you're sending proper headers
3. Verify the server is running and accessible

## Production Deployment

### Nginx Reverse Proxy

```nginx
server {
    listen 80;
    server_name api.yourdomain.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```
