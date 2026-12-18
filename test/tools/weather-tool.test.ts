/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { WeatherTool } from '../../src/tools/weather-tool.js';
import * as weatherService from '../../src/services/weather.js';

vi.mock('../../src/services/weather.js');

describe('WeatherTool', () => {
  let tool: WeatherTool;
  const input = { forecast: 'current', locations: [{ coordinates: { longitude: 25.6, latitude: 45.65 } }] };

  beforeEach(() => {
    tool = new WeatherTool();
    vi.clearAllMocks();
  });

  it('has its name, description, schemas and read-only annotations', () => {
    expect(tool.name).toBe('weather');
    expect(tool.description).toContain('forecast="current"');
    expect(tool.description).toContain('"route"');
    expect(tool.inputSchema).toBeDefined();
    expect(tool.annotations).toEqual({ title: 'Weather', readOnlyHint: true, openWorldHint: true });
  });

  it('returns the weather as text and as structured content', async () => {
    const weather = {
      forecast: 'current' as const,
      unit: 'metric',
      units: { Temperature: '°C' },
      locations: [
        {
          index: 0,
          coordinates: [25.6, 45.65] as [number, number],
          forecasts: [{ time: '2026-12-09T13:29:53Z', conditions: 'Partly cloudy', values: { Temperature: -1 } }],
        },
      ],
    };
    vi.mocked(weatherService.getWeather).mockResolvedValue(weather);

    const result = await (tool as any).run(input);

    expect(weatherService.getWeather).toHaveBeenCalledWith(input);
    expect(result.isError).toBeFalsy();
    expect(JSON.parse(result.content[0].text)).toEqual(weather);
    expect(result.structuredContent).toEqual(weather);
  });

  it('returns the service error', async () => {
    vi.mocked(weatherService.getWeather).mockResolvedValue({ error: 'Weather API request failed', status_code: 400 });

    const result = await (tool as any).run(input);

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Weather API request failed');
  });
});
