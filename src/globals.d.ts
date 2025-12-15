/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

// Global Node.js declarations for TypeScript compilation
declare namespace NodeJS {
  interface Process {
    env: Record<string, string | undefined>;
    exit: (code: number) => never;
    on: (event: string, listener: (...args: unknown[]) => void) => void;
    argv: string[];
  }
}

declare const process: NodeJS.Process;

declare const Buffer: {
  from(
    data: Uint8Array | ArrayBuffer | string,
    encoding?: string
  ): {
    toString(encoding: string): string;
  };
};

declare function setTimeout(callback: () => void, ms: number): NodeJS.Timeout;
