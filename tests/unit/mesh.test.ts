import { describe, expect, it } from 'vitest';
import { DEFAULT_MESH_OPTIONS, buildMesh, type MeshOptions } from '../../src/engine/mesh/build';
import { checkMesh, coveredMask } from '../../src/engine/mesh/check';
import {
  countInside,
  createMask,
  densifyLoop,
  growMask,
  isInside,
  loopArea,
  maskFromAlpha,
  simplifyLoop,
  traceOutlines,
  type Loop,
} from '../../src/engine/mesh/outline';
import { SHAPES, drawShape } from './mesh-shapes';

const OPTIONS: MeshOptions = DEFAULT_MESH_OPTIONS;

describe('maskFromAlpha', () => {
  it('marks pixels above the alpha threshold', () => {
    const rgba = new Uint8Array([0, 0, 0, 0, 9, 9, 9, 255, 1, 1, 1, 8, 1, 1, 1, 9]);
    expect(Array.from(maskFromAlpha(rgba, 2, 2).data)).toEqual([0, 1, 0, 1]);
  });

  it('rejects the wrong number of values', () => {
    expect(() => maskFromAlpha(new Uint8Array(12), 2, 2)).toThrow('expected 16');
  });
});

describe('growMask', () => {
  it('grows a single pixel into a square', () => {
    const mask = SHAPES['one pixel'];
    expect(countInside(growMask(mask!, 2))).toBe(25);
  });

  it('stops at the picture edges', () => {
    const mask = drawShape(3, 3, (x, y) => x < 1 && y < 1);
    expect(countInside(growMask(mask, 5))).toBe(9);
  });
});

describe('traceOutlines', () => {
  it('finds one outline with the right area for a rectangle', () => {
    const loops = traceOutlines(SHAPES.rectangle!);
    expect(loops).toHaveLength(1);
    expect(loops[0]).toHaveLength(4);
    expect(loopArea(loops[0]!)).toBe(160 * 120);
  });

  it('finds the hole of a ring, traced the other way round', () => {
    const loops = traceOutlines(SHAPES.ring!);
    expect(loops).toHaveLength(2);
    const signs = loops.map((loop) => Math.sign(loopArea(loop))).sort();
    expect(signs).toEqual([-1, 1]);
  });

  it('keeps shapes that only touch at a corner apart', () => {
    expect(traceOutlines(SHAPES['corner-touching squares']!)).toHaveLength(2);
  });

  it('finds nothing in an empty picture', () => {
    expect(traceOutlines(createMask(10, 10))).toEqual([]);
  });
});

describe('simplifyLoop and densifyLoop', () => {
  const staircase: Loop = traceOutlines(SHAPES.circle!)[0]!;

  it('simplifying moves no point further than the tolerance', () => {
    const simple = simplifyLoop(staircase, 2);
    expect(simple.length).toBeLessThan(staircase.length);
    for (const point of staircase) {
      const nearest = Math.min(
        ...simple.map((corner, i) => {
          const next = simple[(i + 1) % simple.length]!;
          const dx = next.x - corner.x;
          const dy = next.y - corner.y;
          const t = Math.max(
            0,
            Math.min(
              1,
              ((point.x - corner.x) * dx + (point.y - corner.y) * dy) / (dx * dx + dy * dy),
            ),
          );
          return Math.hypot(point.x - (corner.x + t * dx), point.y - (corner.y + t * dy));
        }),
      );
      expect(nearest).toBeLessThanOrEqual(2 + 1e-9);
    }
  });

  it('densifying keeps every corner and leaves no long gaps', () => {
    const square: Loop = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ];
    const dense = densifyLoop(square, 30);
    for (const corner of square) expect(dense).toContainEqual(corner);
    dense.forEach((point, i) => {
      const next = dense[(i + 1) % dense.length]!;
      expect(Math.hypot(next.x - point.x, next.y - point.y)).toBeLessThanOrEqual(30);
    });
  });

  it('densifying rejects a spacing of zero', () => {
    expect(() => densifyLoop([{ x: 0, y: 0 }], 0)).toThrow('spacing');
  });
});

