/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { WeatherParametersSchema, WeatherResponseSchema } from '../../src/schemas/weather-parameters.js';

const at = (longitude: number, latitude: number) => ({ coordinates: { longitude, latitude } });
const BRASOV = at(25.6, 45.65);

describe('WeatherParametersSchema', () => {
  it('defaults to the current weather in metric units with all values', () => {
    const result = WeatherParametersSchema.safeParse({ locations: [BRASOV] });

    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({ forecast: 'current', unit: 'metric', details: true, hours: 24, days: 7 });
    expect(result.data).not.toHaveProperty('language');
  });

  it('accepts place names, a forecast window, units and a language', () => {
    const result = WeatherParametersSchema.safeParse({
      forecast: 'hourly',
      hours: 240,
      start_time: '2026-12-10T17:00:00+02:00',
      unit: 'imperial_us',
      details: false,
      language: 'en-US',
      locations: [
        BRASOV,
        { location: { text: 'Vienna', target: 'cities', reference_location: { location_text: 'Austria' } } },
      ],
    });

    expect(result.success).toBe(true);
  });

  it('accepts a route when every location has its time', () => {
    const route = {
      forecast: 'route',
      locations: [
        { ...BRASOV, time: '2026-12-10T15:00:00Z' },
        { ...at(26.1, 44.43), time: '2026-12-10T17:30:00Z' },
      ],
    };
    expect(WeatherParametersSchema.safeParse(route).success).toBe(true);

    const missing = WeatherParametersSchema.safeParse({ forecast: 'route', locations: [route.locations[0], BRASOV] });
    expect(missing.success).toBe(false);
    expect(missing.error?.issues[0].message).toContain('`time` on every location');
  });

  it.each([
    ['no locations', { locations: [] }],
    ['more than 20 locations', { locations: Array.from({ length: 21 }, (_, i) => at(25 + i / 100, 45)) }],
    ['a location without coordinates or a name', { locations: [{}] }],
    ['an unknown forecast', { forecast: 'historical', locations: [BRASOV] }],
    ['an unknown unit', { unit: 'kelvin', locations: [BRASOV] }],
    ['more than 240 hours', { forecast: 'hourly', hours: 241, locations: [BRASOV] }],
    ['more than 10 days', { forecast: 'daily', days: 11, locations: [BRASOV] }],
    ['zero days', { forecast: 'daily', days: 0, locations: [BRASOV] }],
    ['a time without a UTC offset', { forecast: 'hourly', start_time: '2026-12-10T15:00:00', locations: [BRASOV] }],
    ['a time that is not a date', { forecast: 'route', locations: [{ ...BRASOV, time: 'tomorrow' }] }],
    ['a language that is not a code', { language: 'de&unit=x', locations: [BRASOV] }],
  ])('rejects %s', (_name, input) => {
    expect(WeatherParametersSchema.safeParse(input).success).toBe(false);
  });
});

describe('WeatherResponseSchema', () => {
  it('accepts a location with weather and one with an error', () => {
    const result = WeatherResponseSchema.safeParse({
      forecast: 'route',
      unit: 'metric',
      units: { Temperature: '°C' },
      locations: [
        {
          index: 0,
          coordinates: [25.6, 45.65],
          forecasts: [{ time: '2026-12-10T15:00:00Z', conditions: 'Light snow', daylight: 'day', values: {} }],
          warnings: [{ level: 'yellow', severity_rank: 208 }],
        },
        { index: 1, coordinates: [26, 44], forecasts: [], error: 'No historical data' },
      ],
    });

    expect(result.success).toBe(true);
  });

  it('rejects a value that is not a number', () => {
    const result = WeatherResponseSchema.safeParse({
      forecast: 'current',
      unit: 'metric',
      units: {},
      locations: [
        { index: 0, coordinates: [25.6, 45.65], forecasts: [{ time: 'now', values: { Temperature: 'cold' } }] },
      ],
    });

    expect(result.success).toBe(false);
  });
});
