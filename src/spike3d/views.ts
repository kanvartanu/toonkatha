import * as THREE from 'three';
import { median } from './inflate';

// 3D TEST (spike): a 3D character built from a sheet of views (front, back and
// side, left to right, on a plain light background), fully on the device.
//
// 1. Find each view on the sheet.
// 2. Carve a rounded shape: every height of the back view's outline gives the
//    width, and the side view's outline gives the depth. Body slices are ovals
//    of that width and depth; arms and legs are round.
// 3. Paint it: each part of the surface takes its colour from the view that
//    faces it best (front, back or side).
// 4. Put a standard human skeleton (Mixamo names) inside, placed from the
//    outline's proportions, and attach the skin to it.
//
// What it can't do: hollows that no outline shows (under the chin, the dip of
// the eyes) come out filled in, and the face is painted, not sculpted.

export interface Sheet {
  rgba: ArrayLike<number>;
  width: number;
  height: number;
}

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  area: number;
}

// 1 where a figure is, 0 for the paper. The paper is found from the sheet's
// edge, so light parts a figure surrounds (white shoes, the whites of eyes)
// stay part of it.
export function figureMask(sheet: Sheet, tolerance = 24, minHoleShare = 0.0012): Uint8Array {
  const { rgba, width, height } = sheet;
  const edge: number[][] = [[], [], []];
  const take = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    for (let c = 0; c < 3; c++) edge[c]!.push(rgba[i + c] ?? 0);
  };
  for (let x = 0; x < width; x++) {
    take(x, 0);
    take(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    take(0, y);
    take(width - 1, y);
  }
  const paper = edge.map(median) as [number, number, number];
  const isPaper = (i: number) =>
    (rgba[i * 4 + 3] ?? 255) < 8 ||
    Math.abs((rgba[i * 4] ?? 0) - paper[0]) +
      Math.abs((rgba[i * 4 + 1] ?? 0) - paper[1]) +
      Math.abs((rgba[i * 4 + 2] ?? 0) - paper[2]) <=
      tolerance;
  const background = new Uint8Array(width * height);
  const stack: number[] = [];
  const push = (i: number) => {
    if (background[i] === 0 && isPaper(i)) {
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
  const fill = () => {
    while (stack.length > 0) {
      const i = stack.pop()!;
      const x = i % width;
      if (x > 0) push(i - 1);
      if (x < width - 1) push(i + 1);
      if (i >= width) push(i - width);
      if (i < width * (height - 1)) push(i + width);
    }
  };
  fill();

  // Paper the figure surrounds is still paper when it's big, like the gap
  // between the legs closed off by a floor shadow. Small light areas, like the
  // whites of the eyes, stay part of the figure.
  const bigHole = Math.max(64, Math.round(width * height * minHoleShare));
  const seen = new Uint8Array(width * height);
  for (let start = 0; start < seen.length; start++) {
    if (background[start] === 1 || seen[start] === 1 || !isPaper(start)) continue;
    const region: number[] = [];
    const queue = [start];
    seen[start] = 1;
    while (queue.length > 0) {
      const i = queue.pop()!;
      region.push(i);
      const x = i % width;
      for (const j of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
        if (j < 0 || j >= seen.length || seen[j] === 1 || background[j] === 1 || !isPaper(j))
          continue;
        seen[j] = 1;
        queue.push(j);
      }
    }
    if (region.length >= bigHole) {
      for (const i of region) background[i] = 1;
    }
  }

  const mask = new Uint8Array(width * height);
  for (let i = 0; i < mask.length; i++) mask[i] = background[i] === 1 ? 0 : 1;
  return mask;
}

// The figures on the sheet, left to right: the tall ones only, so small extras
// (such as a cap drawn on its own) are left out.
export function findFigures(mask: Uint8Array, width: number, height: number): Box[] {
  const label = new Int32Array(width * height).fill(-1);
  const boxes: Box[] = [];
  const stack: number[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (mask[start] !== 1 || label[start] !== -1) continue;
    const id = boxes.length;
    const box: Box = { x0: width, y0: height, x1: 0, y1: 0, area: 0 };
    label[start] = id;
    stack.push(start);
    while (stack.length > 0) {
      const i = stack.pop()!;
      const x = i % width;
      const y = (i - x) / width;
      box.area++;
      box.x0 = Math.min(box.x0, x);
      box.y0 = Math.min(box.y0, y);
      box.x1 = Math.max(box.x1, x + 1);
      box.y1 = Math.max(box.y1, y + 1);
      for (const j of [i - 1, i + 1, i - width, i + width]) {
        if (j < 0 || j >= mask.length) continue;
        if ((j === i - 1 && x === 0) || (j === i + 1 && x === width - 1)) continue;
        if (mask[j] === 1 && label[j] === -1) {
          label[j] = id;
          stack.push(j);
        }
      }
    }
    boxes.push(box);
  }
  const big = boxes.filter((b) => b.area >= width * height * 0.004);
  const tallest = Math.max(0, ...big.map((b) => b.y1 - b.y0));
  return big.filter((b) => b.y1 - b.y0 >= tallest * 0.75).sort((a, b) => a.x0 - b.x0);
}

// One view of the figure, in the character's units: height 0 at the feet and
// 1 at the top, and "across" measured from the middle of the body.
export interface View {
  box: Box;
  mask: Uint8Array;
  sheetWidth: number;
  sheetHeight: number;
  // Pixel column of the body's middle.
  centre: number;
  // Pixels per unit.
  scale: number;
  // +1 when "across" grows to the right in the picture, -1 when to the left.
  direction: 1 | -1;
}

function runsInRow(mask: Uint8Array, sheetWidth: number, box: Box, y: number): [number, number][] {
  const runs: [number, number][] = [];
  let start = -1;
  for (let x = box.x0; x <= box.x1; x++) {
    const inside = x < box.x1 && mask[y * sheetWidth + x] === 1;
    if (inside && start < 0) start = x;
    if (!inside && start >= 0) {
      runs.push([start, x]);
      start = -1;
    }
  }
  return runs;
}

export function makeView(
  mask: Uint8Array,
  sheetWidth: number,
  sheetHeight: number,
  box: Box,
  direction: 1 | -1,
): View {
  // The body's middle: the middle of the widest stretch in each row, over the
  // lower body (below the arms' reach, above the feet), where nothing waves.
  const middles: number[] = [];
  const h = box.y1 - box.y0;
  for (let y = Math.round(box.y0 + h * 0.62); y < box.y0 + h * 0.8; y++) {
    const runs = runsInRow(mask, sheetWidth, box, y);
    let widest: [number, number] | null = null;
    for (const run of runs) if (!widest || run[1] - run[0] > widest[1] - widest[0]) widest = run;
    if (widest) middles.push((widest[0] + widest[1]) / 2);
  }
  const centre = middles.length > 0 ? median(middles) : (box.x0 + box.x1) / 2;
  return { box, mask, sheetWidth, sheetHeight, centre, scale: h, direction };
}

// From the character's units to the picture's pixels.
export function toPixel(view: View, across: number, up: number): { x: number; y: number } {
  return {
    x: view.centre + view.direction * across * view.scale,
    y: view.box.y1 - up * view.scale,
  };
}

export function insideView(view: View, across: number, up: number): boolean {
  const { x, y } = toPixel(view, across, up);
  const px = Math.floor(x);
  const py = Math.floor(y);
  if (px < view.box.x0 || px >= view.box.x1 || py < view.box.y0 || py >= view.box.y1) return false;
  return view.mask[py * view.sheetWidth + px] === 1;
}

// The stretches of the outline at a height, in units across, smallest first.
export function runsAt(view: View, up: number): [number, number][] {
  const y = Math.floor(view.box.y1 - up * view.scale);
  if (y < view.box.y0 || y >= view.box.y1) return [];
  return runsInRow(view.mask, view.sheetWidth, view.box, y)
    .map(([a, b]): [number, number] => {
      const u0 = ((a - view.centre) / view.scale) * view.direction;
      const u1 = ((b - view.centre) / view.scale) * view.direction;
      return [Math.min(u0, u1), Math.max(u0, u1)];
    })
    .sort((p, q) => p[0] - q[0]);
}

function runHolding(runs: [number, number][], value: number): [number, number] | null {
  for (const run of runs) if (run[0] <= value && value <= run[1]) return run;
  return null;
}

function nearestRun(runs: [number, number][], value: number): [number, number] | null {
  let best: [number, number] | null = null;
  let bestDistance = Infinity;
  for (const run of runs) {
    const d = value < run[0] ? run[0] - value : value > run[1] ? value - run[1] : 0;
    if (d < bestDistance) {
      bestDistance = d;
      best = run;
    }
  }
  return best;
}

export interface Grid {
  nx: number;
  ny: number;
  nz: number;
  cell: number;
  origin: [number, number, number];
  field: Float32Array<ArrayBufferLike>;
}

// Step 2: the rounded shape, as a filled grid (1 inside, 0 outside).
// Below the crotch only the two legs are kept, and the lowest sliver (where a
// soft floor shadow joins the feet) copies the row just above it.
export const FLOOR_SHADOW = 0.05;

export function carve(back: View, side: View, rows = 140, crotch = 0): Grid {
  const cell = 1 / rows;
  let maxX = 0;
  let minZ = 0;
  let maxZ = 0;
  for (let j = 0; j < rows; j++) {
    const up = (j + 0.5) * cell;
    for (const [a, b] of runsAt(back, up)) maxX = Math.max(maxX, Math.abs(a), Math.abs(b));
    for (const [a, b] of runsAt(side, up)) {
      minZ = Math.min(minZ, a);
      maxZ = Math.max(maxZ, b);
    }
  }
  const pad = 3;
  const nx = Math.ceil((2 * maxX) / cell) + 2 * pad;
  const ny = rows + 2 * pad;
  const nz = Math.ceil((maxZ - minZ) / cell) + 2 * pad;
  const origin: [number, number, number] = [-maxX - pad * cell, -pad * cell, minZ - pad * cell];
  const field = new Float32Array(nx * ny * nz);
  for (let j = 0; j < ny; j++) {
    const up = origin[1] + (j + 0.5) * cell;
    if (up < 0 || up > 1) continue;
    const sample = Math.max(up, FLOOR_SHADOW);
    let across = runsAt(back, sample);
    if (sample < crotch) across = across.filter((run) => !(run[0] <= 0 && 0 <= run[1]));
    const depth = nearestRun(runsAt(side, sample), 0);
    if (!depth || across.length === 0) continue;
    const cz = (depth[0] + depth[1]) / 2;
    const hd = (depth[1] - depth[0]) / 2;
    const body = runHolding(across, 0);
    for (const run of across) {
      const cx = (run[0] + run[1]) / 2;
      const hw = Math.max(cell, (run[1] - run[0]) / 2);
      // The body is an oval as deep as the side view; arms and legs are round.
      const d = Math.max(cell, run === body ? hd : Math.min(hd, hw));
      for (let i = 0; i < nx; i++) {
        const x = origin[0] + (i + 0.5) * cell;
        const ex = (x - cx) / hw;
        if (ex * ex > 1) continue;
        for (let k = 0; k < nz; k++) {
          const z = origin[2] + (k + 0.5) * cell;
          const ez = (z - cz) / d;
          if (ex * ex + ez * ez <= 1) field[(k * ny + j) * nx + i] = 1;
        }
      }
    }
  }
  return { nx, ny, nz, cell, origin, field };
}

// Softens the grid, so the surface comes out smooth instead of blocky.
export function soften(grid: Grid, passes = 2): void {
  const { nx, ny, nz } = grid;
  let a: Float32Array = grid.field;
  let b: Float32Array = new Float32Array(a.length);
  const strides = [1, nx, nx * ny];
  const sizes = [nx, ny, nz];
  for (let pass = 0; pass < passes; pass++) {
    for (let axis = 0; axis < 3; axis++) {
      const s = strides[axis]!;
      const n = sizes[axis]!;
      for (let i = 0; i < a.length; i++) {
        const pos = Math.floor(i / s) % n;
        const left = pos > 0 ? a[i - s]! : 0;
        const right = pos < n - 1 ? a[i + s]! : 0;
        b[i] = (left + a[i]! + right) / 3;
      }
      [a, b] = [b, a];
    }
  }
  grid.field = a;
}

// The surface where the grid crosses 0.5, as triangles ("surface nets": one
// point per grid cube the surface passes through, joined into squares).
export function surface(grid: Grid, iso = 0.5): { positions: Float32Array; indices: Uint32Array } {
  const { nx, ny, nz, cell, origin, field } = grid;
  const at = (i: number, j: number, k: number) => field[(k * ny + j) * nx + i]!;
  const cubeIndex = new Int32Array(nx * ny * nz).fill(-1);
  const positions: number[] = [];
  const corner = (c: number): [number, number, number] => [c & 1, (c >> 1) & 1, (c >> 2) & 1];
  const edges: [number, number][] = [];
  for (let a = 0; a < 8; a++) {
    for (let b = a + 1; b < 8; b++) {
      const d = a ^ b;
      if (d === 1 || d === 2 || d === 4) edges.push([a, b]);
    }
  }
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const values: number[] = [];
        let insideCount = 0;
        for (let c = 0; c < 8; c++) {
          const [di, dj, dk] = corner(c);
          const v = at(i + di, j + dj, k + dk);
          values.push(v);
          if (v > iso) insideCount++;
        }
        if (insideCount === 0 || insideCount === 8) continue;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let count = 0;
        for (const [a, b] of edges) {
          const va = values[a]!;
          const vb = values[b]!;
          if (va > iso === vb > iso) continue;
          const t = (iso - va) / (vb - va);
          const pa = corner(a);
          const pb = corner(b);
          sx += pa[0] + (pb[0] - pa[0]) * t;
          sy += pa[1] + (pb[1] - pa[1]) * t;
          sz += pa[2] + (pb[2] - pa[2]) * t;
          count++;
        }
        cubeIndex[(k * ny + j) * nx + i] = positions.length / 3;
        positions.push(
          origin[0] + (i + 0.5 + sx / count) * cell,
          origin[1] + (j + 0.5 + sy / count) * cell,
          origin[2] + (k + 0.5 + sz / count) * cell,
        );
      }
    }
  }
  const indices: number[] = [];
  const cube = (i: number, j: number, k: number) => cubeIndex[(k * ny + j) * nx + i]!;
  const p = (index: number, axis: number) => positions[index * 3 + axis]!;
  // Each square faces the way out of the shape: from the inside sample towards
  // the outside one along the crossed grid edge.
  const quad = (a: number, b: number, c: number, d: number, axis: number, outwards: number) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    const u = [p(c, 0) - p(a, 0), p(c, 1) - p(a, 1), p(c, 2) - p(a, 2)];
    const v = [p(d, 0) - p(b, 0), p(d, 1) - p(b, 1), p(d, 2) - p(b, 2)];
    const normal = [
      u[1]! * v[2]! - u[2]! * v[1]!,
      u[2]! * v[0]! - u[0]! * v[2]!,
      u[0]! * v[1]! - u[1]! * v[0]!,
    ];
    if (normal[axis]! * outwards < 0) indices.push(a, d, c, a, c, b);
    else indices.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const v = at(i, j, k) > iso;
        // Along x: the four cubes around the edge from (i,j,k) to (i+1,j,k).
        if (i < nx - 1 && v !== at(i + 1, j, k) > iso) {
          quad(
            cube(i, j - 1, k - 1),
            cube(i, j, k - 1),
            cube(i, j, k),
            cube(i, j - 1, k),
            0,
            v ? 1 : -1,
          );
        }
        if (j < ny - 1 && v !== at(i, j + 1, k) > iso) {
          quad(
            cube(i - 1, j, k - 1),
            cube(i - 1, j, k),
            cube(i, j, k),
            cube(i, j, k - 1),
            1,
            v ? 1 : -1,
          );
        }
        if (k < nz - 1 && v !== at(i, j, k + 1) > iso) {
          quad(
            cube(i - 1, j - 1, k),
            cube(i, j - 1, k),
            cube(i, j, k),
            cube(i - 1, j, k),
            2,
            v ? 1 : -1,
          );
        }
      }
    }
  }
  const result = { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
  // Make every triangle face outwards: the enclosed volume must be positive.
  if (signedVolume(result.positions, result.indices) < 0) {
    for (let t = 0; t < result.indices.length; t += 3) {
      const b = result.indices[t + 1]!;
      result.indices[t + 1] = result.indices[t + 2]!;
      result.indices[t + 2] = b;
    }
  }
  return result;
}

