import Delaunator from 'delaunator';
import type { Point } from '../../formats/common';
import { densifyLoop, growMask, isInside, simplifyLoop, traceOutlines, type Mask } from './outline';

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

// Triangles over a picture. Positions are in the picture's pixels.
export interface MeshData {
  width: number;
  height: number;
  positions: Float32Array;
  indices: Uint32Array;
}

export function buildMesh(mask: Mask, options: MeshOptions): MeshData {
  const { spacing, margin, tolerance } = options;
  if (!(tolerance < margin)) {
    throw new Error('buildMesh: tolerance must be smaller than margin');
  }
  const shape = growMask(mask, margin);
  const points: Point[] = [];
  const seen = new Set<string>();
  const addPoint = (point: Point) => {
    const id = `${point.x.toFixed(3)},${point.y.toFixed(3)}`;
    if (seen.has(id)) return;
    seen.add(id);
    points.push(point);
  };

  for (const loop of traceOutlines(shape)) {
    for (const point of densifyLoop(simplifyLoop(loop, tolerance), spacing)) addPoint(point);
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
  // Smoothing can move a side of the outline up to `tolerance` outside the
  // shape, so the middles of triangle sides are checked against a slightly
  // bigger shape.
  const loose = growMask(mask, margin + Math.ceil(tolerance) + 1);
  const kept: number[] = [];
  const triangles = delaunay.triangles;
  for (let t = 0; t < triangles.length; t += 3) {
    const a = points[triangles[t] as number] as Point;
    const b = points[triangles[t + 1] as number] as Point;
    const c = points[triangles[t + 2] as number] as Point;
    if (triangleIsInside(shape, loose, a, b, c)) {
      kept.push(triangles[t] as number, triangles[t + 1] as number, triangles[t + 2] as number);
    }
  }
  return compact(points, kept, mask.width, mask.height);
}

// A triangle belongs to the shape when its middle is inside, and the middles
// of its sides are inside the slightly bigger shape. Checking the sides drops
// triangles that bridge a gap, such as the space between two legs.
function triangleIsInside(shape: Mask, loose: Mask, a: Point, b: Point, c: Point): boolean {
  const area = Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2;
  if (area < 1e-6) return false;
  return (
    isInside(shape, (a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3) &&
    isInside(loose, (a.x + b.x) / 2, (a.y + b.y) / 2) &&
    isInside(loose, (b.x + c.x) / 2, (b.y + c.y) / 2) &&
    isInside(loose, (c.x + a.x) / 2, (c.y + a.y) / 2)
  );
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
