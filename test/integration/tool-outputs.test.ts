/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

vi.mock('../../src/config/env.js', () => ({
  config: { MAGICLANE_API_KEY: 'test-api-key-123', HTTP_TIMEOUT_SECONDS: 30 },
}));

import { createTools } from '../../src/tools/index.js';
import * as routing from '../../src/services/routing.js';
import * as roundTrip from '../../src/services/round-trip.js';
import * as isochrone from '../../src/services/isochrone.js';
import * as search from '../../src/services/search.js';
import * as reverseGeocode from '../../src/services/reverse-geocode.js';
import * as geofence from '../../src/services/geofence.js';
import * as matrix from '../../src/services/matrix.js';
import * as weather from '../../src/services/weather.js';
import * as staticMap from '../../src/services/static-map-render.js';
import * as interactiveMap from '../../src/services/interactive-map.js';

// Responses in the shape the live API returns them (address keys contain spaces, isochrone
// geometry is a 'LineString' without a polyline, the last instruction has no `follow`).
const place = {
  coordinates: [25.599949, 45.649671] as [number, number],
  name: 'Pizza House',
  native_name: 'Pizza House',
  description: 'Restaurant Pizza',
  category: 'restaurant',
  address: {
    'street name': 'Main Street',
    'street number': '1',
    city: 'Brasov',
    'country code': 'ROU',
  },
  contact: { Phone: ['+40 268 969'], URL: ['https://example.com/'] },
  distance: 36,
};
const route = {
  distance: 17.348,
  time: 0.5697,
  instructions: [
    { id: 34, roundabout_exit: 2, turn: 'Leave the roundabout at the 2nd exit.', follow: 'Follow DN1 for 2 km.' },
    { id: 20, turn: 'You have reached your destination.' },
  ],
  waypoints: [place, [25.5, 45.6] as [number, number]],
};
const area = {
  isochrones: [
    {
      distance: 600,
      time: 600,
      bbox: [25.55343, 45.6243, 25.65521, 45.68103],
      points: {
        type: 'LineString',
        coordinates: [
          [25.58509, 45.68103],
          [25.58678, 45.67855],
        ],
      },
    },
  ],
};
const image = new Uint8Array([137, 80, 78, 71]);

/** Schema keywords whose values are maps of name to schema, not schemas themselves. */
const SCHEMA_MAPS = new Set(['properties', 'patternProperties', '$defs', 'definitions', 'dependentSchemas']);

/** Paths of every `{}` sub-schema: legal, but it constrains nothing and some clients refuse it. */
function findEmptySchemas(node: unknown, path: string, found: string[]): string[] {
  if (Array.isArray(node)) {
    node.forEach((child, i) => findEmptySchemas(child, `${path}[${i}]`, found));
  } else if (node && typeof node === 'object') {
    if (Object.keys(node).length === 0) found.push(path);
    for (const [key, value] of Object.entries(node)) {
      if (SCHEMA_MAPS.has(key) && value && typeof value === 'object') {
        for (const [name, child] of Object.entries(value)) findEmptySchemas(child, `${path}.${key}.${name}`, found);
      } else if (typeof value === 'object') {
        findEmptySchemas(value, `${path}.${key}`, found);
      }
    }
  }
  return found;
}
const origin = { coordinates: { longitude: 25.6, latitude: 45.65 } };
const point = { longitude: 25.6, latitude: 45.65 };