export function signedVolume(positions: ArrayLike<number>, indices: ArrayLike<number>): number {
  let volume = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t]! * 3;
    const b = indices[t + 1]! * 3;
    const c = indices[t + 2]! * 3;
    const ax = positions[a]!;
    const ay = positions[a + 1]!;
    const az = positions[a + 2]!;
    const bx = positions[b]!;
    const by = positions[b + 1]!;
    const bz = positions[b + 2]!;
    const cx = positions[c]!;
    const cy = positions[c + 1]!;
    const cz = positions[c + 2]!;
    volume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  return volume;
}

// Step 4: where the joints are, measured from the back view's outline.
export interface Proportions {
  crotch: number;
  armTop: number;
  handBottom: number;
  shoulder: number;
  neck: number;
  shoulderX: number;
  armX: number;
  legX: number;
  bodyHalfWidth: (up: number) => number;
  // Half the thickness of an arm, a leg and the head.
  armHalf: number;
  legHalf: number;
  headHalf: number;
}

export function measure(back: View): Proportions {
  const steps = 200;
  let crotch = 0.3;
  for (let s = 0; s < steps; s++) {
    // Start above the shoes: a floor shadow can join the feet at the very bottom.
    const up = 0.1 + (s / steps) * 0.5;
    if (runHolding(runsAt(back, up), 0)) {
      crotch = up;
      break;
    }
  }
  const bodyHalfWidth = (up: number) => {
    const body = runHolding(runsAt(back, up), 0);
    return body ? Math.max(Math.abs(body[0]), Math.abs(body[1])) : 0;
  };
  // The neck: the narrowest part of the body between the hips and the top
  // fifth. Found first, so ears (which stick out from the head) are never
  // taken for arms.
  let neck = 0.8;
  let narrowest = Infinity;
  for (let s = 0; s <= steps; s++) {
    const up = crotch + 0.1 + (s / steps) * (0.85 - crotch - 0.1);
    const w = bodyHalfWidth(up);
    if (w > 0 && w < narrowest) {
      narrowest = w;
      neck = up;
    }
  }
  // Rows below the neck where the arms are separate from the body: a stretch
  // on each side.
  let armTop = -1;
  let handBottom = -1;
  let armX = 0;
  const armWidths: number[] = [];
  for (let s = 0; s < steps; s++) {
    const up = crotch + (s / steps) * (neck - crotch);
    const runs = runsAt(back, up);
    const body = runHolding(runs, 0);
    if (!body) continue;
    const left = runs.some((r) => r[1] < body[0]);
    const right = runs.some((r) => r[0] > body[1]);
    if (left && right) {
      if (handBottom < 0) handBottom = up;
      armTop = up;
      const outer = runs.filter((r) => r[0] > body[1]);
      if (outer[0]) {
        armX = Math.max(armX, (outer[0][0] + outer[0][1]) / 2);
        armWidths.push((outer[0][1] - outer[0][0]) / 2);
      }
    }
  }
  if (armTop < 0) {
    armTop = crotch + 0.25;
    handBottom = crotch + 0.05;
  }
  const shoulder = Math.min(neck - 0.03, armTop + 0.04);
  // The typical arm thickness: the widest rows are where the sleeve meets the body.
  const armHalf = armWidths.length > 0 ? median(armWidths) : 0.03;
  let legX = 0.06;
  const legRuns = runsAt(back, crotch * 0.5).filter((r) => r[0] > 0);
  let legHalf = 0.05;
  if (legRuns[0]) {
    legX = (legRuns[0][0] + legRuns[0][1]) / 2;
    legHalf = (legRuns[0][1] - legRuns[0][0]) / 2;
  }
  const shoulderX = Math.max(bodyHalfWidth(shoulder - 0.02) * 0.85, armX * 0.8);
  const headHalf = Math.max(0.05, bodyHalfWidth(neck + (1 - neck) * 0.4));
  return {
    crotch,
    armTop,
    handBottom,
    shoulder,
    neck,
    shoulderX,
    armX,
    legX,
    bodyHalfWidth,
    armHalf,
    legHalf,
    headHalf,
  };
}

