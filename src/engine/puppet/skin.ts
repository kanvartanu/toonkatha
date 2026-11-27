import type { Affine } from './skeleton';
import type { Weights } from './weights';

// Moves every mesh point by the weighted mix of its bones' movements.
export function deform(
  rest: Float32Array,
  weights: Weights,
  transforms: ReadonlyMap<string, Affine>,
  out: Float32Array = new Float32Array(rest.length),
): Float32Array {
  const matrices = weights.bones.map((id) => {
    const m = transforms.get(id);
    if (!m) throw new Error(`deform: no movement for bone "${id}"`);
    return m;
  });
  const count = rest.length / 2;
  const { perVertex, index, weight } = weights;
  for (let v = 0; v < count; v++) {
    const x = rest[v * 2] as number;
    const y = rest[v * 2 + 1] as number;
    let nx = 0;
    let ny = 0;
    for (let k = 0; k < perVertex; k++) {
      const w = weight[v * perVertex + k] as number;
      if (w === 0) continue;
      const m = matrices[index[v * perVertex + k] as number] as Affine;
      nx += w * (m.a * x + m.c * y + m.tx);
      ny += w * (m.b * x + m.d * y + m.ty);
    }
    out[v * 2] = nx;
    out[v * 2 + 1] = ny;
  }
  return out;
}

export interface BendReport {
  // Triangles turned inside out by the bend. Must be 0.
  flipped: number;
  // The smallest area of a bent triangle compared with its rest area.
  smallestArea: number;
  // The largest.
  largestArea: number;
}

function area(points: Float32Array, a: number, b: number, c: number): number {
  const ax = points[a * 2] as number;
  const ay = points[a * 2 + 1] as number;
  return (
    (((points[b * 2] as number) - ax) * ((points[c * 2 + 1] as number) - ay) -
      ((points[c * 2] as number) - ax) * ((points[b * 2 + 1] as number) - ay)) /
    2
  );
}

export function checkBend(
  rest: Float32Array,
  bent: Float32Array,
  indices: Uint32Array,
): BendReport {
  let flipped = 0;
  let smallestArea = Infinity;
  let largestArea = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] as number;
    const b = indices[t + 1] as number;
    const c = indices[t + 2] as number;
    const before = area(rest, a, b, c);
    const after = area(bent, a, b, c);
    const ratio = after / before;
    if (ratio <= 0) flipped++;
    smallestArea = Math.min(smallestArea, ratio);
    largestArea = Math.max(largestArea, ratio);
  }
  if (indices.length === 0) smallestArea = 1;
  return { flipped, smallestArea, largestArea };
}
