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

| Variable               | Default     | Description                                                                                                                                               |
| ---------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MAGICLANE_API_KEY`    | -           | Your Magic Lane API key (required)                                                                                                                        |
| `MCP_PORT`             | `3000`      | HTTP server port (`MCP_HTTP_PORT` is read when `MCP_PORT` is not set)                                                                                     |
| `MCP_HOST`             | `127.0.0.1` | HTTP server bind address                                                                                                                                  |
| `ALLOWED_ORIGINS`      | -           | Comma-separated browser origins allowed to call the server. Unset: browser requests are refused                                                           |
| `RATE_LIMIT_MAX`       | `1000`      | Max requests per client address and rate limit window on `/mcp`; on `/metrics` the same number of refused requests (for example wrong keys). Whole number |
| `RATE_LIMIT_WINDOW`    | `900000`    | Rate limit window in ms (15 min), 1000 to 86400000. An invalid value stops the server at start-up                                                         |
| `TRUST_PROXY`          | -           | Proxies allowed to set `X-Forwarded-For`; see [Nginx Reverse Proxy](#nginx-reverse-proxy)                                                                 |
| `VERBOSE`              | `false`     | Set to `true` to print info/debug/warning logs. Errors are always logged.                                                                                 |
| `HTTP_TIMEOUT_SECONDS` | `30`        | Timeout (seconds) for outgoing Magic Lane API requests. Positive integer.                                                                                 |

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
point and pass your API key. Inside a container the server must listen on all interfaces
(`MCP_HOST=0.0.0.0`) for the published port to reach it; publish the port on `127.0.0.1` so
that only this machine can connect, unless a reverse proxy is meant to reach it:

```bash
docker run --rm -p 127.0.0.1:3000:3000 \
  -e MAGICLANE_API_KEY=your_api_key -e MCP_HOST=0.0.0.0 \
  magiclane-mcp-server node --enable-source-maps dist/map-server-http.esm.js
```

The image runs as the unprivileged `node` user and carries production dependencies only.

## Endpoints

| Endpoint   | Method | Auth     | Description               |
| ---------- | ------ | -------- | ------------------------- |
| `/mcp`     | POST   | Required | MCP JSON-RPC 2.0 requests |
| `/health`  | GET    | No       | Health check              |
| `/metrics` | GET    | Required | Prometheus format metrics |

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
  "version": "2.0.0"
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
      "name": "location_search",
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
      "name": "route_planner",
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
      "name": "route_planner",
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

Add `"route_format": "points"` or `"route_format": "polyline"` to the arguments to get the route line (a list of `[longitude, latitude]` pairs, or one encoded polyline) instead of the turn-by-turn instructions, and `"number_of_routes": 3` to also get up to two alternatives (for a route without intermediate stops).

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
      "name": "isochrone",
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

The result holds one isochrone per range, in the same order: `{ "isochrones": [ ... ] }`.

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
      "name": "round_trip",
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
      "name": "reverse_geocode",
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
      "name": "geofence_manager",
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

### Distance Matrix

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
      "name": "distance_matrix",
      "arguments": {
        "waypoints": [
          { "coordinates": { "longitude": 4.3517, "latitude": 50.8503 } },
          { "coordinates": { "longitude": 4.4025, "latitude": 51.2194 } },
          {
            "location": {
              "text": "Ghent",
              "target": "cities",
              "reference_location": { "location_text": "Belgium" }
            }
          }
        ],
        "transport": "car"
      }
    }
  }'
```

The result holds the waypoints used and two matrices, `distances` (meters) and `durations` (seconds): row `i` is from waypoint `i`, column `j` to waypoint `j`. A pair with no route is `null`.

### Weather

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
      "name": "weather",
      "arguments": {
        "forecast": "daily",
        "days": 3,
        "locations": [
          { "coordinates": { "longitude": 25.6, "latitude": 45.65 } }
        ]
      }
    }
  }'