const BONES = [
  'Hips',
  'Spine',
  'Spine1',
  'Spine2',
  'Neck',
  'Head',
  'LeftArm',
  'LeftForeArm',
  'LeftHand',
  'RightArm',
  'RightForeArm',
  'RightHand',
  'LeftUpLeg',
  'LeftLeg',
  'LeftFoot',
  'RightUpLeg',
  'RightLeg',
  'RightFoot',
] as const;
type BoneName = (typeof BONES)[number];

const PARENT: Record<BoneName, BoneName | null> = {
  Hips: null,
  Spine: 'Hips',
  Spine1: 'Spine',
  Spine2: 'Spine1',
  Neck: 'Spine2',
  Head: 'Neck',
  LeftArm: 'Spine2',
  LeftForeArm: 'LeftArm',
  LeftHand: 'LeftForeArm',
  RightArm: 'Spine2',
  RightForeArm: 'RightArm',
  RightHand: 'RightForeArm',
  LeftUpLeg: 'Hips',
  LeftLeg: 'LeftUpLeg',
  LeftFoot: 'LeftLeg',
  RightUpLeg: 'Hips',
  RightLeg: 'RightUpLeg',
  RightFoot: 'RightLeg',
};

export function jointPositions(p: Proportions): Record<BoneName, [number, number, number]> {
  const hips = p.crotch + 0.04;
  const spineStep = (p.shoulder - 0.03 - hips) / 3;
  const elbow = (p.shoulder + p.handBottom) / 2;
  const wrist = p.handBottom + 0.06;
  const knee = p.crotch * 0.5;
  // The character's left is +x.
  const pos: Partial<Record<BoneName, [number, number, number]>> = {
    Hips: [0, hips, 0],
    Spine: [0, hips + spineStep, 0],
    Spine1: [0, hips + spineStep * 2, 0],
    Spine2: [0, hips + spineStep * 3, 0],
    Neck: [0, p.neck - 0.015, 0],
    Head: [0, p.neck + 0.015, 0],
  };
  for (const [side, sign] of [
    ['Left', 1],
    ['Right', -1],
  ] as const) {
    pos[`${side}Arm`] = [sign * p.shoulderX, p.shoulder, 0];
    pos[`${side}ForeArm`] = [sign * (p.shoulderX + p.armX) * 0.5, elbow, 0];
    pos[`${side}Hand`] = [sign * p.armX, wrist, 0];
    pos[`${side}UpLeg`] = [sign * p.legX, p.crotch, 0];
    pos[`${side}Leg`] = [sign * p.legX, knee, 0];
    pos[`${side}Foot`] = [sign * p.legX, 0.06, 0];
  }
  return pos as Record<BoneName, [number, number, number]>;
}

