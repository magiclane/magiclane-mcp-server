/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  WeatherAPICondition,
  WeatherAPIPoint,
  WeatherAPIResponse,
  WeatherAPIWarning,
  WeatherCondition,
  WeatherLocationResult,
  WeatherParameters,
  WeatherResponse,
  WeatherWarning,
} from '../schemas/weather-parameters.js';
import type { Coordinates } from '../schemas/waypoints-parameters.js';
import { createErrorResponse, fetchGetApiResponse, wrapError } from '../utils/requests.js';
import { isErrorResponse } from '../types/index.js';
import type { ErrorResponse } from '../types/index.js';
import { API_ENDPOINTS, WEATHER_DEFAULTS } from '../config/constants.js';
import { getCoordinateLocation } from './search.js';

type Forecast = WeatherParameters['forecast'];

/** Endpoint and the key of the list of points in its answer, per kind of forecast. */
const ENDPOINTS: Record<Forecast, { url: string; list: keyof WeatherAPIResponse }> = {
  current: { url: API_ENDPOINTS.WEATHER.CURRENT, list: 'CurrentWeather' },
  hourly: { url: API_ENDPOINTS.WEATHER.HOURLY, list: 'Hourly forecast' },
  daily: { url: API_ENDPOINTS.WEATHER.DAILY, list: 'Daily forecast' },
  route: { url: API_ENDPOINTS.WEATHER.ROUTE, list: 'Weather route' },
};

/** Units of the weather values as [metric, imperial_uk, imperial_us]; values without an entry have no unit. */
const TEMPERATURE = ['°C', '°C', '°F'];
const SPEED = ['km/h', 'mph', 'mph'];
const SNOW = ['cm', 'cm', 'in'];
const UNITS: Record<string, string[]> = {
  Temperature: TEMPERATURE,
  TemperatureHigh: TEMPERATURE,
  TemperatureLow: TEMPERATURE,
  FeelsLike: TEMPERATURE,
  FeelsLikeHigh: TEMPERATURE,
  FeelsLikeLow: TEMPERATURE,
  DewPoint: TEMPERATURE,
  Pressure: ['mbar', 'mbar', 'inHg'],
  WindSpeed: SPEED,
  WindGust: SPEED,
  WindDirection: ['°', '°', '°'],
  Visibility: ['km', 'mi', 'mi'],
  Precipitation: ['mm', 'mm', 'in'],
  Snowfall: SNOW,
  SnowDepth: SNOW,
  Humidity: ['%', '%', '%'],
};
const UNIT_SYSTEMS = ['metric', 'imperial_uk', 'imperial_us'];

/** Entries of `parameters` that are not weather values of the tool: returned apart, or not documented by the API. */
const NOT_VALUES = new Set(['Sunrise', 'Sunset', 'CAPE', 'UpdraftHelicity']);

const HOUR = 3600;
const DAY = 86400;

/** The part of an hourly or daily forecast to return: how many entries to ask for, and which to keep. */
interface ForecastWindow {
  /** Entries to request (`noHours` / `noDays`) */
  count: number;
  /** Unix seconds of the first entry to keep; undefined: from the first one */
  from?: number;
  /** Entries to keep */
  keep: number;
}

/**
 * Works out what to request for an hourly or daily forecast that starts at `start_time`.
 *
 * The forecast is always requested from now, long enough to reach the hours or days asked for,
 * and the entries before the start are dropped from the answer. The API's own `startingWith` is
 * not used: the hourly endpoint ignores it and the daily one does not return a fixed number of
 * days with it. The request is capped at what the API forecasts (240 hours, 10 days).
 *
 * @param parameters - The request
 * @param now - The current time in Unix seconds
 */
function forecastWindow(parameters: WeatherParameters, now: number): ForecastWindow {
  const daily = parameters.forecast === 'daily';
  const step = daily ? DAY : HOUR;
  const keep = daily ? parameters.days : parameters.hours;
  const max = daily ? WEATHER_DEFAULTS.MAX_DAYS : WEATHER_DEFAULTS.MAX_HOURS;
  const start = parameters.start_time ? toUnix(parameters.start_time) : now;
  if (start <= now) return { count: keep, keep };

  const from = Math.floor(start / step) * step;
  const skipped = Math.ceil((from - Math.floor(now / step) * step) / step);
  return { count: Math.min(max, keep + skipped), from, keep };
}

