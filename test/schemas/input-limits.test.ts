/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { INPUT_LIMITS } from '../../src/config/constants.js';
import { InteractiveMapParametersSchema } from '../../src/schemas/interactive-map-parameters.js';
import { RoutingParametersSchema } from '../../src/schemas/routing-parameters.js';
import { IsochroneParametersSchema } from '../../src/schemas/isochrone-parameters.js';
import {
  CheckPointsInGeofencesSchema,
  CreateGeofenceParametersSchema,
  DeleteGeofenceParametersSchema,
} from '../../src/schemas/geofence-parameters.js';
import { ReverseGeocodeParametersSchema } from '../../src/schemas/reverse-geocode-parameters.js';

/** n copies of a value */
const times = <T>(n: number, value: T): T[] => Array.from({ length: n }, () => value);

const here = { coordinates: { longitude: 25.6, latitude: 45.65 } };
const overlay = { display_type: 'location', parameters: { referenceLocation: here } };
const stop = { type: 'coordinates', waypoint: { coordinates: { longitude: 25.5, latitude: 45.6 } } };
const polygonGeofence = {
  geojson_type: 'polygon',
  geojson_area: {
    polygon: [
      [25.5, 45.6],
      [25.6, 45.6],
      [25.6, 45.7],
    ],
  },
};

describe('Input array limits (one call cannot fan out without bound)', () => {
  // Each case: the schema, a valid input with `n` entries in the limited array, and the limit.
  const cases: [string, { safeParse(v: unknown): { success: boolean } }, (n: number) => unknown, number][] = [
    [
      'interactive_map overlays',
      InteractiveMapParametersSchema,
      (n) => ({ overlayParameters: times(n, overlay) }),
      INPUT_LIMITS.MAX_OVERLAYS,
    ],
    [
      'route intermediate stops',
      RoutingParametersSchema,
      (n) => ({ origin: here, destination: here, intermediate_waypoints: times(n, stop) }),
      INPUT_LIMITS.MAX_INTERMEDIATE_WAYPOINTS,
    ],
    [
      'isochrone ranges',
      IsochroneParametersSchema,
      (n) => ({ departure: here, ranges: times(n, 600) }),
      INPUT_LIMITS.MAX_ISOCHRONE_RANGES,
    ],
    [
      'geofences created at once',
      CreateGeofenceParametersSchema,
      (n) => ({ geofences: times(n, polygonGeofence) }),
      INPUT_LIMITS.MAX_GEOFENCES_PER_CALL,
    ],
    [
      'geofence IDs',
      DeleteGeofenceParametersSchema,
      (n) => ({ geofence_ids: times(n, 'g') }),
      INPUT_LIMITS.MAX_GEOFENCE_IDS,
    ],
    [
      'checked points',
      CheckPointsInGeofencesSchema,
      (n) => ({ geofence_ids: ['g'], points: times(n, here) }),
      INPUT_LIMITS.MAX_CHECK_POINTS,
    ],
    [
      'reverse-geocode path points',
      ReverseGeocodeParametersSchema,
      (n) => ({ along: { coordinates: times(n, [25.6, 45.65]), radius: 100 } }),
      INPUT_LIMITS.MAX_SHAPE_POINTS,
    ],
  ];

  it.each(cases)('%s: accepts the limit and refuses one more', (_name, schema, input, limit) => {
    expect(schema.safeParse(input(limit)).success).toBe(true);
    expect(schema.safeParse(input(limit + 1)).success).toBe(false);
  });
});