// Each bone as a line from its joint to the next one, with how thick that part
// of the body is.
export interface BoneSegment {
  bone: BoneName;
  from: [number, number, number];
  to: [number, number, number];
  radius: number;
}

export function boneSegments(
  p: Proportions,
  joints: Record<BoneName, [number, number, number]>,
): BoneSegment[] {
  const torso = (up: number) => Math.max(0.04, p.bodyHalfWidth(up) * 0.9);
  // The chest is measured just under the armpits: higher up the arms join the
  // outline and would make the chest look wider than it is.
  const chest = torso(Math.min(p.armTop - 0.01, joints.Spine1[1]));
  const segs: BoneSegment[] = [
    // Shorts and skirts are wide, so the hips get their full width.
    { bone: 'Hips', from: [0, p.crotch, 0], to: joints.Spine, radius: torso(joints.Hips[1]) / 0.9 },
    { bone: 'Spine', from: joints.Spine, to: joints.Spine1, radius: torso(joints.Spine1[1]) },
    { bone: 'Spine1', from: joints.Spine1, to: joints.Spine2, radius: chest },
    { bone: 'Spine2', from: joints.Spine2, to: joints.Neck, radius: chest },
    {
      bone: 'Neck',
      from: joints.Neck,
      to: joints.Head,
      radius: Math.max(0.04, p.bodyHalfWidth(p.neck)),
    },
    { bone: 'Head', from: joints.Head, to: [0, 1, 0], radius: p.headHalf },
  ];
  for (const [side, sign] of [
    ['Left', 1],
    ['Right', -1],
  ] as const) {
    segs.push(
      {
        bone: `${side}Arm`,
        from: joints[`${side}Arm`],
        to: joints[`${side}ForeArm`],
        // Sleeves make the upper arm thicker than the forearm.
        radius: p.armHalf * 1.6,
      },
      {
        bone: `${side}ForeArm`,
        from: joints[`${side}ForeArm`],
        to: joints[`${side}Hand`],
        radius: p.armHalf,
      },
      {
        bone: `${side}Hand`,
        from: joints[`${side}Hand`],
        to: [sign * p.armX, p.handBottom, 0],
        radius: p.armHalf * 1.2,
      },
      {
        bone: `${side}UpLeg`,
        from: joints[`${side}UpLeg`],
        to: joints[`${side}Leg`],
        radius: p.legHalf,
      },
      {
        bone: `${side}Leg`,
        from: joints[`${side}Leg`],
        to: joints[`${side}Foot`],
        radius: p.legHalf,
      },
      {
        bone: `${side}Foot`,
        from: joints[`${side}Foot`],
        to: [sign * p.legX, 0, 0.04],
        radius: p.legHalf * 1.3,
      },
    );
  }
  return segs;
}

