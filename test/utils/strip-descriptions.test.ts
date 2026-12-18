/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { stripDescriptions } from '../../src/utils/strip-descriptions.js';
import { RoutingParametersSchema } from '../../src/schemas/routing-parameters.js';
import { IsochroneParametersSchema } from '../../src/schemas/isochrone-parameters.js';
import { RoundTripParametersSchema } from '../../src/schemas/round-trip-parameters.js';
import { SearchParametersSchema } from '../../src/schemas/search-parameters.js';
import { GetGeofencesParametersSchema } from '../../src/schemas/geofence-parameters.js';

const descriptions = (schema: z.ZodType): number =>
  (JSON.stringify(z.toJSONSchema(schema, { io: 'input' })).match(/"description"/g) ?? []).length;

const here = { coordinates: { longitude: 25.6, latitude: 45.65 } };
const byText = { location: { text: 'Brasov', target: 'cities', reference_location: {} } };

// For each embedded tool schema: inputs that pass (defaults filled in) and inputs that fail
// (a refinement, a range check, a missing field, an enum), which must behave identically.
const cases: [string, z.ZodType, unknown[]][] = [
  [
    'routing',
    RoutingParametersSchema,
    [
      { origin: here, destination: byText },
      { origin: here, destination: here, transport: 'bicycle', avoid: ['toll'] },
      { origin: {}, destination: here },
      { origin: here, destination: here, transport: 'rocket' },
      { origin: { coordinates: { longitude: 500, latitude: 0 } }, destination: here },
    ],
  ],
  [
    'isochrone',
    IsochroneParametersSchema,
    [
      { departure: here, ranges: [600, 1200] },
      { departure: here, ranges: [-1] },
    ],
  ],
  ['round trip', RoundTripParametersSchema, [{ departure: here, range: 5000 }, { departure: here }]],
  [
    'search',
    SearchParametersSchema,
    [
      { text: 'pizza', target: 'pois', reference_location: here },
      { text: '', target: 'cities', reference_location: {} },
    ],
  ],
  ['geofence read', GetGeofencesParametersSchema, [{ geofence_ids: ['g1'] }, { geofence_ids: [] }]],
];

describe('stripDescriptions', () => {
  it.each(cases)('%s: no description is left, at any depth', (_name, schema) => {
    expect(descriptions(schema)).toBeGreaterThan(0);
    expect(descriptions(stripDescriptions(schema))).toBe(0);
  });

  it.each(cases)(
    '%s: validates exactly like the original (results, defaults, error paths)',
    (_name, schema, inputs) => {
      const stripped = stripDescriptions(schema);
      for (const input of inputs) {
        expect(JSON.stringify(stripped.safeParse(input))).toBe(JSON.stringify(schema.safeParse(input)));
      }
    }
  );

  it('leaves the original schema and its descriptions as they were', () => {
    const before = JSON.stringify(z.toJSONSchema(RoutingParametersSchema, { io: 'input' }));
    stripDescriptions(RoutingParametersSchema);
    expect(JSON.stringify(z.toJSONSchema(RoutingParametersSchema, { io: 'input' }))).toBe(before);
  });

  it('copies a schema used in several places once, so the copies stay shared', () => {
    const point = z.object({ x: z.number().describe('x') }).describe('point');
    const stripped = stripDescriptions(
      z.object({ a: point, b: point, list: z.array(point).min(1), either: z.union([point, z.string().describe('s')]) })
    );
    const shape = stripped.shape as Record<string, z.ZodType>;
    expect(shape.a).toBe(shape.b);
    expect(shape.a).not.toBe(point);
    expect(stripped.safeParse({ a: { x: 1 }, b: { x: 2 }, list: [], either: 's' }).success).toBe(false);
    expect(stripped.safeParse({ a: { x: 1 }, b: { x: 2 }, list: [{ x: 3 }], either: { x: 4 } }).success).toBe(true);
    expect(descriptions(stripped)).toBe(0);
  });
});
