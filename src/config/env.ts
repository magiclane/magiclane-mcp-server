/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import 'dotenv/config';

/** Warn threshold in seconds (7 days) */
const EXPIRY_WARNING_THRESHOLD_S = 7 * 24 * 60 * 60;

/**
 * Decode a JWT payload without verifying the signature.
 *
 * Extracts and JSON-parses the base64url-encoded payload segment of a JWT
 * so that expiration claims can be inspected at startup.
 *
 * @param token - A JWT string (header.payload.signature)
 * @returns The parsed payload object, or null if the token is not a valid JWT
 */
export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = Buffer.from(base64, 'base64').toString('utf-8');
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Check the API key JWT expiration and log a warning or throw if expired.
 *
 * Called once at module load time to fail fast when the configured API key
 * has already expired, and to warn when expiration is approaching.
 *
 * @param apiKey - The MAGICLANE_API_KEY value to inspect
 * @throws {Error} If the API key JWT has expired
 */
export function validateApiKeyExpiration(apiKey: string): void {
  const payload = decodeJwtPayload(apiKey);
  if (!payload || typeof payload.exp !== 'number') return;

  const nowS = Math.floor(Date.now() / 1000);
  const expiresAt = new Date(payload.exp * 1000).toISOString();

  if (payload.exp <= nowS) {
    throw new Error(
      `MAGICLANE_API_KEY has expired (${expiresAt}). ` +
        'Please renew your API key at https://developer.magiclane.com/api/dashboard'
    );
  }

  const remainingS = payload.exp - nowS;
  if (remainingS <= EXPIRY_WARNING_THRESHOLD_S) {
    const days = Math.floor(remainingS / 86400);
    console.warn(
      `[WARN] MAGICLANE_API_KEY expires in ${days} day${days !== 1 ? 's' : ''} (${expiresAt}). ` +
        'Consider renewing at https://developer.magiclane.com/api/dashboard'
    );
  }
}

/**
 * Environment configuration schema.
 *
 * Defines and validates required environment variables using Zod.
 * The schema enforces:
 * - MAGICLANE_API_KEY: Required non-empty string for API authentication
 * - HTTP_TIMEOUT_SECONDS: Optional number, defaults to 40 seconds
 */
const envSchema = z.object({
  MAGICLANE_API_KEY: z.string().min(1, 'MAGICLANE_API_KEY is required and cannot be empty'),
  HTTP_TIMEOUT_SECONDS: z.coerce.number().default(40),
});

/**
 * Validated environment configuration.
 *
 * Parses and validates environment variables at module load time, ensuring the
 * server fails fast if configuration is invalid. This prevents runtime errors
 * from missing or malformed environment variables.
 *
 * @throws {ZodError} If environment variables don't match schema requirements
 * @throws {Error} If the API key JWT has expired
 */
export const config = envSchema.parse(process.env);

validateApiKeyExpiration(config.MAGICLANE_API_KEY);

/**
 * Type-safe environment configuration type.
 *
 * Inferred from the Zod schema to ensure type safety throughout the application.
 * All environment variable access should use this type for compile-time checking.
 */
export type Config = z.infer<typeof envSchema>;
