/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { z } from 'zod';
import type { ProfilePreference } from '../types/enums.js';
import { RoutingType, TransportType } from '../types/enums.js';
import { ROUTING_DEFAULTS } from '../config/constants.js';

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
 * @returns The validated `type` — unchanged when the combination is legal, or
 *          `ROUTING_DEFAULTS.TYPE` (= "fastest") when it must be downgraded.
 */
export function sanitizeRoutingType(
  type: z.infer<typeof RoutingType>,
  transport: z.infer<typeof TransportType>,
  profile?: z.infer<typeof ProfilePreference> | string
): z.infer<typeof RoutingType> {
  const fallback = ROUTING_DEFAULTS.TYPE as z.infer<typeof RoutingType>;

  if (type === RoutingType.Enum.economic) {
    if (transport === TransportType.Enum.bike && isEBikeProfile(profile)) {
      return type;
    }
    return fallback;
  }

  if (
    type === RoutingType.Enum.scenic &&
    (transport === TransportType.Enum.bike ||
      transport === TransportType.Enum.pedestrian ||
      transport === TransportType.Enum.public)
  ) {
    return fallback;
  }

  return type;
}