function distanceToSegment(x: number, y: number, z: number, s: BoneSegment): number {
  const [ax, ay, az] = s.from;
  const dx = s.to[0] - ax;
  const dy = s.to[1] - ay;
  const dz = s.to[2] - az;
  const length2 = dx * dx + dy * dy + dz * dz;
  const t =
    length2 === 0
      ? 0
      : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / length2));
  return Math.hypot(x - (ax + dx * t), y - (ay + dy * t), z - (az + dz * t));
}

// Which bones move a point: the nearest bone, measured against how thick that
// part is (so the side of the t-shirt belongs to the thick body, not the thin
// arm next to it), blended with a second bone near joints.
export function skinFor(
  x: number,
  y: number,
  z: number,
  segments: BoneSegment[],
): [BoneName, number][] {
  const scored = segments
    .map((seg) => ({ bone: seg.bone, d: distanceToSegment(x, y, z, seg) / seg.radius }))
    .sort((a, b) => a.d - b.d);
  const first = scored[0]!;
  const second = scored[1];
  if (!second || second.d > first.d * 1.35 || !bonesMayTouch(first.bone, second.bone)) {
    return [[first.bone, 1]];
  }
  const w1 = 1 / Math.max(1e-6, first.d) ** 4;
  const w2 = 1 / Math.max(1e-6, second.d) ** 4;
  return [
    [first.bone, w1 / (w1 + w2)],
    [second.bone, w2 / (w1 + w2)],
  ];
}

