/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js';
import { BaseTool } from './base-tool.js';
import type { WeatherParameters } from '../schemas/weather-parameters.js';
import { WeatherParametersSchema, WeatherResponseSchema } from '../schemas/weather-parameters.js';
import { getWeather } from '../services/weather.js';
import { isErrorResponse } from '../types/index.js';

/**
 * Weather tool - current weather, hourly and daily forecasts and the weather along a route
 */
export class WeatherTool extends BaseTool<typeof WeatherParametersSchema, typeof WeatherResponseSchema> {
  readonly name = 'weather';

  readonly description =
    'Get the weather for 1 to 20 locations: the weather now (forecast="current", with sunrise, sunset and the ' +
    'official weather warnings), an hourly forecast up to 240 hours ("hourly"), a daily forecast up to 10 days ' +
    '("daily"), or the weather along a route at the time each point is reached ("route", with warnings). ' +
    'Accepts coordinates or place/address names. Each location returns `forecasts`, a list of entries with the ' +
    'weather condition as text (e.g. "Light snow") and `values` such as Temperature, FeelsLike, WindSpeed, ' +
    'Humidity, Precipitation and SnowDepth; `units` names the unit of each value and times are ISO 8601 UTC. ' +
    'For the weather on a drive, plan the route with the `route_planner` tool first, then pass a few of its points with ' +
    'their arrival times as forecast="route". Past weather is not available.';

  readonly annotations = {
    title: 'Weather',
    readOnlyHint: true,
    openWorldHint: true,
  };

  constructor() {
    super({ inputSchema: WeatherParametersSchema, outputSchema: WeatherResponseSchema });
  }

  async run(
    rawInput: unknown,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    _extra?: RequestHandlerExtra<any, any>
  ): Promise<CallToolResult> {
    const input = rawInput as WeatherParameters;
    this.log('info', `Executing ${this.name}`);
    const weather = await getWeather(input);
    if (isErrorResponse(weather)) return this.errorResponse(weather);
    return this.structuredResponse(weather);
  }
}
