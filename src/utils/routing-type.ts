/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { z } from 'zod';
import type { ProfilePreference } from '../types/enums.js';
import { RoutingType, TransportType } from '../types/enums.js';
import { ROUTING_DEFAULTS } from '../config/constants.js';
import type { IsochroneParameters } from '../schemas/isochrone-parameters.js';

/** Transport modes driven by a motor vehicle (car or truck). */
const MOTOR_TRANSPORTS: ReadonlySet<string> = new Set([
  TransportType.enum.car,
  TransportType.enum.lorry,
  TransportType.enum.truck,
]);

/**
 * Returns true when the given profile selects an eBike (pedelec/spedelec).
 * Used to validate that `type="economic"` is paired with an eBike profile.
 */
function isEBikeProfile(profile: z.infer<typeof ProfilePreference> | string | undefined): boolean {
  if (!profile) return false;
  return profile.endsWith('_pedelec') || profile.endsWith('_spedelec');
}

/**
 * Sanitizes an incoming `type` value against the chosen `transport` (and, for
 * bike, the chosen vehicle sub-profile).
 *
 * Rather than rejecting the request, this helper coerces the offending `type`
 * back to the default (`fastest` per ROUTING_DEFAULTS.TYPE) and logs a warning
 * so the caller can see what happened. This keeps the user's request usable
 * while staying within engine constraints.
 *
 * @param type      The user-provided routing type.
 * @param transport The user-provided transport mode.
 * @param profile   Optional vehicle sub-profile (from `parameters.vehicle?.profile`
 *                  or, for round-trip, the top-level `profile`).
 * @param electricEnergy True for an isochrone of an electric car or truck with a known
 *                  battery (`fuel="electric"` and `batt_capacity`): the Isochrones API
 *                  then accepts `type="economic"` (ranges in Wh). Routes never do.
 * @returns The validated `type` — unchanged when the combination is legal, or
 *          `ROUTING_DEFAULTS.TYPE` (= "fastest") when it must be downgraded.
 */
export function sanitizeRoutingType(
  type: z.infer<typeof RoutingType>,
  transport: z.infer<typeof TransportType>,
  profile?: z.infer<typeof ProfilePreference> | string,
  electricEnergy = false
): z.infer<typeof RoutingType> {
  const fallback = ROUTING_DEFAULTS.TYPE as z.infer<typeof RoutingType>;

  if (type === RoutingType.enum.economic) {
    if (transport === TransportType.enum.bike && isEBikeProfile(profile)) {
      return type;
    }
    if (electricEnergy && MOTOR_TRANSPORTS.has(transport)) {
      return type;
    }
    return fallback;
  }

  if (
    type === RoutingType.enum.scenic &&
    (transport === TransportType.enum.bike ||
      transport === TransportType.enum.pedestrian ||
      transport === TransportType.enum.public)
  ) {
    return fallback;
  }

  return type;
}

/**
 * Returns the `type` sent to the Isochrones API for these parameters.
 *
 * `economic` is kept for an e-bike profile, and for an electric car or truck with a
 * known battery (`vehicle.fuel="electric"` and `vehicle.ev.batt_capacity`), whose
 * ranges are then watt-hours of battery energy; other invalid combinations fall back
 * to `fastest` (see {@link sanitizeRoutingType}).
 *
 * @param {IsochroneParameters} parameters - User-provided isochrone parameters
 * @returns {string} The route type to send
 */
export function isochroneRoutingType(parameters: IsochroneParameters): IsochroneParameters['type'] {
  const v = parameters.vehicle;
  const electricEnergy = v?.fuel === 'electric' && v.ev?.batt_capacity !== undefined;
  return sanitizeRoutingType(parameters.type, parameters.transport, v?.profile ?? parameters.profile, electricEnergy);
}

/**
 * Says in plain words that a route was calculated with another `type` than the one asked
 * for, so the caller is not left believing that e.g. a "scenic" bike route was scenic.
 *
 * @param asked - The `type` of the request
 * @param used - The `type` sent to the API (see {@link sanitizeRoutingType})
 * @param transport - The transport mode of the request
 * @returns The note, or undefined when the type was used as asked
 */
export function routingTypeNote(
  asked: z.infer<typeof RoutingType>,
  used: z.infer<typeof RoutingType>,
  transport: z.infer<typeof TransportType>
): string | undefined {
  if (asked === used) return undefined;
  return `type "${asked}" is not available for transport "${transport}": the route was calculated as "${used}"`;
}
