import { buildMesh } from '../engine/mesh/build';
import { createMask, type Mask } from '../engine/mesh/outline';

// 3D TEST (spike): turns a flat drawing into a soft, puffy 3D shape, like a
// cushion or a balloon cut out in the shape of the drawing. It runs fully on
// the phone and works for any drawing, because it only needs the outline.

// Finds the drawing on its paper. Pixels that are see-through, or close to the
// paper colour and reachable from the picture's edge, are paper. Everything
// else is the drawing, including white areas the child drew a line around
// (such as the white of an eye). Only the biggest piece is kept, so stray
// marks on the paper are ignored.
export function maskFromDrawing(
  rgba: ArrayLike<number>,
  width: number,
  height: number,
  tolerance = 90,
): Mask {
  const count = width * height;
  const paper = paperColour(rgba, width, height);
  const isPaperLike = (i: number): boolean => {
    const a = rgba[i * 4 + 3] ?? 0;
    if (a < 8) return true;
    if (paper === null) return false;
    const diff =
      Math.abs((rgba[i * 4] ?? 0) - paper[0]) +
      Math.abs((rgba[i * 4 + 1] ?? 0) - paper[1]) +
      Math.abs((rgba[i * 4 + 2] ?? 0) - paper[2]);
    return diff <= tolerance;
  };

  // Flood fill the paper from the picture's edge.
  const background = new Uint8Array(count);
  const stack: number[] = [];
  const push = (i: number) => {
    if (background[i] === 0 && isPaperLike(i)) {
      background[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < width; x++) {
    push(x);
    push((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    push(y * width);
    push(y * width + width - 1);
  }
  while (stack.length > 0) {
    const i = stack.pop()!;
    const x = i % width;
    const y = (i - x) / width;
    if (x > 0) push(i - 1);
    if (x < width - 1) push(i + 1);
    if (y > 0) push(i - width);
    if (y < height - 1) push(i + width);
  }

  return largestPiece(background, width, height);
}

// The most common colour along the picture's edge, if most of the edge is
// opaque. A drawing on a transparent background has no paper colour.
function paperColour(
  rgba: ArrayLike<number>,
  width: number,
  height: number,
): [number, number, number] | null {
  const reds: number[] = [];
  const greens: number[] = [];
  const blues: number[] = [];
  let edge = 0;
  const take = (x: number, y: number) => {
    edge++;
    const i = (y * width + x) * 4;
    if ((rgba[i + 3] ?? 0) < 8) return;
    reds.push(rgba[i] ?? 0);
    greens.push(rgba[i + 1] ?? 0);
    blues.push(rgba[i + 2] ?? 0);
  };
  for (let x = 0; x < width; x++) {
    take(x, 0);
    take(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    take(0, y);
    take(width - 1, y);
  }
  if (reds.length < edge / 2) return null;
  return [median(reds), median(greens), median(blues)];
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

function largestPiece(background: Uint8Array, width: number, height: number): Mask {
  const label = new Int32Array(width * height).fill(-1);
  let best = -1;
  let bestSize = 0;
  let next = 0;
  const stack: number[] = [];
  for (let start = 0; start < width * height; start++) {
    if (background[start] === 1 || label[start] !== -1) continue;
    const id = next++;
    let size = 0;
    label[start] = id;
    stack.push(start);
    while (stack.length > 0) {
      const i = stack.pop()!;
      size++;
      const x = i % width;
      const y = (i - x) / width;
      const visit = (j: number) => {
        if (background[j] === 0 && label[j] === -1) {
          label[j] = id;
          stack.push(j);
        }
      };
      if (x > 0) visit(i - 1);
      if (x < width - 1) visit(i + 1);
      if (y > 0) visit(i - width);
      if (y < height - 1) visit(i + width);
    }
    if (size > bestSize) {
      bestSize = size;
      best = id;
    }
  }
  const mask = createMask(width, height);
  for (let i = 0; i < width * height; i++) mask.data[i] = label[i] === best && best >= 0 ? 1 : 0;
  return mask;
}

// For every pixel inside the mask, roughly how far it is from the nearest
// pixel outside, in pixels (a two-pass chamfer distance). Outside is 0.
export function distanceInside(mask: Mask): Float32Array {
  const { width, height, data } = mask;
  const far = 1e9;
  const d = new Float32Array(width * height);
  for (let i = 0; i < d.length; i++) d[i] = data[i] === 1 ? far : 0;
  const at = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= width || y >= height ? 0 : d[y * width + x]!;
  const straight = 1;
  const diagonal = Math.SQRT2;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (d[i] === 0) continue;
      d[i] = Math.min(
        d[i]!,
        at(x - 1, y) + straight,
        at(x, y - 1) + straight,
        at(x - 1, y - 1) + diagonal,
        at(x + 1, y - 1) + diagonal,
      );
    }
  }
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      if (d[i] === 0) continue;
      d[i] = Math.min(
        d[i]!,
        at(x + 1, y) + straight,
        at(x, y + 1) + straight,
        at(x + 1, y + 1) + diagonal,
        at(x - 1, y + 1) + diagonal,
      );
    }
  }
  return d;
}

export interface InflatedMesh {
  // x, y, z for each point. x to the right and y up, in the drawing's pixels,
  // with the drawing's top-left corner at (0, 0). z comes out of the paper.
  positions: Float32Array;
  // Where each point is on the drawing (0 to 1, with v going up).
  uvs: Float32Array;
  indices: Uint32Array;
  width: number;
  height: number;
  // How many points are on the outline, shared by the front and the back.
  rimPoints: number;
  thickest: number;
}

export interface InflateOptions {
  // Distance between mesh points, in pixels.
  spacing: number;
  // How puffy the shape is. 1 is about as thick as a ball of the same width.
  puff: number;
}

export const DEFAULT_INFLATE_OPTIONS: InflateOptions = { spacing: 14, puff: 0.5 };

// Triangulates the drawing (the same mesh as the 2D puppets), lifts every
// point by its distance from the outline, and adds a matching back. The
// outline points are shared by the front and the back, so the result is a
// closed shape with no holes or gaps.
export function inflate(
  mask: Mask,
  options: InflateOptions = DEFAULT_INFLATE_OPTIONS,
): InflatedMesh {
  const flat = buildMesh(mask, { spacing: options.spacing, margin: 1, tolerance: 0.5 });
  const { width, height } = mask;
  const flatPoints = Array.from(flat.positions);
  const triangleList = Array.from(flat.indices);

  // Outline points are on a triangle side that only one triangle uses.
  const uses = new Map<string, number>();
  const key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
  for (let t = 0; t < triangleList.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = triangleList[t + k]!;
      const b = triangleList[t + ((k + 1) % 3)]!;
      uses.set(key(a, b), (uses.get(key(a, b)) ?? 0) + 1);
    }
  }
  const rim = new Set<number>();
  for (const [edge, count] of uses) {
    if (count !== 1) continue;
    const [a, b] = edge.split(',').map(Number);
    rim.add(a!);
    rim.add(b!);
  }

  // An inside side that joins two outline points would be shared by the front
  // and the back, which would leave the shape open there. Such sides get a
  // middle point, which (not being on the outline) gets its own front and back.
  for (const [edge, count] of uses) {
    if (count !== 2) continue;
    const [a, b] = edge.split(',').map(Number) as [number, number];
    if (!rim.has(a) || !rim.has(b)) continue;
    const middle = flatPoints.length / 2;
    flatPoints.push(
      (flatPoints[a * 2]! + flatPoints[b * 2]!) / 2,
      (flatPoints[a * 2 + 1]! + flatPoints[b * 2 + 1]!) / 2,
    );
    for (let t = triangleList.length - 3; t >= 0; t -= 3) {
      const tri = triangleList.slice(t, t + 3);
      for (let k = 0; k < 3; k++) {
        const p = tri[k]!;
        const q = tri[(k + 1) % 3]!;
        const r = tri[(k + 2) % 3]!;
        if ((p === a && q === b) || (p === b && q === a)) {
          triangleList.splice(t, 3, p, middle, r, middle, q, r);
          break;
        }
      }
    }
  }

  const n = flatPoints.length / 2;
  const triangles = triangleList;
  const onRim = new Uint8Array(n);
  for (const i of rim) onRim[i] = 1;

  const distance = distanceInside(mask);
  const depthAt = (x: number, y: number): number => {
    // The distance picture is per pixel. Sample it at the nearest pixel centre.
    const px = Math.min(width - 1, Math.max(0, Math.floor(x)));
    const py = Math.min(height - 1, Math.max(0, Math.floor(y)));
    return distance[py * width + px]!;
  };
  const depths = new Float32Array(n);
  let deepest = 0;
  for (let i = 0; i < n; i++) {
    const d = onRim[i] === 1 ? 0 : depthAt(flatPoints[i * 2]!, flatPoints[i * 2 + 1]!);
    depths[i] = d;
    deepest = Math.max(deepest, d);
  }
  // A rounded profile: steep at the outline and flat in the middle.
  const lift = (d: number) => (deepest === 0 ? 0 : options.puff * Math.sqrt(d * deepest));

  const backOf = new Int32Array(n);
  let total = n;
  for (let i = 0; i < n; i++) backOf[i] = onRim[i] === 1 ? i : total++;

  const positions = new Float32Array(total * 3);
  const uvs = new Float32Array(total * 2);
  let rimPoints = 0;
  let thickest = 0;
  for (let i = 0; i < n; i++) {
    const x = flatPoints[i * 2]!;
    const y = flatPoints[i * 2 + 1]!;
    const z = lift(depths[i]!);
    thickest = Math.max(thickest, z);
    if (onRim[i] === 1) rimPoints++;
    for (const [index, sign] of [
      [i, 1],
      [backOf[i]!, -1],
    ] as const) {
      positions[index * 3] = x;
      positions[index * 3 + 1] = -y;
      positions[index * 3 + 2] = z * sign;
      uvs[index * 2] = x / width;
      uvs[index * 2 + 1] = 1 - y / height;
    }
  }

  // Front triangles face the viewer (+z), back triangles face away.
  const indices = new Uint32Array(triangles.length * 2);
  for (let t = 0; t < triangles.length; t += 3) {
    let a = triangles[t]!;
    let b = triangles[t + 1]!;
    const c = triangles[t + 2]!;
    // Turning direction in the x-right, y-up frame.
    const ax = positions[a * 3]!;
    const ay = positions[a * 3 + 1]!;
    const cross =
      (positions[b * 3]! - ax) * (positions[c * 3 + 1]! - ay) -
      (positions[b * 3 + 1]! - ay) * (positions[c * 3]! - ax);
    if (cross < 0) [a, b] = [b, a];
    indices.set([a, b, c], t);
    indices.set([backOf[a]!, backOf[c]!, backOf[b]!], triangles.length + t);
  }

  return { positions, uvs, indices, width, height, rimPoints, thickest };
}

// Every triangle side must be used by exactly two triangles, once in each
// direction, for the shape to be closed and to face outwards everywhere.
export function isClosedShape(indices: ArrayLike<number>): boolean {
  const directed = new Map<string, number>();
  for (let t = 0; t < indices.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = indices[t + k]!;
      const b = indices[t + ((k + 1) % 3)]!;
      const id = `${a},${b}`;
      directed.set(id, (directed.get(id) ?? 0) + 1);
    }
  }
  for (const [id, count] of directed) {
    if (count !== 1) return false;
    const [a, b] = id.split(',');
    if (directed.get(`${b},${a}`) !== 1) return false;
  }
  return true;
}
