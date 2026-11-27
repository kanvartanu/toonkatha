import Constrainautor from '@kninnug/constrainautor';
import Delaunator from 'delaunator';
import type { Point } from '../../formats/common';
import {
  densifyLoop,
  growMask,
  isInside,
  simplifyLoop,
  traceOutlines,
  type Loop,
  type Mask,
} from './outline';

export interface MeshOptions {
  // Distance between mesh points, in pixels.
  spacing: number;
  // How far the mesh reaches past the drawing, in pixels, so soft edges and
  // outlines are never cut off.
  margin: number;
  // How far the outline may move when it is smoothed, in pixels. Must be
  // smaller than the margin, so the mesh edge stays outside the drawing.
  tolerance: number;
}

// For pictures at 2 pixels per unit: points 14 units apart, a 1-unit margin and
// outlines smoothed by at most half a unit. Gaps in the drawing wider than
// twice the margin (2 units) stay open.
export const DEFAULT_MESH_OPTIONS: MeshOptions = { spacing: 28, margin: 2, tolerance: 1 };

// Triangles over a picture. Positions are in the picture's pixels.
export interface MeshData {
  width: number;
  height: number;
  positions: Float32Array;
  indices: Uint32Array;
}

// The outline is triangulated with its sides kept as triangle sides
// (constrained Delaunay), so no triangle ever crosses the outline: gaps
// between legs, holes and thin notches stay open, and every triangle is
// either fully inside the shape or fully outside it.
export function buildMesh(mask: Mask, options: MeshOptions): MeshData {
  const { spacing, margin, tolerance } = options;
  if (!(tolerance < margin)) {
    throw new Error('buildMesh: tolerance must be smaller than margin');
  }
  const shape = growMask(mask, margin);
  const loops = smoothOutlines(traceOutlines(shape), tolerance).map((loop) =>
    densifyLoop(loop, spacing),
  );

  const points: Point[] = [];
  const indexOf = new Map<string, number>();
  const addPoint = (point: Point): number => {
    const id = `${point.x.toFixed(3)},${point.y.toFixed(3)}`;
    const existing = indexOf.get(id);
    if (existing !== undefined) return existing;
    indexOf.set(id, points.length);
    points.push(point);
    return points.length - 1;
  };

  const edges: [number, number][] = [];
  for (const loop of loops) {
    const ids = loop.map(addPoint);
    ids.forEach((from, i) => {
      const to = ids[(i + 1) % ids.length] as number;
      if (from !== to) edges.push([from, to]);
    });
  }

  const half = spacing / 2;
  for (let y = half; y < shape.height; y += spacing) {
    for (let x = half; x < shape.width; x += spacing) {
      const roomy =
        isInside(shape, x, y) &&
        isInside(shape, x - half, y) &&
        isInside(shape, x + half, y) &&
        isInside(shape, x, y - half) &&
        isInside(shape, x, y + half);
      if (roomy) addPoint({ x, y });
    }
  }

  if (points.length < 3) {
    return {
      width: mask.width,
      height: mask.height,
      positions: new Float32Array(),
      indices: new Uint32Array(),
    };
  }

  const delaunay = Delaunator.from(
    points,
    (p) => p.x,
    (p) => p.y,
  );
  new Constrainautor(delaunay).constrainAll(edges);

  const kept: number[] = [];
  const triangles = delaunay.triangles;
  for (let t = 0; t < triangles.length; t += 3) {
    const a = points[triangles[t] as number] as Point;
    const b = points[triangles[t + 1] as number] as Point;
    const c = points[triangles[t + 2] as number] as Point;
    const area = Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2;
    const middle = { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3 };
    if (area > 1e-6 && insideLoops(middle, loops)) {
      kept.push(triangles[t] as number, triangles[t + 1] as number, triangles[t + 2] as number);
    }
  }
  return compact(points, kept, mask.width, mask.height);
}