describe('checkMesh catches broken meshes', () => {
  const mask = SHAPES.rectangle!;
  const good = buildMesh(mask, OPTIONS);

  it('a missing triangle leaves pixels uncovered', () => {
    const middle = Math.floor(good.indices.length / 6) * 3;
    const indices = new Uint32Array([
      ...good.indices.slice(0, middle),
      ...good.indices.slice(middle + 3),
    ]);
    expect(checkMesh({ ...good, indices }, mask).uncovered).toBeGreaterThan(0);
  });

  it('a duplicated triangle overlaps', () => {
    const indices = new Uint32Array([...good.indices, ...good.indices.slice(0, 3)]);
    expect(checkMesh({ ...good, indices }, mask).overlapping).toBeGreaterThan(0);
  });

  it('a flipped triangle is reported', () => {
    const indices = good.indices.slice();
    [indices[1], indices[2]] = [indices[2]!, indices[1]!];
    expect(checkMesh({ ...good, indices }, mask).badTriangles).toBe(1);
  });

  it('rejects a mesh and a drawing of different sizes', () => {
    expect(() => checkMesh(good, createMask(10, 10))).toThrow('same size');
  });
});

describe('buildMesh on sample shapes', () => {
  describe.each(Object.entries(SHAPES))('%s', (_, mask) => {
    const mesh = buildMesh(mask, OPTIONS);
    const report = checkMesh(mesh, mask);

    it('covers every pixel of the shape', () => {
      expect(report.triangles).toBeGreaterThan(0);
      expect(report.uncovered).toBe(0);
    });

    it('has no missing, flipped, flat or overlapping triangles', () => {
      expect(report.badTriangles).toBe(0);
      expect(report.overlapping).toBe(0);
      for (const index of mesh.indices) expect(index).toBeLessThan(report.vertices);
    });

    it('stays close to the shape', () => {
      const allowed = growMask(mask, OPTIONS.margin + OPTIONS.tolerance + 2);
      const covered = coveredMask(mesh);
      let outside = 0;
      covered.data.forEach((value, i) => {
        if (value === 1 && allowed.data[i] !== 1) outside++;
      });
      expect(outside).toBe(0);
    });
  });

  it('puts points inside big shapes, not only on the outline', () => {
    const mask = SHAPES.rectangle!;
    const mesh = buildMesh(mask, OPTIONS);
    let insidePoints = 0;
    for (let i = 0; i < mesh.positions.length; i += 2) {
      const x = mesh.positions[i]!;
      const y = mesh.positions[i + 1]!;
      if (x > 60 && x < 180 && y > 50 && y < 130) insidePoints++;
    }
    expect(insidePoints).toBeGreaterThanOrEqual(6);
  });

  it('keeps the hole of a ring open', () => {
    const mesh = buildMesh(SHAPES.ring!, OPTIONS);
    const covered = coveredMask(mesh);
    expect(isInside(covered, 110, 110)).toBe(false);
  });

  it('keeps a wide gap between legs open', () => {
    const mesh = buildMesh(SHAPES['body with two legs']!, OPTIONS);
    const covered = coveredMask(mesh);
    expect(isInside(covered, 120, 230)).toBe(false);
  });

  it('never joins two legs 12 pixels apart with a triangle', () => {
    const mesh = buildMesh(SHAPES['body with close legs']!, OPTIONS);
    const covered = coveredMask(mesh);
    const bridged: number[] = [];
    for (let y = 175; y < 240; y++) if (isInside(covered, 120, y)) bridged.push(y);
    expect(bridged).toEqual([]);
  });

  it('keeps two separate shapes separate', () => {
    const mesh = buildMesh(SHAPES['two blobs']!, OPTIONS);
    expect(isInside(coveredMask(mesh), 150, 80)).toBe(false);
  });

  it('gives an empty mesh for an empty picture', () => {
    const mesh = buildMesh(createMask(50, 50), OPTIONS);
    expect(mesh.indices.length).toBe(0);
  });

  it('gives the same mesh every time', () => {
    const a = buildMesh(SHAPES.star!, OPTIONS);
    const b = buildMesh(SHAPES.star!, OPTIONS);
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
    expect(Array.from(a.indices)).toEqual(Array.from(b.indices));
  });

  it('rejects a tolerance as big as the margin', () => {
    expect(() => buildMesh(SHAPES.circle!, { spacing: 28, margin: 2, tolerance: 2 })).toThrow(
      'tolerance',
    );
  });
});