```

`forecast` is `current` (default), `hourly`, `daily` or `route`. For the weather along a route, give each location the `time` it is reached (ISO 8601 with a UTC offset, not more than 30 minutes in the past):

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
      "name": "weather",
      "arguments": {
        "forecast": "route",
        "locations": [
          {
            "coordinates": { "longitude": 25.6, "latitude": 45.65 },
            "time": "2027-01-15T15:00:00Z"
          },
          {
            "coordinates": { "longitude": 26.1, "latitude": 44.43 },
            "time": "2027-01-15T17:30:00Z"
          }
        ]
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
      "name": "static_map_render",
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
      "name": "interactive_map",
      "arguments": {
        "zoom": 12,
        "overlayParameters": [
          {
            "display_type": "routing",
            "parameters": {
              "origin": {
                "location": {
                  "text": "Amsterdam Central",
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

`/metrics` needs the same key as `/mcp`. Prometheus sends it as a bearer token:

```bash
curl -H "Authorization: Bearer your_api_key" http://localhost:3000/metrics
```

```yaml
# prometheus.yml
scrape_configs:
  - job_name: magiclane-mcp
    authorization:
      credentials_file: /etc/prometheus/magiclane-key
    static_configs:
      - targets: ['localhost:3000']
```

Response (durations are summaries over the last 1000 requests; a tool's duration is that of the whole `/mcp` request that called it):

```
# HELP nodejs_memory_usage_bytes Node.js memory usage by type
# TYPE nodejs_memory_usage_bytes gauge
nodejs_memory_usage_bytes{type="rss"} 52428800
nodejs_memory_usage_bytes{type="heapUsed"} 15728640
# HELP mcp_request_duration_milliseconds Duration of /mcp HTTP requests (last 1000)
# TYPE mcp_request_duration_milliseconds summary
mcp_request_duration_milliseconds{quantile="0.5"} 45
mcp_request_duration_milliseconds{quantile="0.95"} 120
mcp_request_duration_milliseconds{quantile="0.99"} 250
mcp_request_duration_milliseconds_count 812
# HELP mcp_tool_duration_milliseconds Duration of /mcp HTTP requests that call each tool (last 1000 per tool)
# TYPE mcp_tool_duration_milliseconds summary
mcp_tool_duration_milliseconds{tool="route_planner",quantile="0.5"} 89
mcp_tool_duration_milliseconds{tool="route_planner",quantile="0.95"} 340
mcp_tool_duration_milliseconds{tool="route_planner",quantile="0.99"} 410
mcp_tool_duration_milliseconds_count{tool="route_planner"} 57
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
const result = await callTool('your_api_key', 'location_search', {
  text: 'Central Park',
  target: 'pois',
  poi_categories: ['sightseeing'],
  reference_location: { location_text: 'New York, USA' },
  limit: 5,
});
console.log(result);

