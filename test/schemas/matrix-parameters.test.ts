/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { MatrixParametersSchema, MatrixResponseSchema } from '../../src/schemas/matrix-parameters.js';

const at = (longitude: number, latitude: number) => ({ coordinates: { longitude, latitude } });

describe('MatrixParametersSchema', () => {
  it('accepts two waypoints and defaults to car', () => {
    const result = MatrixParametersSchema.safeParse({ waypoints: [at(4.3517, 50.8503), at(4.4025, 51.2194)] });

    expect(result.success).toBe(true);
    expect(result.data?.transport).toBe('car');
    expect(result.data).not.toHaveProperty('profile');
  });

  it('accepts place names and a bike profile', () => {
    const result = MatrixParametersSchema.safeParse({
      transport: 'bike',
      profile: 'mountain',
      waypoints: [
        at(4.3517, 50.8503),
        { location: { text: 'Antwerp', target: 'cities', reference_location: { location_text: 'Belgium' } } },
      ],
    });

    expect(result.success).toBe(true);
  });

  it.each([
    ['one waypoint', { waypoints: [at(4.35, 50.85)] }],
    ['more than 25 waypoints', { waypoints: Array.from({ length: 26 }, (_, i) => at(4 + i / 100, 50)) }],
    ['public transport', { transport: 'public', waypoints: [at(4.35, 50.85), at(4.4, 51.2)] }],
    ['an e-bike profile', { transport: 'bike', profile: 'city_pedelec', waypoints: [at(4.35, 50.85), at(4.4, 51.2)] }],
    ['no waypoints', {}],
  ])('rejects %s', (_name, input) => {
    expect(MatrixParametersSchema.safeParse(input).success).toBe(false);
  });
});

describe('MatrixResponseSchema', () => {
  it('accepts matrices with unreachable (null) pairs', () => {
    const matrix = {
      waypoints: [
        { index: 0, coordinates: [4.3517, 50.8503] },
        { index: 1, coordinates: [-157.8583, 21.3069] },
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

    expect(MatrixResponseSchema.parse(matrix)).toEqual(matrix);
  });
});
