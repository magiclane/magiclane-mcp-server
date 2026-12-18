/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { CoordinatesSchema, WaypointLocationSchema } from './waypoints-parameters.js';
import { INPUT_LIMITS, WEATHER_DEFAULTS } from '../config/constants.js';

/** What the weather tool returns: one endpoint of the Weather API each. */
export const WeatherForecast = z.enum(['current', 'hourly', 'daily', 'route']);

/** Unit systems of the Weather API. */
export const WeatherUnit = z.enum(['metric', 'imperial_uk', 'imperial_us']);

/** A date and time with its UTC offset, e.g. 2026-12-10T15:00:00Z or 2026-12-10T17:00:00+02:00. */
const TimeSchema = z.iso.datetime({ offset: true });

/** One location of a weather request: a waypoint, with the arrival time for the weather along a route. */
const WeatherLocationSchema = z
  .object({
    ...WaypointLocationSchema.shape,
    time: TimeSchema.optional().describe(
      'forecast="route" only (required there): when this location is reached, as ISO 8601 with a UTC offset ' +
        '(e.g. "2026-12-10T15:00:00Z"). Must not lie more than 30 minutes in the past.'
    ),
  })
  .refine((data) => data.coordinates !== undefined || data.location !== undefined, {
    error: "Either 'coordinates' or 'location' must be provided",
    path: ['coordinates', 'location'],
  });

/**
 * Input of the weather tool: where, which forecast, and how much of it.
 */
export const WeatherParametersSchema = z
  .object({
    forecast: WeatherForecast.default(WEATHER_DEFAULTS.FORECAST).describe(
      'Which weather to return. Exactly one of: "current" (default; the weather now, with sunrise, sunset and ' +
        'the official weather warnings), "hourly" (one entry per hour, see `hours`), "daily" (one entry per day, ' +
        'see `days`), "route" (the weather at each location at the `time` it is reached, with warnings).'
    ),

    locations: z
      .array(WeatherLocationSchema)
      .min(1, 'At least one location is required')
      .max(INPUT_LIMITS.MAX_WEATHER_LOCATIONS)
      .describe(
        'The places to get the weather for, 1 to 20. Each uses `coordinates` (preferred) or `location` to resolve ' +
          'a place name or address. For forecast="route" give the points along the route in travel order, each ' +
          'with its `time`.'
      ),

    hours: z
      .number()
      .int()
      .min(1)
      .max(WEATHER_DEFAULTS.MAX_HOURS)
      .default(WEATHER_DEFAULTS.HOURS)
      .describe('forecast="hourly" only: number of hours to return, 1 to 240. Default 24.'),

    days: z
      .number()
      .int()
      .min(1)
      .max(WEATHER_DEFAULTS.MAX_DAYS)
      .default(WEATHER_DEFAULTS.DAYS)
      .describe('forecast="daily" only: number of days to return, 1 to 10. Default 7.'),

    start_time: TimeSchema.optional().describe(
      'forecast="hourly" or "daily" only: the first hour or day to return, as ISO 8601 with a UTC offset ' +
        '(e.g. "2026-12-10T15:00:00Z"); `hours` / `days` count from it. Default: now. The forecast ends 240 hours ' +
        '(10 days) from now, so a later start returns fewer entries.'
    ),

    unit: WeatherUnit.default(WEATHER_DEFAULTS.UNIT).describe(
      'Unit system. Exactly one of: "metric" (default; °C, km/h, mm, cm, km, mbar), "imperial_uk" (°C, mph, mi), ' +
        '"imperial_us" (°F, mph, in, mi, inHg). The result names the unit of each value in `units`.'
    ),

    details: z
      .boolean()
      .default(true)
      .describe(
        'true (default): every weather value (feels-like temperature, wind, humidity, pressure, UV index, ' +
          'precipitation, snow, ...). false: only the temperature and the weather condition.'
      ),

    language: z
      .string()
      .min(2)
      .max(20)
      .regex(/^[A-Za-z]{2,3}([-_][A-Za-z0-9]{2,4})?$/, 'Use a language code such as "de", "en-US" or "ron"')
      .optional()
      .describe(
        'Language code (e.g. "de", "fr", "en-US", "ron") to also get the weather conditions and value names ' +
          'translated, in `translations`. The values themselves do not change.'
      ),
  })
  .refine((data) => data.forecast !== 'route' || data.locations.every((location) => location.time !== undefined), {
    error: 'forecast="route" needs a `time` on every location',
    path: ['locations'],
  });

/** An official weather warning that applies at a location. Every field is optional: services differ. */
export const WeatherWarningSchema = z.object({
  code: z.string().optional().describe('Encoded hazard and severity, <HAZARD>.<SEVERITY> (e.g. "EUSI.E")'),
  level: z.string().optional().describe('Severity as the issuing service names it (e.g. "yellow", "Severe")'),
  severity_rank: z
    .number()
    .optional()
    .describe('Severity x 100 + hazard class, to sort warnings of different services; higher is more severe'),
  phenomenon: z.string().optional().describe('What the warning is about, in the language of the issuing service'),
  description: z.string().optional().describe('Text of the warning, in the language of the issuing service'),
  start: z.string().optional().describe('Start of the warning, ISO 8601 UTC; it can lie in the future'),
  end: z.string().optional().describe('End of the warning, ISO 8601 UTC'),
  area: z.string().optional().describe('Name of the area the warning was issued for'),
});