// The body's parts, for deciding which may share a triangle.
type Part = 'body' | 'head' | 'leftArm' | 'rightArm' | 'leftLeg' | 'rightLeg';

export function partOf(bone: BoneName): Part {
  if (bone === 'Head' || bone === 'Neck') return 'head';
  if (bone.startsWith('Left') && /Arm|Hand/.test(bone)) return 'leftArm';
  if (bone.startsWith('Right') && /Arm|Hand/.test(bone)) return 'rightArm';
  if (bone.startsWith('Left')) return 'leftLeg';
  if (bone.startsWith('Right')) return 'rightLeg';
  return 'body';
}

// Where each part may join the body: arms at the chest, legs at the hips and
// the head at the top of the spine. Parts never join each other.
const JOINS: Record<Exclude<Part, 'body'>, BoneName[]> = {
  head: ['Spine2', 'Spine1'],
  leftArm: ['Spine2', 'Spine1'],
  rightArm: ['Spine2', 'Spine1'],
  leftLeg: ['Hips'],
  rightLeg: ['Hips'],
};

export function bonesMayTouch(a: BoneName, b: BoneName): boolean {
  const pa = partOf(a);
  const pb = partOf(b);
  if (pa === pb) return true;
  if (pa === 'body' && pb !== 'body') return JOINS[pb].includes(a);
  if (pb === 'body' && pa !== 'body') return JOINS[pa].includes(b);
  return false;
}

