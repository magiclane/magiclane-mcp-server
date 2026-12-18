/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { EVParameters, VehicleSpec } from '../schemas/vehicle-parameters.js';

/**
 * The `vehicle` object of a Routing or Isochrones API request: the vehicle's own fields
 * with the EV block flattened onto it, under the API's own names.
 */
export type VehiclePayload = Omit<VehicleSpec, 'ev' | 'profile'> & Partial<EVParameters> & { profile?: string };

/**
 * Builds the `vehicle` object of a Routing or Isochrones API request.
 *
 * The EV fields of the input carry the API's own names, so the EV block is flattened
 * as it is: every field the user set reaches the API. Fields left unset stay
 * `undefined` and are dropped when the request is serialized.
 *
 * @param vehicle - The validated vehicle input (may be undefined)
 * @param profile - The sub-profile to send, when the tool resolves it from a shortcut
 * @param evFields - Only these EV fields are sent (the Isochrones API takes a subset); all by default
 * @returns The `vehicle` payload
 */
export function buildVehiclePayload(
  vehicle: (Omit<VehicleSpec, 'ev'> & { ev?: Partial<EVParameters> }) | undefined,
  profile: string | undefined = vehicle?.profile,
  evFields?: readonly string[]
): VehiclePayload {
  const { ev, profile: _profile, ...rest } = vehicle ?? {};
  const evPayload = evFields
    ? Object.fromEntries(Object.entries(ev ?? {}).filter(([key]) => evFields.includes(key)))
    : ev;
  return { profile, ...rest, ...evPayload } as VehiclePayload;
}
