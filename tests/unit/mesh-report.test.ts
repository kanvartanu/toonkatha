import { describe, expect, it } from 'vitest';
import { meshReportPasses, type CharacterMeshReport } from '../../src/ui/MeshDebugPanel';

const good: CharacterMeshReport = {
  id: 'char-x',
  triangles: 600,
  vertices: 400,
  uncovered: 0,
  badTriangles: 0,
  overlapping: 0,
  compared: 50_000,
  difference: 0.001,
};

describe('meshReportPasses', () => {
  it('passes a good report', () => {
    expect(meshReportPasses(good)).toBe(true);
  });

  it.each([
    ['no triangles', { triangles: 0 }],
    ['nothing compared', { compared: 0 }],
    ['uncovered pixels', { uncovered: 1 }],
    ['bad triangles', { badTriangles: 1 }],
    ['overlapping triangles', { overlapping: 1 }],
    ['a 1% difference', { difference: 0.01 }],
  ])('fails with %s', (_, change) => {
    expect(meshReportPasses({ ...good, ...change })).toBe(false);
  });
});
