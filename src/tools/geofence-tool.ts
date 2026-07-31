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
  GeofenceToolSchema,
} from '../schemas/geofence-parameters.js';
import {
  createGeofence,
  getGeofenceAreas,
  updateGeofence,
  deleteGeofence,
  checkPointsInGeofences,
} from '../services/geofence.js';
import { isErrorResponse } from '../types/index.js';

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
export class GeofenceTool extends BaseTool<typeof GeofenceToolSchema> {
  readonly name = 'geofence_manager';
  readonly description = `Manage geofences and perform spatial queries for asset monitoring and location-based services.

Supports operations:
- check_point: Test if locations are inside geofence(s) (uses CheckPointsInGeofencesSchema)
- create: Define new geofence(s) with polygon, circle, or rectangle geometries (uses CreateGeofenceParametersSchema)
- read: Retrieve geofences by IDs or within a bounding box (uses GetGeofencesParametersSchema)
- update: Modify existing geofence properties (uses UpdateGeofenceParametersSchema)
- delete: Remove geofence(s) by ID(s) (uses DeleteGeofenceParametersSchema)`;

  readonly annotations = {
    title: 'Geofence Manager',
    destructiveHint: true,
    idempotentHint: false,
    openWorldHint: true,
  };

  constructor() {
    super({ inputSchema: GeofenceToolSchema });
  }

  async run(
    rawInput: unknown,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    _extra?: RequestHandlerExtra<any, any>
  ): Promise<CallToolResult> {
    const input = rawInput as z.infer<typeof GeofenceToolSchema>;
    this.log('info', `Executing ${this.name}`);
    const { operation, parameters } = input;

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
        return this.textResponse({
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
        const result = await getGeofenceAreas(validationResult.data);
        if (isErrorResponse(result)) {
          return this.errorResponse(result);
        }
        return this.textResponse({
          success: true,
          geofences: result,
          count: result.length,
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
        return this.textResponse({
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
        return this.textResponse({
          success: true,
          message: 'Geofences deleted successfully',
          result,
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
        return this.textResponse({
          success: true,
          result: result,
          message: 'Location check completed',
        });
      }

      default:
        return this.errorResponse({ error: `Unknown operation: ${operation}`, status_code: 400 });
    }
  }
}
