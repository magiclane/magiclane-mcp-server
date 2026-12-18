/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { getDistanceMatrix } from '../../src/services/matrix.js';
import { MatrixParametersSchema } from '../../src/schemas/matrix-parameters.js';
import { API_ENDPOINTS } from '../../src/config/constants.js';
import * as requests from '../../src/utils/requests.js';
import * as search from '../../src/services/search.js';

const at = (longitude: number, latitude: number) => ({ coordinates: { longitude, latitude } });
const BRUSSELS = at(4.3517, 50.8503);
const ANTWERP = at(4.4025, 51.2194);
const answer = {
  info: { copyrights: ['MagicLane'] },
  distances: [
    [0, 55393],
    [44793, 0],
  ],
  durations: [
    [0, 2690],
    [2605, 0],
  ],
};

describe('getDistanceMatrix', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('sends the waypoints as [longitude, latitude] and returns both matrices', async () => {
    const fetchMock = vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(answer as any);

    const result = await getDistanceMatrix(MatrixParametersSchema.parse({ waypoints: [BRUSSELS, ANTWERP] }));

    expect(fetchMock).toHaveBeenCalledWith(API_ENDPOINTS.MATRIX, {
      transport: 'car',
      waypoints: [
        [4.3517, 50.8503],
        [4.4025, 51.2194],
      ],
    });
    expect(result).toEqual({
      waypoints: [
        { index: 0, coordinates: [4.3517, 50.8503] },
        { index: 1, coordinates: [4.4025, 51.2194] },
      ],
      distances: answer.distances,
      durations: answer.durations,
    });
  });

  it('sends the profile for bike transport only', async () => {
    const fetchMock = vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(answer as any);
    const waypoints = [BRUSSELS, ANTWERP];

    await getDistanceMatrix(MatrixParametersSchema.parse({ waypoints, transport: 'bike', profile: 'mountain' }));
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ transport: 'bike', profile: 'mountain' });

    await getDistanceMatrix(MatrixParametersSchema.parse({ waypoints, transport: 'bike' }));
    expect(fetchMock.mock.calls[1][1]).not.toHaveProperty('profile');

    await getDistanceMatrix(MatrixParametersSchema.parse({ waypoints, transport: 'truck', profile: 'road' }));
    expect(fetchMock.mock.calls[2][1]).toEqual({ transport: 'truck', waypoints: expect.any(Array) });
  });

  it('resolves place names, and names the waypoint that cannot be resolved', async () => {
    const byName = {
      location: { text: 'Antwerp', target: 'cities', reference_location: { location_text: 'Belgium' } },
    };
    const resolve = vi
      .spyOn(search, 'getCoordinateLocation')
      .mockResolvedValueOnce([4.3517, 50.8503])
      .mockResolvedValueOnce([4.4025, 51.2194]);
    const fetchMock = vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(answer as any);

    await getDistanceMatrix(MatrixParametersSchema.parse({ waypoints: [BRUSSELS, byName] }));
    expect((fetchMock.mock.calls[0][1] as any).waypoints[1]).toEqual([4.4025, 51.2194]);

    resolve.mockResolvedValueOnce([4.3517, 50.8503]).mockResolvedValueOnce({ error: 'No results', status_code: 404 });
    const failed = await getDistanceMatrix(MatrixParametersSchema.parse({ waypoints: [BRUSSELS, byName] }));

    expect(failed).toEqual({ error: 'Unable to resolve waypoint 1: No results', status_code: 404 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('passes on an API error with its reason', async () => {
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue({
      error: 'HTTP error: 422 Unprocessable Entity - Waypoint at index 1 could not be matched to the road network',
      status_code: 422,
    } as any);

    const result = await getDistanceMatrix(MatrixParametersSchema.parse({ waypoints: [BRUSSELS, ANTWERP] }));

    expect(result).toMatchObject({ status_code: 422 });
    expect((result as any).error).toContain('Matrix API request failed');
    expect((result as any).error).toContain('could not be matched');
  });

  it.each([
    ['no matrices', {}],
    ['a matrix of the wrong size', { distances: [[0]], durations: [[0]] }],
    ['rows that are not arrays', { distances: [0, 1], durations: [0, 1] }],
    ['only one matrix', { distances: answer.distances }],
  ])('reports an answer with %s as invalid', async (_name, body) => {
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(body as any);

    const result = await getDistanceMatrix(MatrixParametersSchema.parse({ waypoints: [BRUSSELS, ANTWERP] }));

    expect(result).toEqual({ error: 'Invalid response format from the Matrix API', status_code: 502 });
  });
});
