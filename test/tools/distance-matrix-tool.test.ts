/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DistanceMatrixTool } from '../../src/tools/distance-matrix-tool.js';
import * as matrixService from '../../src/services/matrix.js';

vi.mock('../../src/services/matrix.js');

describe('DistanceMatrixTool', () => {
  let tool: DistanceMatrixTool;
  const input = {
    transport: 'car',
    waypoints: [
      { coordinates: { longitude: 4.3517, latitude: 50.8503 } },
      { coordinates: { longitude: 4.4025, latitude: 51.2194 } },
    ],
  };

  beforeEach(() => {
    tool = new DistanceMatrixTool();
    vi.clearAllMocks();
  });

  it('has its name, description, schemas and read-only annotations', () => {
    expect(tool.name).toBe('distance_matrix');
    expect(tool.description).toContain('METERS');
    expect(tool.description).toContain('SECONDS');
    expect(tool.inputSchema).toBeDefined();
    expect(tool.annotations).toEqual({ title: 'Distance Matrix', readOnlyHint: true, openWorldHint: true });
  });

  it('returns the matrices as text and as structured content', async () => {
    const matrix = {
      waypoints: [
        { index: 0, coordinates: [4.3517, 50.8503] as [number, number] },
        { index: 1, coordinates: [4.4025, 51.2194] as [number, number] },
      ],
      distances: [
        [0, 55393],
        [44793, 0],
      ],
      durations: [
        [0, 2690],
        [null, 0],
      ],
    };
    vi.mocked(matrixService.getDistanceMatrix).mockResolvedValue(matrix);

    const result = await (tool as any).run(input);

    expect(matrixService.getDistanceMatrix).toHaveBeenCalledWith(input);
    expect(result.isError).toBeFalsy();
    expect(JSON.parse(result.content[0].text)).toEqual(matrix);
    expect(result.structuredContent).toEqual(matrix);
  });

  it('returns the service error', async () => {
    vi.mocked(matrixService.getDistanceMatrix).mockResolvedValue({
      error: 'Matrix API request failed',
      status_code: 422,
    });

    const result = await (tool as any).run(input);

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Matrix API request failed');
  });
});
