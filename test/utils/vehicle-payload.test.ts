/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { buildVehiclePayload } from '../../src/utils/vehicle-payload.js';

describe('buildVehiclePayload', () => {
  it('flattens the EV block onto the vehicle under the API names', () => {
    expect(
      buildVehiclePayload({
        profile: 'city',
        fuel: 'electric',
        mass: 2100,
        ev: { batt_capacity: 78000, consumption: 156, charger_ports: ['ccs2'] },
      })
    ).toEqual({
      profile: 'city',
      fuel: 'electric',
      mass: 2100,
      batt_capacity: 78000,
      consumption: 156,
      charger_ports: ['ccs2'],
    });
  });

  it('sends the resolved profile instead of the vehicle one when given', () => {
    expect(buildVehiclePayload({ fuel: 'petrol', profile: 'road' }, 'mountain')).toEqual({
      profile: 'mountain',
      fuel: 'petrol',
    });
  });

  it('keeps only the listed EV fields', () => {
    expect(
      buildVehiclePayload({ fuel: 'electric', ev: { batt_capacity: 78000, dc_max_power: 170000 } }, undefined, [
        'batt_capacity',
      ])
    ).toEqual({ profile: undefined, fuel: 'electric', batt_capacity: 78000 });
  });

  it('gives an empty vehicle for no vehicle input', () => {
    expect(JSON.parse(JSON.stringify(buildVehiclePayload(undefined)))).toEqual({});
    expect(buildVehiclePayload(undefined, undefined, ['batt_capacity'])).toEqual({ profile: undefined });
  });
});