// Smooths each outline, except outlines that would then cross another
// outline (or themselves): those keep their exact pixel steps, which never
// cross.
function smoothOutlines(loops: Loop[], tolerance: number): Loop[] {
  const smooth = loops.map((loop) => simplifyLoop(loop, tolerance));
  const crossing = crossingLoops(smooth);
  return smooth.map((loop, index) => (crossing.has(index) ? (loops[index] as Loop) : loop));
}

interface Side {
  loop: number;
  index: number;
  a: Point;
  b: Point;
}

function crossingLoops(loops: Loop[]): Set<number> {
  const sides: Side[] = loops.flatMap((loop, l) =>
    loop.map((a, index) => ({ loop: l, index, a, b: loop[(index + 1) % loop.length] as Point })),
  );
  const crossing = new Set<number>();
  for (let i = 0; i < sides.length; i++) {
    const s = sides[i] as Side;
    for (let j = i + 1; j < sides.length; j++) {
      const t = sides[j] as Side;
      if (s.loop === t.loop) {
        const size = (loops[s.loop] as Loop).length;
        const neighbours =
          Math.abs(s.index - t.index) === 1 || Math.abs(s.index - t.index) === size - 1;
        if (neighbours) continue;
      }
      if (sidesCross(s.a, s.b, t.a, t.b)) {
        crossing.add(s.loop);
        crossing.add(t.loop);
      }
    }
  }
  return crossing;
}

function orientation(a: Point, b: Point, c: Point): number {
  return Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
}

// True when the two sides cross or touch anywhere other than a shared end.
function sidesCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const same = (p: Point, q: Point) => p.x === q.x && p.y === q.y;
  if (same(a, c) || same(a, d) || same(b, c) || same(b, d)) return false;
  if (
    Math.max(a.x, b.x) < Math.min(c.x, d.x) ||
    Math.max(c.x, d.x) < Math.min(a.x, b.x) ||
    Math.max(a.y, b.y) < Math.min(c.y, d.y) ||
    Math.max(c.y, d.y) < Math.min(a.y, b.y)
  ) {
    return false;
  }
  const o1 = orientation(a, b, c);
  const o2 = orientation(a, b, d);
  const o3 = orientation(c, d, a);
  const o4 = orientation(c, d, b);
  if (o1 !== o2 && o3 !== o4) return true;
  const onSide = (p: Point, q: Point, r: Point) =>
    Math.min(p.x, q.x) <= r.x &&
    r.x <= Math.max(p.x, q.x) &&
    Math.min(p.y, q.y) <= r.y &&
    r.y <= Math.max(p.y, q.y);
  return (
    (o1 === 0 && onSide(a, b, c)) ||
    (o2 === 0 && onSide(a, b, d)) ||
    (o3 === 0 && onSide(c, d, a)) ||
    (o4 === 0 && onSide(c, d, b))
  );
}

// Even-odd rule: inside the shape when a ray from the point crosses the
// outlines an odd number of times (holes are outlines too).
function insideLoops(point: Point, loops: Loop[]): boolean {
  let inside = false;
  for (const loop of loops) {
    for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
      const a = loop[i] as Point;
      const b = loop[j] as Point;
      if (a.y > point.y !== b.y > point.y) {
        const x = a.x + ((point.y - a.y) * (b.x - a.x)) / (b.y - a.y);
        if (point.x < x) inside = !inside;
      }
    }
  }
  return inside;
}

function compact(points: Point[], kept: number[], width: number, height: number): MeshData {
  const remap = new Map<number, number>();
  const positions: number[] = [];
  const indices = kept.map((index) => {
    let mapped = remap.get(index);
    if (mapped === undefined) {
      mapped = remap.size;
      remap.set(index, mapped);
      const point = points[index] as Point;
      positions.push(point.x, point.y);
    }
    return mapped;
  });
  return {
    width,
    height,
    positions: new Float32Array(positions),
    indices: new Uint32Array(indices),
  };
}

export function triangleCount(mesh: MeshData): number {
  return mesh.indices.length / 3;
}

export function vertexCount(mesh: MeshData): number {
  return mesh.positions.length / 2;
}