/** Unix seconds of an ISO 8601 date and time. */
const toUnix = (time: string): number => Math.floor(Date.parse(time) / 1000);

/** ISO 8601 UTC (to the second) of Unix seconds; undefined when the API gave no usable number. */
function toIso(seconds: unknown): string | undefined {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return undefined;
  return new Date(seconds * 1000).toISOString().replace('.000Z', 'Z');
}

/** A warning in the tool's shape, keeping only the fields that carry text or a rank. */
function toWarning(warning: WeatherAPIWarning): WeatherWarning {
  const mapped: WeatherWarning = {
    code: warning.translationString,
    level: warning.warningLevel,
    severity_rank: warning.warningSeverityRank,
    phenomenon: warning.warningPhenomenon,
    description: warning.warningDescription,
    start: warning.warningStartDate,
    end: warning.warningEndDate,
    area: warning.countyName,
  };
  return Object.fromEntries(Object.entries(mapped).filter(([, value]) => value !== undefined)) as WeatherWarning;
}

/** Warnings in the tool's shape, most severe first; undefined when there are none. */
function toWarnings(warnings: unknown): WeatherWarning[] | undefined {
  if (!Array.isArray(warnings)) return undefined;
  const mapped = warnings
    .filter((warning): warning is WeatherAPIWarning => !!warning && typeof warning === 'object')
    .map(toWarning)
    .sort((a, b) => (b.severity_rank ?? 0) - (a.severity_rank ?? 0));
  return mapped.length > 0 ? mapped : undefined;
}

/**
 * One condition of the answer in the tool's shape. The numeric parameters become `values`;
 * the sunrise and sunset the current weather keeps among them are returned by the caller.
 */
function toCondition(condition: WeatherAPICondition, daily: boolean): WeatherCondition {
  const values: Record<string, number> = {};
  for (const [name, value] of Object.entries(condition.parameters ?? {})) {
    if (typeof value === 'number' && !NOT_VALUES.has(name)) values[name] = value;
  }
  const time = toIso(condition.date) ?? '';
  return {
    time: daily ? time.slice(0, 10) : time,
    ...(condition.WeatherConditions && { conditions: condition.WeatherConditions }),
    ...(condition.daylight && { daylight: condition.daylight }),
    values,
  };
}

/**
 * Builds the query of a Weather API request. The points go in `coords` as `{lat,lon;...}`
 * (the route endpoint: `{lat,lon,timestamp;...}`), braces included, as the API expects them.
 */
function buildQuery(parameters: WeatherParameters, coordinates: Coordinates[], window: ForecastWindow): string {
  const { forecast } = parameters;
  const points = coordinates.map(([longitude, latitude], index) => {
    const time = parameters.locations[index].time;
    return forecast === 'route' && time ? `${latitude},${longitude},${toUnix(time)}` : `${latitude},${longitude}`;
  });

  const query = [`coords={${points.join(';')}}`, `unit=${parameters.unit}`];
  if (parameters.details) {
    query.push('details=1');
    if (forecast !== 'current') query.push('extended=1');
  }
  if (forecast === 'hourly') query.push(`noHours=${window.count}`);
  if (forecast === 'daily') query.push(`noDays=${window.count}`);
  if (parameters.language) query.push(`lang=${encodeURIComponent(parameters.language)}`);
  return query.join('&');
}