/** The weather at one moment (current, one hour, one route point) or over one day. */
export const WeatherConditionSchema = z.object({
  time: z
    .string()
    .describe(
      'Current and route: the moment of the weather; hourly: the forecast hour (ISO 8601 UTC). ' +
        'Daily: the local calendar day as YYYY-MM-DD.'
    ),
  conditions: z.string().optional().describe('The weather condition in English, e.g. "Light snow"'),
  daylight: z.string().optional().describe('"day" or "night" at that moment (not for daily forecasts)'),
  values: z
    .record(z.string(), z.number())
    .describe(
      'The weather values by name, in the units given in `units`: Temperature, FeelsLike, TemperatureHigh/Low, ' +
        'FeelsLikeHigh/Low, DewPoint, Pressure, Humidity, UV, Visibility, AirQuality, WindSpeed, WindGust, ' +
        'WindDirection (degrees the wind comes FROM, clockwise from north), WindDirectionVariable (1: no steady ' +
        'direction that day), Precipitation, Snowfall, SnowDepth. A value that is not available is left out.'
    ),
});

/** The weather of one requested location. */
export const WeatherLocationResultSchema = z.object({
  index: z.number().describe('Position of this location in the request'),
  coordinates: CoordinatesSchema.describe('The location as [longitude, latitude]'),
  updated_at: z.string().optional().describe('Time of the forecast run the values come from, ISO 8601 UTC'),
  sunrise: z.string().optional().describe("Today's sunrise, ISO 8601 UTC (current weather only)"),
  sunset: z.string().optional().describe("Today's sunset, ISO 8601 UTC (current weather only)"),
  forecasts: z
    .array(WeatherConditionSchema)
    .describe('Current and route: one entry. Hourly: one per hour. Daily: one per day. Empty when `error` is set'),
  warnings: z
    .array(WeatherWarningSchema)
    .optional()
    .describe(
      'Official weather warnings at this location, most severe first. Always present for current and route ' +
        'weather: an empty list means no warning is in force; absent for hourly and daily forecasts. Current ' +
        'weather also lists warnings that start later: check `start`'
    ),
  error: z.string().optional().describe('Why this location has no weather (e.g. a route time in the past)'),
});

/**
 * Output of the weather tool.
 */
export const WeatherResponseSchema = z.object({
  forecast: WeatherForecast.describe('The kind of weather returned'),
  unit: z.string().describe('Unit system of the values: metric, imperial_uk or imperial_us'),
  units: z.record(z.string(), z.string()).describe('Unit of each value name that occurs in the result, e.g. °C'),
  locations: z.array(WeatherLocationResultSchema).describe('One entry per requested location, in request order'),
  translations: z
    .record(z.string(), z.string())
    .optional()
    .describe('Only with `language`: translated weather conditions (by English text) and value names'),
  copyrights: z.array(z.string()).optional().describe('Data attribution to show with the weather'),
});

export type WeatherParameters = z.infer<typeof WeatherParametersSchema>;
export type WeatherWarning = z.infer<typeof WeatherWarningSchema>;
export type WeatherCondition = z.infer<typeof WeatherConditionSchema>;
export type WeatherLocationResult = z.infer<typeof WeatherLocationResultSchema>;
export type WeatherResponse = z.infer<typeof WeatherResponseSchema>;

/** A weather warning as the Weather API returns it. */
export interface WeatherAPIWarning {
  translationString?: string;
  warningLevel?: string;
  warningSeverityRank?: number;
  warningPhenomenon?: string;
  warningDescription?: string;
  warningStartDate?: string;
  warningEndDate?: string;
  countyName?: string;
}

/** Weather at one moment as the Weather API returns it; `parameters` mixes numbers with the warnings. */
export interface WeatherAPICondition {
  date?: number;
  WeatherConditions?: string;
  daylight?: string;
  parameters?: Record<string, unknown>;
}

/** One point of a Weather API answer: a forecast point, or (route) a condition with its position. */
export interface WeatherAPIPoint extends WeatherAPICondition {
  latitude?: number;
  longitude?: number;
  UpdateTime?: number;
  CurrentParameters?: WeatherAPICondition;
  hourlyWeatherParameters?: WeatherAPICondition[];
  dailyWeatherParameters?: WeatherAPICondition[];
  /** Route points: indexes into the top-level warnings */
  warnings?: number[];
  Error?: string;
}

/** The Weather API answer; the list of points is under a key that depends on the endpoint. */
export interface WeatherAPIResponse {
  unit?: string;
  CurrentWeather?: WeatherAPIPoint[];
  'Hourly forecast'?: WeatherAPIPoint[];
  'Daily forecast'?: WeatherAPIPoint[];
  'Weather route'?: WeatherAPIPoint[];
  warnings?: WeatherAPIWarning[];
  Translations?: Record<string, string>;
  info?: { copyrights?: string[] };
}
