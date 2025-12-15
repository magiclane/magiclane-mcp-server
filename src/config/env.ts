/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import 'dotenv/config';

/**
 * Environment configuration schema
 * Validates required environment variables at startup
 */
const envSchema = z.object({
  MAGICLANE_API_KEY: z.string().min(1, 'MAGICLANE_API_KEY is required and cannot be empty'),
  HTTP_TIMEOUT_SECONDS: z.coerce.number().default(30),
});

/**
 * Validated environment configuration
 *
 * This will crash immediately at startup if required environment variables
 * are missing or invalid. The server will never start in a broken state.
 *
 * @throws {ZodError} If environment variables don't match schema
 */
export const config = envSchema.parse(process.env);

/**
 * Type-safe environment configuration
 */
export type Config = z.infer<typeof envSchema>;