/** The weather of one requested location, from its point of the answer. */
function toLocationResult(
  forecast: Forecast,
  point: WeatherAPIPoint,
  index: number,
  coordinates: Coordinates,
  routeWarnings: WeatherAPIWarning[],
  window: ForecastWindow
): WeatherLocationResult {
  const result: WeatherLocationResult = { index, coordinates, forecasts: [] };
  const updatedAt = toIso(point.UpdateTime);
  if (updatedAt) result.updated_at = updatedAt;
  if (typeof point.Error === 'string') {
    result.error = point.Error;
    return result;
  }

  if (forecast === 'current') {
    const current = point.CurrentParameters ?? {};
    const sunrise = toIso(current.parameters?.Sunrise);
    const sunset = toIso(current.parameters?.Sunset);
    if (sunrise) result.sunrise = sunrise;
    if (sunset) result.sunset = sunset;
    result.forecasts = [toCondition(current, false)];
    // Always present, so that "no warnings" is told apart from "warnings not reported".
    result.warnings = toWarnings(current.parameters?.warnings) ?? [];
  } else if (forecast === 'route') {
    result.forecasts = [toCondition(point, false)];
    const indexes = Array.isArray(point.warnings) ? point.warnings : [];
    result.warnings = toWarnings(indexes.map((warningIndex) => routeWarnings[warningIndex])) ?? [];
  } else {
    const daily = forecast === 'daily';
    const conditions = (daily ? point.dailyWeatherParameters : point.hourlyWeatherParameters) ?? [];
    const from = window.from;
    result.forecasts = conditions
      .filter((condition) => from === undefined || (typeof condition.date === 'number' && condition.date >= from))
      .slice(0, window.keep)
      .map((condition) => toCondition(condition, daily));
  }
  return result;
}

/**
 * Gets the current weather, an hourly or daily forecast, or the weather along a route.
 *
 * Locations given as place names are resolved to coordinates first (concurrently), then one
 * Weather API request answers all of them. A forecast that starts later than now is requested
 * from now and cut to the hours or days asked for (see {@link forecastWindow}). The answer is reshaped the same way for the four
 * kinds of forecast: per location a list of conditions with their values, times as ISO 8601
 * instead of Unix seconds, the weather warnings resolved per location, and the unit of each
 * value that occurs.
 *
 * @param {WeatherParameters} parameters - The locations, the kind of forecast and its options
 * @returns {Promise<WeatherResponse | ErrorResponse>} The weather per location, or an error
 */
export async function getWeather(parameters: WeatherParameters): Promise<WeatherResponse | ErrorResponse> {
  const resolved = await Promise.all(parameters.locations.map((location) => getCoordinateLocation(location)));
  const failedIndex = resolved.findIndex(isErrorResponse);
  if (failedIndex !== -1) {
    return wrapError(`Unable to resolve location ${failedIndex}`, resolved[failedIndex] as ErrorResponse);
  }
  const coordinates = resolved as Coordinates[];

  const { forecast } = parameters;
  const endpoint = ENDPOINTS[forecast];
  const window = forecastWindow(parameters, Math.floor(Date.now() / 1000));
  const query = buildQuery(parameters, coordinates, window);
  const answer = await fetchGetApiResponse<WeatherAPIResponse>(`${endpoint.url}?${query}`);
  if (isErrorResponse(answer)) {
    return wrapError('Weather API request failed', answer);
  }

  const points = answer[endpoint.list];
  if (!Array.isArray(points) || points.length !== coordinates.length) {
    return createErrorResponse('Invalid response format from the Weather API', 502);
  }

  const routeWarnings = Array.isArray(answer.warnings) ? answer.warnings : [];
  const locations = (points as WeatherAPIPoint[]).map((point, index) =>
    toLocationResult(forecast, point ?? {}, index, coordinates[index], routeWarnings, window)
  );

  const unit = typeof answer.unit === 'string' ? answer.unit : parameters.unit;
  const system = Math.max(UNIT_SYSTEMS.indexOf(unit), 0);
  const units: Record<string, string> = {};
  for (const location of locations) {
    for (const condition of location.forecasts) {
      for (const name of Object.keys(condition.values)) {
        if (UNITS[name]) units[name] = UNITS[name][system];
      }
    }
  }

  const copyrights = answer.info?.copyrights;
  return {
    forecast,
    unit,
    units,
    locations,
    ...(answer.Translations && { translations: answer.Translations }),
    ...(Array.isArray(copyrights) && copyrights.length > 0 && { copyrights }),
  };
}