export interface FromViewsResult {
  scene: THREE.Group;
  triangles: number;
  proportions: Proportions;
}

// Steps 3 and 4: paint the surface from the views and put a skeleton in it.
export function buildFromViews(
  views: { front: View; back: View; side: View },
  picture: THREE.Texture,
  rows = 180,
): FromViewsResult {
  const p = measure(views.back);
  const grid = carve(views.back, views.side, rows, p.crotch);
  // One light pass: enough to smooth the steps, not enough to close the small
  // gap between a hanging hand and the hip.
  soften(grid, 1);
  const shape = surface(grid);
  const joints = jointPositions(p);

  // Paint: each triangle uses the view facing it best whose outline covers it.
  const { positions, indices } = shape;
  const sheetWidth = views.front.sheetWidth;
  const sheetHeight = views.front.sheetHeight;
  const choices: { view: View; across: (x: number, z: number) => number }[] = [
    { view: views.front, across: (x) => x },
    { view: views.back, across: (x) => x },
    { view: views.side, across: (_x, z) => z },
  ];
  const remap = new Map<number, number>();
  const outPositions: number[] = [];
  const outUvs: number[] = [];
  const outIndices: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let t = 0; t < indices.length; t += 3) {
    const ia = indices[t]!;
    const ib = indices[t + 1]!;
    const ic = indices[t + 2]!;
    a.fromArray(positions, ia * 3);
    b.fromArray(positions, ib * 3);
    c.fromArray(positions, ic * 3);
    n.subVectors(b, a).cross(c.clone().sub(a)).normalize();
    const mid = a.clone().add(b).add(c).divideScalar(3);
    const order = [
      // The front view is preferred, so the face stays clean on the sides of the head.
      { choice: 0, weight: n.z * 1.8 },
      { choice: 1, weight: -n.z },
      { choice: 2, weight: Math.abs(n.x) },
    ].sort((p1, p2) => p2.weight - p1.weight);
    let pick = order[0]!.choice;
    for (const { choice } of order) {
      const { view, across } = choices[choice]!;
      if (insideView(view, across(mid.x, mid.z), mid.y)) {
        pick = choice;
        break;
      }
    }
    for (const vertex of [ia, ib, ic]) {
      const key = vertex * 3 + pick;
      let index = remap.get(key);
      if (index === undefined) {
        index = outPositions.length / 3;
        remap.set(key, index);
        const x = positions[vertex * 3]!;
        const y = positions[vertex * 3 + 1]!;
        const z = positions[vertex * 3 + 2]!;
        outPositions.push(x, y, z);
        const { view, across } = choices[pick]!;
        const pixel = toPixel(view, across(x, z), y);
        outUvs.push(pixel.x / sheetWidth, 1 - pixel.y / sheetHeight);
      }
      outIndices.push(index);
    }
  }

  // Skeleton.
  const bones = new Map<BoneName, THREE.Bone>();
  for (const name of BONES) {
    const bone = new THREE.Bone();
    bone.name = `mixamorig${name}`;
    const parent = PARENT[name];
    const at = joints[name];
    const from = parent ? joints[parent] : [0, 0, 0];
    bone.position.set(at[0] - from[0]!, at[1] - from[1]!, at[2] - from[2]!);
    if (parent) bones.get(parent)!.add(bone);
    bones.set(name, bone);
  }
  const segments = boneSegments(p, joints);
  const count = outPositions.length / 3;
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const weights = skinFor(
      outPositions[i * 3]!,
      outPositions[i * 3 + 1]!,
      outPositions[i * 3 + 2]!,
      segments,
    );
    weights.forEach(([bone, w], k) => {
      skinIndex[i * 4 + k] = BONES.indexOf(bone);
      skinWeight[i * 4 + k] = w;
    });
  }

  // Triangles joining parts that never touch (a hand and the hip, the two legs)
  // are webs left by smoothing: they would stretch when a part moves.
  const kept: number[] = [];
  for (let t = 0; t < outIndices.length; t += 3) {
    const bones = [0, 1, 2].map((k) => BONES[skinIndex[outIndices[t + k]! * 4]!]!);
    if (
      bonesMayTouch(bones[0]!, bones[1]!) &&
      bonesMayTouch(bones[1]!, bones[2]!) &&
      bonesMayTouch(bones[0]!, bones[2]!)
    ) {
      kept.push(outIndices[t]!, outIndices[t + 1]!, outIndices[t + 2]!);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(outPositions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(outUvs, 2));
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  geometry.setIndex(kept);
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ map: picture, roughness: 0.62, metalness: 0 });
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = 'FromViews';
  mesh.add(bones.get('Hips')!);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(BONES.map((name) => bones.get(name)!)));
  const scene = new THREE.Group();
  scene.add(mesh);
  return { scene, triangles: kept.length / 3, proportions: p };
}

// Spreads each figure's edge colours a few pixels into the paper, so the
// paint never picks up the white background at the outline.
export function bleedColours(sheet: Sheet, mask: Uint8Array, passes = 6): Uint8ClampedArray {
  const { width, height } = sheet;
  const out = new Uint8ClampedArray(sheet.rgba as ArrayLike<number>);
  let filled = Uint8Array.from(mask);
  for (let pass = 0; pass < passes; pass++) {
    const next = Uint8Array.from(filled);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        if (filled[i] === 1) continue;
        let r = 0;
        let g = 0;
        let bl = 0;
        let k = 0;
        for (const j of [i - 1, i + 1, i - width, i + width]) {
          if (filled[j] === 1) {
            r += out[j * 4]!;
            g += out[j * 4 + 1]!;
            bl += out[j * 4 + 2]!;
            k++;
          }
        }
        if (k > 0) {
          out[i * 4] = r / k;
          out[i * 4 + 1] = g / k;
          out[i * 4 + 2] = bl / k;
          next[i] = 1;
        }
      }
    }
    filled = next;
  }
  return out;
}
