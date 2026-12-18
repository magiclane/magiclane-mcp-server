/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterEach, afterAll } from 'vitest';
import { getWeather } from '../../src/services/weather.js';
import { WeatherParametersSchema, WeatherResponseSchema } from '../../src/schemas/weather-parameters.js';
import { API_ENDPOINTS } from '../../src/config/constants.js';
import * as requests from '../../src/utils/requests.js';
import * as search from '../../src/services/search.js';

const at = (longitude: number, latitude: number) => ({ coordinates: { longitude, latitude } });
const BRASOV = at(25.6, 45.65);
const BUCHAREST = at(26.1, 44.43);

/** 2026-12-09T13:30:00Z, the "now" of these tests. */
const NOW = Date.UTC(2026, 11, 9, 13, 30) / 1000;
const HOUR = 3600;
const DAY = 86400;
const info = { copyrights: ['MagicLane'] };

const warning = {
  translationString: 'EUSI.E',
  color: 4278255615,
  countyName: 'Brașov',
  warningDescription: 'Snow and strong wind',
  warningEndDate: '2026-12-09T18:00:00Z',
  warningLevel: 'yellow',
  warningPhenomenon: 'snow',
  warningSeverityRank: 208,
  warningStartDate: '2026-12-09T08:00:00Z',
};
const severeWarning = { warningLevel: 'red', warningSeverityRank: 410 };

/** Sends `input` through the schema and the service with the API answering `answer`. */
async function weather(input: Record<string, unknown>, answer: unknown) {
  const fetchMock = vi.spyOn(requests, 'fetchGetApiResponse').mockResolvedValue(answer as any);
  const result = await getWeather(WeatherParametersSchema.parse(input));
  return { result: result as any, url: fetchMock.mock.calls.at(-1)?.[0] as string, fetchMock };
}

