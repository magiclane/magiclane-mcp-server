/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { z } from 'zod';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js';
import { BaseTool } from './base-tool.js';
import {
  CreateGeofenceParametersSchema,
  GetGeofencesParametersSchema,
  UpdateGeofenceParametersSchema,
  DeleteGeofenceParametersSchema,
  CheckPointsInGeofencesSchema,
  GeofenceManagerToolSchema,
  GeofenceManagerToolOutputSchema,
  fromRestGeofenceParameters,
} from '../schemas/geofence-parameters.js';
import {
  createGeofence,
  searchGeofences,
  updateGeofence,
  deleteGeofence,
  checkPointsInGeofences,
} from '../services/geofence.js';
import { isErrorResponse } from '../types/index.js';

/**
 * The IDs asked for that are not among those returned.
 *
 * @param asked - The `geofence_ids` of the request, if any
 * @param returned - The IDs the API answered with
 * @returns The asked IDs missing from the answer, without duplicates
 */
function missingIds(asked: string[] | undefined, returned: string[]): string[] {
  if (!asked) return [];
  const found = new Set(returned);
  return [...new Set(asked)].filter((id) => !found.has(id));
}

/**
 * The output fields that report unknown IDs; empty when every ID was found.
 *
 * @param notFound - IDs missing from the answer
 * @returns `not_found` with a `message` naming them, or nothing
 */
function notFoundFields(notFound: string[]): { not_found?: string[]; message?: string } {
  if (notFound.length === 0) return {};
  return { not_found: notFound, message: `Not found: ${notFound.join(', ')}` };
}

/**
 * MCP tool for geofence management and spatial queries
 *
 * Provides comprehensive geofence operations including:
 * - Creating geofences with polygon, circle, or rectangle geometries
 * - Listing and retrieving geofence details
 * - Updating and deleting geofences
 * - Checking if points are inside geofences
 *
 * Use cases:
 * - Asset monitoring and tracking
 * - Location-based alerts and notifications
 * - Restricted area management
 * - Delivery zone definitions
 * - Service area boundaries
 */
export class GeofenceManagerTool extends BaseTool<
  typeof GeofenceManagerToolSchema,
  typeof GeofenceManagerToolOutputSchema
> {
  readonly name = 'geofence_manager';
  readonly description = `Manage geofences and perform spatial queries for asset monitoring and location-based services.

Supports operations:
- check_point: Test if locations are inside geofence(s) (uses CheckPointsInGeofencesSchema)
- create: Define new geofence(s) with polygon, circle, or rectangle geometries (uses CreateGeofenceParametersSchema)
- read: Retrieve geofences by IDs, by keywords (paged), within a bounding box, or near a point (uses GetGeofencesParametersSchema)
- update: Modify the name, keywords, properties or geometry of a geofence (uses UpdateGeofenceParametersSchema)
- delete: Remove geofence(s) by ID(s) or by keywords (uses DeleteGeofenceParametersSchema)`;

  readonly annotations = {
    title: 'Geofence Manager',
    destructiveHint: true,
    idempotentHint: false,
    openWorldHint: true,
  };

  constructor() {
    super({ inputSchema: GeofenceManagerToolSchema, outputSchema: GeofenceManagerToolOutputSchema });
  }

  async run(
    rawInput: unknown,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    _extra?: RequestHandlerExtra<any, any>
  ): Promise<CallToolResult> {
    const input = rawInput as z.infer<typeof GeofenceManagerToolSchema>;
    this.log('info', `Executing ${this.name}`);
    const { operation } = input;
    // Already translated when the call came through the server; direct callers may still use REST names.
    const parameters = fromRestGeofenceParameters(input.parameters);

    switch (operation) {
      case 'create': {
        const validationResult = CreateGeofenceParametersSchema.safeParse(parameters);
        if (!validationResult.success) {
          return this.errorResponse({
            error: `Invalid parameters for create: ${validationResult.error.message}`,
            details: validationResult.error.issues,
          });
        }
        const result = await createGeofence(validationResult.data);
        if (isErrorResponse(result)) {
          return this.errorResponse(result);
        }
        return this.structuredResponse({
          success: true,
          geofence_ids: result,
          message: `Geofence(s) created successfully with IDs: ${result.join(', ')}`,
        });
      }

      case 'read': {
        const validationResult = GetGeofencesParametersSchema.safeParse(parameters);
        if (!validationResult.success) {
          return this.errorResponse({
            error: `Invalid parameters for read: ${validationResult.error.message}`,
            details: validationResult.error.issues,
          });
        }
        const result = await searchGeofences(validationResult.data);
        if (isErrorResponse(result)) {
          return this.errorResponse(result);
        }
        const notFound = missingIds(
          validationResult.data.geofence_ids,
          result.geofences.map((geofence) => geofence.id)
        );
        return this.structuredResponse({
          success: true,
          geofences: result.geofences,
          count: result.geofences.length,
          ...(result.page && { page: result.page }),
          ...notFoundFields(notFound),
        });
      }

      case 'update': {
        const validationResult = UpdateGeofenceParametersSchema.safeParse(parameters);
        if (!validationResult.success) {
          return this.errorResponse({
            error: `Invalid parameters for update: ${validationResult.error.message}`,
            details: validationResult.error.issues,
          });
        }
        const result = await updateGeofence(validationResult.data);
        if (isErrorResponse(result)) {
          return this.errorResponse(result);
        }
        return this.structuredResponse({
          success: true,
          geofence_id: result,
          message: `Geofence ${result} updated successfully`,
        });
      }

      case 'delete': {
        const validationResult = DeleteGeofenceParametersSchema.safeParse(parameters);
        if (!validationResult.success) {
          return this.errorResponse({
            error: `Invalid parameters for delete: ${validationResult.error.message}`,
            details: validationResult.error.issues,
          });
        }
        const result = await deleteGeofence(validationResult.data);
        if (isErrorResponse(result)) {
          return this.errorResponse(result);
        }
        const { deleted, ...confirmation } = result;
        // Without the list of what was deleted there is nothing to compare the IDs with.
        const notFound = deleted.length > 0 ? missingIds(validationResult.data.geofence_ids, deleted) : [];
        const missing = notFoundFields(notFound);
        return this.structuredResponse({
          success: true,
          message: missing.message ? `${confirmation.message}. ${missing.message}` : confirmation.message,
          deleted_ids: deleted,
          result: confirmation,
          ...(missing.not_found && { not_found: missing.not_found }),
        });
      }

      case 'check_point': {
        const validationResult = CheckPointsInGeofencesSchema.safeParse(parameters);
        if (!validationResult.success) {
          return this.errorResponse({
            error: `Invalid parameters for check_point: ${validationResult.error.message}`,
            details: validationResult.error.issues,
            received: parameters,
          });
        }

        const result = await checkPointsInGeofences(validationResult.data);
        if (isErrorResponse(result)) {
          return this.errorResponse(result);
        }
        const notFound = missingIds(
          validationResult.data.geofence_ids,
          result.map((checked) => checked.geofence_id)
        );
        const missing = notFoundFields(notFound);
        return this.structuredResponse({
          success: true,
          result: result,
          message: missing.message ? `Location check completed. ${missing.message}` : 'Location check completed',
          ...(missing.not_found && { not_found: missing.not_found }),
        });
      }

      default:
        return this.errorResponse({ error: `Unknown operation: ${operation}`, status_code: 400 });
    }
  }
}
