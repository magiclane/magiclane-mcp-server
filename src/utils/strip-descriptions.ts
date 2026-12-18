/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ZodType } from 'zod';

/** The parts of a zod 4 schema instance this module relies on. */
interface ZodInstance {
  _zod: { def: Record<string, unknown> };
  clone(def?: Record<string, unknown>): ZodInstance;
}

/** True for a zod 4 schema (checks also carry `_zod`, but no `def.type` and no `clone`). */
const isSchema = (value: unknown): value is ZodInstance =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as ZodInstance)._zod?.def?.type === 'string' &&
  typeof (value as ZodInstance).clone === 'function';

/**
 * Returns a copy of a zod schema that validates exactly like it but carries no descriptions,
 * at any depth.
 *
 * Used where a tool embeds another tool's full parameter schema (the map tools take the routing,
 * isochrone, round-trip, search and geofence parameters): the field descriptions are already in
 * the standalone tool's definition, and repeating them roughly doubles what every client loads
 * from `tools/list`.
 *
 * How: zod keeps a description in a registry keyed by the schema instance, so each schema in the
 * tree is cloned with a new definition. Such a clone is a new instance with no registry entry and
 * no parent to inherit one from. Everything that validates (types, checks, refinements, defaults,
 * transforms) lives in the definition and is kept. The original schemas are not changed.
 *
 * @param schema - Any zod 4 schema
 * @returns The description-free copy, typed as the original
 */
export function stripDescriptions<T extends ZodType>(schema: T): T {
  return strip(schema as unknown as ZodInstance, new Map()) as unknown as T;
}

function strip(schema: ZodInstance, seen: Map<ZodInstance, ZodInstance>): ZodInstance {
  // A schema used in several places is copied once, so the copies stay shared too.
  const done = seen.get(schema);
  if (done) return done;

  // The definition is complete before the clone is made: zod sets a schema up from its
  // definition when it is constructed. (The tool schemas have no recursive `z.lazy` parts.)
  const def: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(schema._zod.def)) {
    if (key === 'checks') {
      def[key] = value; // check objects, not schemas: kept as they are
    } else if (isSchema(value)) {
      def[key] = strip(value, seen);
    } else if (Array.isArray(value) && value.length > 0 && value.every(isSchema)) {
      def[key] = value.map((item) => strip(item, seen)); // union options, tuple items
    } else if (key === 'shape') {
      // An object's fields: every value is a schema.
      def[key] = Object.fromEntries(
        Object.entries(value as Record<string, ZodInstance>).map(([name, field]) => [name, strip(field, seen)])
      );
    } else {
      def[key] = value;
    }
  }
  const copy = schema.clone(def);
  seen.set(schema, copy);
  return copy;
}
