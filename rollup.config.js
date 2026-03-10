/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import typescript from '@rollup/plugin-typescript';
import resolve from '@rollup/plugin-node-resolve';
import { readFileSync } from 'fs';

const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'));

// External dependencies - not bundled
const externalDeps = [...Object.keys(pkg.dependencies || {}), ...Object.keys(pkg.peerDependencies || {})];

// Match package names and their deep imports
const external = (id) => {
  if (id.startsWith('node:')) return true;
  return externalDeps.some((dep) => id === dep || id.startsWith(dep + '/'));
};

export default [
  // Stdio server (default)
  {
    input: 'src/map-server.ts',
    output: {
      file: 'dist/map-server.esm.js',
      format: 'esm',
      sourcemap: true,
      banner: '#!/usr/bin/env node',
    },
    external,
    plugins: [
      resolve({
        preferBuiltins: true,
      }),
      typescript({
        tsconfig: './tsconfig.json',
        declaration: false,
        declarationMap: false,
        declarationDir: undefined,
      }),
    ],
  },
  // HTTP server
  {
    input: 'src/map-server-http.ts',
    output: {
      file: 'dist/map-server-http.esm.js',
      format: 'esm',
      sourcemap: true,
      banner: '#!/usr/bin/env node',
    },
    external,
    plugins: [
      resolve({
        preferBuiltins: true,
      }),
      typescript({
        tsconfig: './tsconfig.json',
        declaration: false,
        declarationMap: false,
        declarationDir: undefined,
      }),
    ],
  },
];