// Example: Plan a route
const route = await callTool('your_api_key', 'route_planner', {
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
              name: 'location_search',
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

|        Tool         |                            Description                             |                             Key Parameters                             |
| :-----------------: | :----------------------------------------------------------------: | :--------------------------------------------------------------------: |
|  `location_search`  |             Search for locations, addresses, and POIs              |                 `text`, `target`, `reference_location`                 |
|   `route_planner`   |             Plan routes with multiple transport modes              |         `origin.location`, `destination.location`, `transport`         |
| `static_map_render` |           Generate visual map images of routes and areas           |              `render_type`, `parameters`, `output_format`              |
|    `round_trip`     |         Create circular routes starting/ending at one spot         |           `departure.location`, `range`, `transport`, `type`           |
|     `isochrone`     |       Calculate reachable areas by time, distance or energy        |              `departure.location`, `ranges`, `transport`               |
|  `reverse_geocode`  |                  Convert coordinates to addresses                  |                   `coordinates` (longitude/latitude)                   |
| `geofence_manager`  |            Manage geofences for location-based services            |   `operation` (create/read/update/delete/check_point), `parameters`    |
|  `distance_matrix`  |  Road distances and travel times between every pair of locations   |             `waypoints` (2 to 25), `transport`, `profile`              |
|      `weather`      | Current weather, hourly and daily forecasts, weather along a route | `forecast` (current/hourly/daily/route), `locations` (1 to 20), `unit` |
|  `interactive_map`  |     Display an interactive vector tile map in the conversation     | `zoom`, `overlayParameters` (array of `{ display_type, parameters }`)  |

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

- Use correct tool names: `location_search`, `route_planner`, `static_map_render`, `round_trip`, `isochrone`, `reverse_geocode`, `geofence_manager`, `distance_matrix`, `weather`, `interactive_map`

**"Invalid arguments" / validation errors**

- Use `transport` not `transport_mode`
- `location_search`: use `{ "text": "...", "target": "...", "reference_location": {...} }` directly
- `route_planner`, `round_trip`, and `isochrone`: wrap in `location` object for location searches: `{ "location": { "text": "...", "target": "...", "reference_location": {...} } }` or use `{ "coordinates": {...} }` for direct coordinates
- `static_map_render`: provide `render_type` and a `parameters` object matching the render type; `output_format` is optional (defaults to `image/png`)
- `reverse_geocode`: use `{ "coordinates": { "longitude": ..., "latitude": ... } }`
- `geofence_manager`: specify `operation` and corresponding `parameters` for that operation type
- `distance_matrix`: pass `waypoints` as an array of 2 to 25 `{ "coordinates": {...} }` or `{ "location": {...} }` entries
- `weather`: pass `locations` as an array of the same entries; `forecast: "route"` needs a `time` on every location
- `interactive_map`: pass `overlayParameters` as an array of `{ "display_type": "...", "parameters": {...} }` entries; each entry's `parameters` must match its `display_type`

### CORS Errors (Browser)

If you see CORS errors in the browser console:

1. Ensure `ALLOWED_ORIGINS` lists your page's origin exactly (scheme, host and port, e.g. `https://app.example.com`); browser requests from any other origin are refused
2. Check that you're sending proper headers
3. Verify the server is running and accessible

## Production Deployment

### Nginx Reverse Proxy

Clients send the API key in a header on every request, so the server must only be reachable over HTTPS. Terminate TLS in the proxy, keep the MCP server on `127.0.0.1`, and redirect plain HTTP:

```nginx
# Plain HTTP: redirect only, so a key is never accepted unencrypted
server {
    listen 80;
    server_name api.yourdomain.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    http2 on;
    server_name api.yourdomain.com;

    ssl_certificate     /etc/letsencrypt/live/api.yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.yourdomain.com/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;
    add_header Strict-Transport-Security "max-age=31536000" always;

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

The certificate paths are those of a Let's Encrypt certificate (for example from `certbot`); use your own. Do not expose port 3000 itself: leave `MCP_HOST` at `127.0.0.1` so that only the proxy can reach the server. A client that has already sent its key over plain HTTP has disclosed it, redirect or not, so give clients the `https://` address only.

Behind a proxy, every request reaches the server from the proxy's address, so the rate limit would count all clients as one. Set `TRUST_PROXY` so the server takes the client address from `X-Forwarded-For`, as set by the proxies you name:

| Value                  | Meaning                                                             |
| ---------------------- | ------------------------------------------------------------------- |
| unset (default)        | No proxy is trusted; the client address is the connection's address |
| `1`, `2`, …            | That many proxies stand in front of the server                      |
| `loopback, 10.0.0.0/8` | Trust proxies at these addresses or subnets (comma-separated)       |

For the Nginx setup above on the same machine, use `TRUST_PROXY=loopback` or `TRUST_PROXY=1`. `TRUST_PROXY=true` is refused: it would let any client choose its own address and with it a fresh rate-limit budget. Set `TRUST_PROXY` only when the server is reachable through the proxy alone; a client that can reach the server directly can otherwise send its own `X-Forwarded-For`.