describe('getWeather', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.useFakeTimers({ now: NOW * 1000, toFake: ['Date'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('returns the current weather with sunrise, sunset, units and the warnings sorted by severity', async () => {
    const { result, url } = await weather(
      { locations: [BRASOV, at(-74, 40.71)] },
      {
        unit: 'metric',
        CurrentWeather: [
          {
            latitude: 45.65,
            longitude: 25.6,
            UpdateTime: NOW - 600,
            CurrentParameters: {
              date: NOW,
              WeatherConditions: 'Light snow',
              daylight: 'day',
              parameters: {
                Temperature: -1,
                Visibility: 24.14,
                UV: 0,
                AirQuality: 8,
                WindSpeed: 14,
                CAPE: 0,
                warnings: [warning, null, severeWarning],
                Sunrise: NOW - 8 * HOUR,
                Sunset: NOW + HOUR,
              },
            },
          },
          { latitude: 40.71, longitude: -74, CurrentParameters: { date: NOW, parameters: { Temperature: 5 } } },
        ],
        info,
      }
    );

    expect(url).toBe(`${API_ENDPOINTS.WEATHER.CURRENT}?coords={45.65,25.6;40.71,-74}&unit=metric&details=1`);
    expect(result).toEqual({
      forecast: 'current',
      unit: 'metric',
      units: { Temperature: '°C', Visibility: 'km', WindSpeed: 'km/h' },
      locations: [
        {
          index: 0,
          coordinates: [25.6, 45.65],
          updated_at: '2026-12-09T13:20:00Z',
          sunrise: '2026-12-09T05:30:00Z',
          sunset: '2026-12-09T14:30:00Z',
          forecasts: [
            {
              time: '2026-12-09T13:30:00Z',
              conditions: 'Light snow',
              daylight: 'day',
              values: { Temperature: -1, Visibility: 24.14, UV: 0, AirQuality: 8, WindSpeed: 14 },
            },
          ],
          warnings: [
            { level: 'red', severity_rank: 410 },
            {
              code: 'EUSI.E',
              level: 'yellow',
              severity_rank: 208,
              phenomenon: 'snow',
              description: 'Snow and strong wind',
              start: '2026-12-09T08:00:00Z',
              end: '2026-12-09T18:00:00Z',
              area: 'Brașov',
            },
          ],
        },
        {
          index: 1,
          coordinates: [-74, 40.71],
          forecasts: [{ time: '2026-12-09T13:30:00Z', values: { Temperature: 5 } }],
          warnings: [],
        },
      ],
      copyrights: ['MagicLane'],
    });
    expect(WeatherResponseSchema.safeParse(result).success).toBe(true);
  });

  it('asks for the short set without details, and passes the unit and the language', async () => {
    const { result, url } = await weather(
      { locations: [BRASOV], details: false, unit: 'imperial_us', language: 'en-US' },
      {
        unit: 'imperial_us',
        CurrentWeather: [{ CurrentParameters: { date: NOW, parameters: { Temperature: 30, warnings: [] } } }],
        Translations: { Temperature: 'Temperature' },
        info: { copyrights: [] },
      }
    );

    expect(url).toBe(`${API_ENDPOINTS.WEATHER.CURRENT}?coords={45.65,25.6}&unit=imperial_us&lang=en-US`);
    expect(result.units).toEqual({ Temperature: '°F' });
    expect(result.translations).toEqual({ Temperature: 'Temperature' });
    // An empty list, not a missing field: "no warning in force" is an answer.
    expect(result.locations[0].warnings).toEqual([]);
    expect(result).not.toHaveProperty('copyrights');
  });

  it('returns an hourly forecast from now', async () => {
    const hours = [0, 1, 2].map((hour) => ({
      date: NOW - 1800 + hour * HOUR,
      WeatherConditions: 'Clear',
      daylight: 'night',
      parameters: { Temperature: -hour, Precipitation: 0, Snowfall: 0.5, Pressure: 1019, WindDirection: 285 },
    }));
    const { result, url } = await weather(
      { forecast: 'hourly', hours: 3, unit: 'imperial_uk', locations: [BRASOV] },
      { unit: 'imperial_uk', 'Hourly forecast': [{ UpdateTime: NOW, hourlyWeatherParameters: hours }], info }
    );

    expect(url).toBe(
      `${API_ENDPOINTS.WEATHER.HOURLY}?coords={45.65,25.6}&unit=imperial_uk&details=1&extended=1&noHours=3`
    );
    expect(result.locations[0].forecasts.map((entry: any) => entry.time)).toEqual([
      '2026-12-09T13:00:00Z',
      '2026-12-09T14:00:00Z',
      '2026-12-09T15:00:00Z',
    ]);
    expect(result.units).toEqual({
      Temperature: '°C',
      Precipitation: 'mm',
      Snowfall: 'cm',
      Pressure: 'mbar',
      WindDirection: '°',
    });
  });

  it('requests the hours up to a later start and returns only the ones from it', async () => {
    const hours = Array.from({ length: 8 }, (_, hour) => ({
      date: NOW - 1800 + hour * HOUR,
      parameters: { Temperature: hour },
    }));
    const { result, url } = await weather(
      { forecast: 'hourly', hours: 2, start_time: '2026-12-09T18:20:00Z', locations: [BRASOV] },
      { unit: 'metric', 'Hourly forecast': [{ hourlyWeatherParameters: [...hours, { parameters: {} }] }] }
    );

    // 13:00 to 17:00 are skipped: five hours more than the two asked for.
    expect(url).toContain('&noHours=7');
    expect(url).not.toContain('startingWith');
    expect(result.locations[0].forecasts).toEqual([
      { time: '2026-12-09T18:00:00Z', values: { Temperature: 5 } },
      { time: '2026-12-09T19:00:00Z', values: { Temperature: 6 } },
    ]);
  });

  it('caps a late start at the 240 hours the API forecasts, and ignores a start in the past', async () => {
    const answer = { unit: 'metric', 'Hourly forecast': [{}] };
    const late = await weather(
      { forecast: 'hourly', hours: 48, start_time: '2026-12-18T00:00:00Z', locations: [BRASOV] },
      answer
    );
    expect(late.url).toContain('&noHours=240');
    expect(late.result.locations[0].forecasts).toEqual([]);

    const past = await weather(
      { forecast: 'hourly', hours: 48, start_time: '2026-12-01T00:00:00Z', locations: [BRASOV] },
      answer
    );
    expect(past.url).toContain('&noHours=48');
  });

  it('returns a daily forecast as calendar days, from a later start when one is given', async () => {
    const today = Math.floor(NOW / DAY) * DAY;
    const days = [0, 1, 2, 3].map((day) => ({
      date: today + day * DAY,
      WeatherConditions: 'Snow showers',
      parameters: {
        TemperatureHigh: 30 + day,
        TemperatureLow: 19,
        WindGust: 33,
        WindDirectionVariable: 1,
        SnowDepth: 1.8,
      },
    }));
    const answer = { unit: 'imperial_us', 'Daily forecast': [{ dailyWeatherParameters: days }], info };

    const fromToday = await weather({ forecast: 'daily', days: 2, unit: 'imperial_us', locations: [BRASOV] }, answer);
    expect(fromToday.url).toBe(
      `${API_ENDPOINTS.WEATHER.DAILY}?coords={45.65,25.6}&unit=imperial_us&details=1&extended=1&noDays=2`
    );
    expect(fromToday.result.locations[0].forecasts[0]).toEqual({
      time: '2026-12-09',
      conditions: 'Snow showers',
      values: { TemperatureHigh: 30, TemperatureLow: 19, WindGust: 33, WindDirectionVariable: 1, SnowDepth: 1.8 },
    });
    expect(fromToday.result.units).toEqual({
      TemperatureHigh: '°F',
      TemperatureLow: '°F',
      WindGust: 'mph',
      SnowDepth: 'in',
    });

    const later = await weather(
      { forecast: 'daily', days: 2, start_time: '2026-12-11T09:00:00+02:00', locations: [BRASOV] },
      answer
    );
    expect(later.url).toContain('&noDays=4');
    expect(later.result.locations[0].forecasts.map((entry: any) => entry.time)).toEqual(['2026-12-11', '2026-12-12']);
  });

  it('sends each route point with its time and resolves the warnings of each point', async () => {
    const { result, url } = await weather(
      {
        forecast: 'route',
        locations: [
          { ...BRASOV, time: '2026-12-09T14:30:00Z' },
          { ...BUCHAREST, time: '2026-12-09T18:30:00+02:00' },
          { ...at(26, 44), time: '2020-01-01T00:00:00Z' },
        ],
      },
      {
        unit: 'metric',
        'Weather route': [
          {
            date: NOW + HOUR,
            WeatherConditions: 'Mostly clear',
            daylight: 'day',
            parameters: { Temperature: -3, FeelsLike: -6 },
            latitude: 45.65,
            longitude: 25.6,
            warnings: [0, 7],
          },
          { date: NOW + 3 * HOUR, daylight: 'night', parameters: { Temperature: 2 } },
          { latitude: 44, longitude: 26, Error: 'No historical data' },
        ],
        warnings: [warning],
        info,
      }
    );

    expect(url).toBe(
      `${API_ENDPOINTS.WEATHER.ROUTE}?coords={45.65,25.6,${NOW + HOUR};44.43,26.1,${NOW + 3 * HOUR};44,26,1577836800}` +
        '&unit=metric&details=1&extended=1'
    );
    expect(result.locations).toEqual([
      {
        index: 0,
        coordinates: [25.6, 45.65],
        forecasts: [
          {
            time: '2026-12-09T14:30:00Z',
            conditions: 'Mostly clear',
            daylight: 'day',
            values: { Temperature: -3, FeelsLike: -6 },
          },
        ],
        warnings: [expect.objectContaining({ code: 'EUSI.E', area: 'Brașov' })],
      },
      {
        index: 1,
        coordinates: [26.1, 44.43],
        forecasts: [{ time: '2026-12-09T16:30:00Z', daylight: 'night', values: { Temperature: 2 } }],
        warnings: [],
      },
      { index: 2, coordinates: [26, 44], forecasts: [], error: 'No historical data' },
    ]);
  });

  it('tolerates an answer without warnings, unit or dates', async () => {
    const { result } = await weather(
      { forecast: 'route', locations: [{ ...BRASOV, time: '2026-12-09T14:30:00Z' }] },
      { 'Weather route': [{ parameters: { Temperature: 1 }, warnings: [0] }] }
    );
    expect(result.unit).toBe('metric');
    expect(result.locations[0]).toEqual({
      index: 0,
      coordinates: [25.6, 45.65],
      forecasts: [{ time: '', values: { Temperature: 1 } }],
      warnings: [],
    });

    const noRank = await weather(
      { locations: [BRASOV] },
      {
        CurrentWeather: [
          { CurrentParameters: { parameters: { warnings: [{ countyName: 'A' }, { countyName: 'B' }] } } },
        ],
      }
    );
    expect(noRank.result.locations[0].warnings).toEqual([{ area: 'A' }, { area: 'B' }]);

    const current = await weather({ locations: [BRASOV] }, { unit: 'nautical', CurrentWeather: [null] });
    expect(current.result.unit).toBe('nautical');
    expect(current.result.locations[0].forecasts).toEqual([{ time: '', values: {} }]);

    const daily = await weather({ forecast: 'daily', locations: [BRASOV] }, { 'Daily forecast': [{}] });
    expect(daily.result.locations[0].forecasts).toEqual([]);
  });

  it('resolves place names, and names the location that cannot be resolved', async () => {
    const byName = { location: { text: 'Vienna', target: 'cities', reference_location: { location_text: 'Austria' } } };
    const resolve = vi
      .spyOn(search, 'getCoordinateLocation')
      .mockResolvedValueOnce([25.6, 45.65])
      .mockResolvedValueOnce([16.3725, 48.2084]);
    const found = await weather({ locations: [BRASOV, byName] }, { CurrentWeather: [{}, {}] });
    expect(found.url).toContain('coords={45.65,25.6;48.2084,16.3725}');

    resolve.mockResolvedValueOnce([25.6, 45.65]).mockResolvedValueOnce({ error: 'No results', status_code: 404 });
    const failed = await getWeather(WeatherParametersSchema.parse({ locations: [BRASOV, byName] }));

    expect(failed).toEqual({ error: 'Unable to resolve location 1: No results', status_code: 404 });
    expect(found.fetchMock).toHaveBeenCalledTimes(1);
  });

  it('returns the API error, and rejects an answer without a point per location', async () => {
    const refused = await weather(
      { locations: [BRASOV] },
      { error: 'HTTP error: 400 Bad Request - Coordinates are wrong!', status_code: 400 }
    );
    expect(refused.result).toEqual({
      error: 'Weather API request failed: HTTP error: 400 Bad Request - Coordinates are wrong!',
      status_code: 400,
    });

    for (const answer of [{}, { CurrentWeather: 'none' }, { CurrentWeather: [{}, {}] }]) {
      const malformed = await weather({ locations: [BRASOV] }, answer);
      expect(malformed.result).toEqual({ error: 'Invalid response format from the Weather API', status_code: 502 });
    }
  });
});