describe('Tool outputs through an MCP client', () => {
  const server = new McpServer({ name: 'test', version: '0.0.0' }, { capabilities: { tools: {}, logging: {} } });
  const client = new Client({ name: 'test-client', version: '0.0.0' });

  beforeAll(async () => {
    for (const tool of createTools()) tool.installTo(server);
    const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    // The client validates each structured result against the tool's published output
    // schema, but only for tools it has listed.
    await client.listTools();

    vi.spyOn(routing, 'getRoutingDetails').mockResolvedValue(route);
    vi.spyOn(routing, 'getRoutingFrame').mockResolvedValue({ image, info: route });
    vi.spyOn(roundTrip, 'getRoundTripDetails').mockResolvedValue(route);
    vi.spyOn(isochrone, 'getIsochroneContent').mockResolvedValue(area);
    vi.spyOn(isochrone, 'getIsochroneFrame').mockResolvedValue({ image, info: area });
    vi.spyOn(search, 'getSearchContent').mockResolvedValue([place]);
    vi.spyOn(reverseGeocode, 'getReverseGeocodeContent').mockResolvedValue([place]);
    vi.spyOn(staticMap, 'getRenderedMap').mockResolvedValue(image);
    vi.spyOn(geofence, 'createGeofence').mockResolvedValue(['gf-1']);
    vi.spyOn(geofence, 'updateGeofence').mockResolvedValue('gf-1');
    vi.spyOn(geofence, 'deleteGeofence').mockResolvedValue({
      success: true,
      message: 'Deleted 1 geofence(s): gf-1',
      deleted: ['gf-1'],
    });
    vi.spyOn(geofence, 'searchGeofences').mockResolvedValue({
      geofences: [{ id: 'gf-1', name: 'Depot', contains_point: true, distance_to_border: 12 }],
    });
    // The shape the live API returns: the index of the point, no coordinates.
    vi.spyOn(geofence, 'checkPointsInGeofences').mockResolvedValue([
      { geofence_id: 'gf-1', locations: [{ index: 0, inside: true, distance_m: 642 }] },
    ]);
    vi.spyOn(interactiveMap, 'resolveOverlayData').mockResolvedValue({
      center: [25.6, 45.65],
      zoom: 12,
      routeCoordinates: [
        [25.6, 45.65],
        [25.5, 45.6],
      ],
      markers: [{ coordinates: [25.6, 45.65], label: 'Start', color: '#1a73e8' }],
      displayLabel: 'Route',
      routeInfo: '17.3 km',
      details: route,
    });
  });

  afterAll(async () => {
    await client.close();
    await server.close();
    vi.restoreAllMocks();
  });

  it('every tool publishes an object output schema without tuple-form `items`', async () => {
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(10);
    for (const tool of tools) {
      expect(tool.outputSchema?.type, tool.name).toBe('object');
      expect(JSON.stringify(tool.outputSchema), tool.name).not.toMatch(/"items":\[/);
    }
  });

  it('no input or output schema contains an empty sub-schema (`{}` accepts any value)', async () => {
    const { tools } = await client.listTools();
    const offenders = tools.flatMap((tool) => [
      ...findEmptySchemas(tool.inputSchema, `${tool.name}.inputSchema`, []),
      ...findEmptySchemas(tool.outputSchema, `${tool.name}.outputSchema`, []),
    ]);
    expect(offenders).toEqual([]);
  });

  it('no input or output schema uses an array-valued `type` (single-type dialects reject it)', async () => {
    const { tools } = await client.listTools();
    for (const tool of tools) {
      for (const key of ['inputSchema', 'outputSchema'] as const) {
        expect(JSON.stringify(tool[key]), `${tool.name}.${key}`).not.toMatch(/"type":\[/);
      }
    }
  });

  it('drops fields the output schema does not declare from the structured content', async () => {
    vi.spyOn(search, 'getSearchContent').mockResolvedValueOnce([
      { ...place, address: { ...place.address, district: 'Center' }, rating: 4.5 } as never,
    ]);
    const result = await client.callTool({
      name: 'location_search',
      arguments: { text: 'pizza', target: 'pois', reference_location: { coordinates: point } },
    });
    const [first] = (result.structuredContent as { results: Record<string, unknown>[] }).results;
    expect(first).not.toHaveProperty('rating');
    expect(first.address).not.toHaveProperty('district');
    // The text block still carries the full API data.
    expect(JSON.parse((result.content as { text: string }[])[0].text)[0].rating).toBe(4.5);
  });

  it('geofence read returns full geofence features', async () => {
    const feature = {
      id: 'gf-2',
      name: 'Zone',
      type: 'Feature' as const,
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [25.5, 45.6],
            [25.6, 45.6],
            [25.6, 45.7],
            [25.5, 45.6],
          ],
        ],
      },
      type_geofence: 'circle' as const,
      keywords: ['test'],
      properties: { owner: 'ops', capacity: 3, tags: ['a', 1, true] },
      created_at: 1765100000,
      circle_center: [25.55, 45.65] as [number, number],
      circle_radius: 500,
    };
    vi.spyOn(geofence, 'searchGeofences').mockResolvedValueOnce({ geofences: [feature] });
    const result = await client.callTool({
      name: 'geofence_manager',
      arguments: { operation: 'read', parameters: { geofence_ids: ['gf-2'] } },
    });
    expect(result.isError, JSON.stringify(result.content)).toBeFalsy();
    expect(result.structuredContent).toEqual({ success: true, count: 1, geofences: [feature] });
  });

  it('route returns EV charging stops, public transport, sections and alternatives', async () => {
    const summary = {
      distance: 332.7,
      time: 4.1,
      instructions: [{ id: 1, turn: 'Head north', beginSoC: 0.5, endSoC: 0.49, chargeTime: 1147 }],
      consumedEnergy: 52752,
      averageConsumption: 158.5,
      segments: [
        {
          distance: 164315,
          time: 7392,
          beginSoC: 0.5,
          endSoC: 0.11,
          chargeTime: 1147,
          chargingStop: {
            chargerId: 'dotnl:NL*FAS*50758',
            itemUid: '26010',
            name: "Fastned 't Veentje",
            operator: 'Fastned',
            openingHours: '24/7',
            position: [5.253433, 52.264814],
            arrivalTime: 6245,
            waitTime: 0,
            arrivalSoC: 0.11,
            departureSoC: 0.6,
            chargeEnergy: 34138,
            connector: 'ccs2',
            plugPower: 300000,
            plugCount: 8,
            chargePower: 145027,
            pricePerKWh: 0.6364,
            currency: 'EUR',
            estimatedCost: 21.73,
            temperature: 10,
          },
        },
      ],
      pt: {
        fare: '5.00 RON',
        frequency: 540,
        respects_all_conditions: true,
        buy_ticket_urls: ['https://example.com/tickets'],
        legs: [
          {
            segment_index: 1,
            type: 'bus',
            line: '4',
            name: 'Terminal Gara - Pe Tocile',
            from: 'Terminal Gara',
            towards: 'Tocile',
            route_url: 'https://osm.org/relation/5369884',
            agency: {
              name: 'RATBV S.A.',
              url: 'https://www.ratbv.ro/',
              phone: '+40 368 800600',
              fare_url: 'https://x',
            },
            departure: '2026-11-18T14:32:00',
            arrival: '2026-11-18T14:48:00',
            realtime_status: 'delayed',
            departure_delay: 60,
            arrival_delay: -30,
            wheelchair_accessible: true,
            bikes_allowed: false,
            wheelchair_accessibility: 1,
            bikes_allowance: 0,
            stay_on_same_transit: false,
            block_id: 0,
            color: '#7da1c5',
            text_color: '#000000',
            vehicle: { congestion_level: 2, occupancy_status: 1, occupancy_percentage: 40 },
            departure_occupancy_status: 1,
            alerts: [
              {
                cause: 'CONSTRUCTION',
                effect: 4,
                severity_level: 'WARNING',
                active_periods: [{ start: 1765100000 }],
                header_text: [{ language: 'en', text: 'Works' }],
                description_text: [{ language: 'en', text: 'Stop moved' }],
                url: [{ language: 'en', text: 'https://example.com' }],
                cause_detail: [{ language: 'en', text: 'Road works' }],
                effect_detail: [{ language: 'en', text: 'Detour' }],
              },
            ],
            stops: [
              {
                name: 'Terminal Gara',
                platform: '2',
                arrival: '2026-11-18T14:32:00',
                departure: '2026-11-18T14:32:00',
                wheelchair_accessible: true,
                wheelchair_boarding: 1,
              },
            ],
          },
        ],
      },
      sections: {
        surface: [{ type: 'paved', start_point: 0, end_point: 5, start_distance: 0, end_distance: 120 }],
        road_class: [{ type: 'street', start_point: 0, end_point: 5 }],
        speed_limit: [{ speed: 13.9, start_point: 0, end_point: 5 }],
        country: [{ iso: 'NLD', start_point: 0, end_point: 10 }],
        restrictions: [{ types: ['transport_not_allowed', 'vehicle_width'], start_point: 14, end_point: 18 }],
      },
    };
    const details = {
      ...summary,
      alternatives: [{ distance: 340.1, time: 4.3, instructions: [] }],
      waypoints: route.waypoints,
    };
    vi.spyOn(routing, 'getRoutingDetails').mockResolvedValueOnce(details);

    const result = await client.callTool({
      name: 'route_planner',
      arguments: { origin, destination: origin, sections: ['surface', 'restrictions'] },
    });

    expect(result.isError, JSON.stringify(result.content)).toBeFalsy();
    expect(result.structuredContent).toEqual(details);
  });

  it('geofence accepts a create call written with the REST API field names', async () => {
    const create = vi.spyOn(geofence, 'createGeofence').mockResolvedValueOnce(['warehouse']);

    const result = await client.callTool({
      name: 'geofence_manager',
      arguments: {
        operation: 'create',
        parameters: {
          geofences: [
            {
              p_id: 'warehouse',
              p_type: 'circle',
              p_name: 'Warehouse',
              p_keywords: ['warehouse'],
              p_geojson: {
                type: 'Circle',
                coordinates: [
                  [
                    [-88.203982, 41.884171],
                    [500, 500],
                  ],
                ],
              },
            },
          ],
        },
      },
    });

    expect(result.isError, JSON.stringify(result.content)).toBeFalsy();
    expect(create).toHaveBeenCalledWith({
      geofences: [
        {
          id: 'warehouse',
          name: 'Warehouse',
          keywords: ['warehouse'],
          geojson_type: 'circle',
          geojson_area: {
            circle: { center: { coordinates: { longitude: -88.203982, latitude: 41.884171 } }, radius: 500 },
          },
        },
      ],
    });
  });

  it('distance_matrix returns both matrices, with null for an unreachable pair', async () => {
    const result = {
      waypoints: [
        { index: 0, coordinates: [4.3517, 50.8503] as [number, number] },
        { index: 1, coordinates: [-157.8583, 21.3069] as [number, number] },
      ],
      distances: [
        [0, null],
        [null, 0],
      ],
      durations: [
        [0, null],
        [null, 0],
      ],
    };
    vi.spyOn(matrix, 'getDistanceMatrix').mockResolvedValueOnce(result);

    const response = await client.callTool({
      name: 'distance_matrix',
      arguments: { waypoints: [origin, { coordinates: { longitude: -157.8583, latitude: 21.3069 } }] },
    });

    expect(response.isError, JSON.stringify(response.content)).toBeFalsy();
    expect(response.structuredContent).toEqual(result);
  });

  it('weather returns the forecasts of each location, and the error of one without weather', async () => {
    const result = {
      forecast: 'route' as const,
      unit: 'metric',
      units: { Temperature: '°C' },
      locations: [
        {
          index: 0,
          coordinates: [25.6, 45.65] as [number, number],
          forecasts: [
            { time: '2026-12-09T14:30:00Z', conditions: 'Light snow', daylight: 'day', values: { Temperature: -3 } },
          ],
          warnings: [{ level: 'yellow', severity_rank: 208, area: 'Brașov' }],
        },
        { index: 1, coordinates: [25.6, 45.65] as [number, number], forecasts: [], error: 'No historical data' },
      ],
      copyrights: ['MagicLane'],
    };
    vi.spyOn(weather, 'getWeather').mockResolvedValueOnce(result);

    const response = await client.callTool({
      name: 'weather',
      arguments: {
        forecast: 'route',
        locations: [
          { ...origin, time: '2026-12-09T14:30:00Z' },
          { ...origin, time: '2020-01-01T00:00:00Z' },
        ],
      },
    });

    expect(response.isError, JSON.stringify(response.content)).toBeFalsy();
    expect(response.structuredContent).toEqual(result);
  });

  it('route returns the route line as points or as a polyline', async () => {
    const asPoints = {
      distance: 17.348,
      time: 0.5697,
      points: [
        [25.6, 45.65],
        [25.5, 45.6],
      ] as [number, number][],
      alternatives: [{ distance: 18.1, time: 0.6, points: [[25.6, 45.65]] as [number, number][] }],
      waypoints: [[25.6, 45.65]] as [number, number][],
    };
    const asPolyline = {
      distance: 17.348,
      time: 0.5697,
      polyline: '_p~iF~ps|U_ulLnnqC',
      waypoints: [[25.6, 45.65]] as [number, number][],
    };
    vi.spyOn(routing, 'getRoutingDetails').mockResolvedValueOnce(asPoints).mockResolvedValueOnce(asPolyline);

    const points = await client.callTool({
      name: 'route_planner',
      arguments: { origin, destination: origin, route_format: 'points', number_of_routes: 2 },
    });
    const polyline = await client.callTool({
      name: 'route_planner',
      arguments: { origin, destination: origin, route_format: 'polyline' },
    });
    const unknown = await client.callTool({
      name: 'route_planner',
      arguments: { origin, destination: origin, route_format: 'geojson' },
    });

    expect(points.isError, JSON.stringify(points.content)).toBeFalsy();
    expect(points.structuredContent).toEqual(asPoints);
    expect(polyline.isError, JSON.stringify(polyline.content)).toBeFalsy();
    expect(polyline.structuredContent).toEqual(asPolyline);
    expect(unknown.isError).toBe(true);
  });

  // A result that does not match the published schema is rejected by the server or by the
  // client, so a successful call with the expected data covers both checks.
  const cases: [string, Record<string, unknown>, Record<string, unknown>][] = [
    ['route_planner', { origin, destination: origin }, route],
    ['round_trip', { departure: origin, range: 5000 }, route],
    ['isochrone', { departure: origin, ranges: [600] }, area],
    [
      'location_search',
      { text: 'pizza', target: 'pois', reference_location: { coordinates: point } },
      { results: [place] },
    ],
    ['reverse_geocode', { coordinates: point }, { results: [place] }],
    [
      'static_map_render',
      { render_type: 'routing', parameters: { origin, destination: origin } },
      { render_type: 'routing', details: route },
    ],
    [
      'static_map_render',
      { render_type: 'isochrone', parameters: { departure: origin, ranges: [600] } },
      { render_type: 'isochrone', details: area },
    ],
    [
      'static_map_render',
      { render_type: 'map_location', parameters: { around_location: { referenceLocation: origin } } },
      { render_type: 'map_location' },
    ],
    [
      'geofence_manager',
      { operation: 'read', parameters: { geofence_ids: ['gf-1'] } },
      {
        success: true,
        count: 1,
        geofences: [{ id: 'gf-1', name: 'Depot', contains_point: true, distance_to_border: 12 }],
      },
    ],
    [
      'geofence_manager',
      { operation: 'delete', parameters: { geofence_ids: ['gf-1'] } },
      {
        success: true,
        deleted_ids: ['gf-1'],
        result: { success: true, message: 'Deleted 1 geofence(s): gf-1' },
      },
    ],
    [
      'geofence_manager',
      { operation: 'delete', parameters: { keywords: ['deprecated'] } },
      { success: true, deleted_ids: ['gf-1'] },
    ],
    [
      'geofence_manager',
      {
        operation: 'update',
        parameters: {
          geofence_id: 'gf-1',
          geojson_type: 'rectangle',
          geojson_area: { bbox: { north: 46, south: 45, east: 26, west: 25 } },
        },
      },
      { success: true, geofence_id: 'gf-1' },
    ],
    [
      'geofence_manager',
      { operation: 'check_point', parameters: { geofence_ids: ['gf-1'], points: [origin] } },
      { success: true, result: [{ geofence_id: 'gf-1', locations: [{ index: 0, inside: true, distance_m: 642 }] }] },
    ],
    [
      'interactive_map',
      { overlayParameters: [{ display_type: 'location', parameters: { referenceLocation: origin } }] },
      {
        center: [25.6, 45.65],
        zoom: 12,
        markers: [{ coordinates: [25.6, 45.65], label: 'Start', color: '#1a73e8' }],
        displayLabel: 'Route',
        routeInfo: '17.3 km',
      },
    ],
  ];

  it.each(cases)('%s returns structured content matching its schema (%j)', async (name, args, expected) => {
    const result = await client.callTool({ name, arguments: args });
    expect(result.isError, JSON.stringify(result.content)).toBeFalsy();
    expect(result.structuredContent).toMatchObject(expected);
  });

  it('interactive_map keeps geometry and details out of the structured content', async () => {
    const result = await client.callTool({
      name: 'interactive_map',
      arguments: { overlayParameters: [{ display_type: 'location', parameters: { referenceLocation: origin } }] },
    });
    expect(Object.keys(result.structuredContent as object).sort()).toEqual(
      ['center', 'displayLabel', 'markers', 'routeInfo', 'zoom'].sort()
    );
  });

  it('error results carry no structured content', async () => {
    vi.spyOn(search, 'getSearchContent').mockResolvedValueOnce({ error: 'No results found', status_code: 404 });
    const result = await client.callTool({
      name: 'location_search',
      arguments: { text: 'nowhere', target: 'cities', reference_location: {} },
    });
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toBeUndefined();
  });
});
