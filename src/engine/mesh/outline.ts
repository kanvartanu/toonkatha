import type { Point } from '../../formats/common';

// A yes/no picture: 1 where the character is, 0 where it is see-through.
export interface Mask {
  width: number;
  height: number;
  data: Uint8Array;
}

// A closed outline, in pixel-corner coordinates. The last point joins the first.
export type Loop = Point[];

export function createMask(width: number, height: number): Mask {
  if (!(Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0)) {
    throw new Error(`createMask: size must be positive whole numbers, got ${width}x${height}`);
  }
  return { width, height, data: new Uint8Array(width * height) };
}

export function isInside(mask: Mask, x: number, y: number): boolean {
  const px = Math.floor(x);
  const py = Math.floor(y);
  if (px < 0 || py < 0 || px >= mask.width || py >= mask.height) return false;
  return mask.data[py * mask.width + px] === 1;
}

export function maskFromAlpha(
  rgba: ArrayLike<number>,
  width: number,
  height: number,
  threshold = 8,
): Mask {
  if (rgba.length !== width * height * 4) {
    throw new Error(`maskFromAlpha: expected ${width * height * 4} values, got ${rgba.length}`);
  }
  const mask = createMask(width, height);
  for (let i = 0; i < width * height; i++) {
    mask.data[i] = (rgba[i * 4 + 3] ?? 0) > threshold ? 1 : 0;
  }
  return mask;
}

export function countInside(mask: Mask): number {
  let count = 0;
  for (const value of mask.data) count += value;
  return count;
}

// Grows the shape by `radius` pixels in every direction (a square brush).
export function growMask(mask: Mask, radius: number): Mask {
  if (radius <= 0) return { ...mask, data: mask.data.slice() };
  const { width, height } = mask;
  const across = createMask(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask.data[y * width + x] !== 1) continue;
      const from = Math.max(0, x - radius);
      const to = Math.min(width - 1, x + radius);
      across.data.fill(1, y * width + from, y * width + to + 1);
    }
  }
  const result = createMask(width, height);
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      if (across.data[y * width + x] !== 1) continue;
      const from = Math.max(0, y - radius);
      const to = Math.min(height - 1, y + radius);
      for (let yy = from; yy <= to; yy++) result.data[yy * width + x] = 1;
    }
  }
  return result;
}

const key = (x: number, y: number) => `${x},${y}`;

interface Edge {
  from: Point;
  to: Point;
  used: boolean;
}

// Traces every outline along pixel edges, keeping the shape on the right-hand
// side while walking (on screen, with y pointing down). Outer outlines and
// holes come out with opposite signs of loopArea. Pixels that only touch at a
// corner are kept as separate outlines.
export function traceOutlines(mask: Mask): Loop[] {
  const { width, height } = mask;
  const starts = new Map<string, Edge[]>();
  const add = (fx: number, fy: number, tx: number, ty: number) => {
    const edge: Edge = { from: { x: fx, y: fy }, to: { x: tx, y: ty }, used: false };
    const list = starts.get(key(fx, fy));
    if (list) list.push(edge);
    else starts.set(key(fx, fy), [edge]);
  };
  const inside = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && mask.data[y * width + x] === 1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!inside(x, y)) continue;
      if (!inside(x, y - 1)) add(x, y, x + 1, y);
      if (!inside(x + 1, y)) add(x + 1, y, x + 1, y + 1);
      if (!inside(x, y + 1)) add(x + 1, y + 1, x, y + 1);
      if (!inside(x - 1, y)) add(x, y + 1, x, y);
    }
  }

  const loops: Loop[] = [];
  for (const list of starts.values()) {
    for (const first of list) {
      if (first.used) continue;
      const loop: Loop = [];
      let edge: Edge | undefined = first;
      while (edge && !edge.used) {
        edge.used = true;
        loop.push(edge.from);
        edge = nextEdge(starts.get(key(edge.to.x, edge.to.y)) ?? [], edge);
      }
      loops.push(removeStraightPoints(loop));
    }
  }
  return loops;
}

function nextEdge(candidates: Edge[], incoming: Edge): Edge | undefined {
  const open = candidates.filter((edge) => !edge.used);
  if (open.length <= 1) return open[0];
  // Where two outlines touch at a corner, turn right to stay with this pixel.
  const dx = incoming.to.x - incoming.from.x;
  const dy = incoming.to.y - incoming.from.y;
  return (
    open.find((edge) => edge.to.x - edge.from.x === -dy && edge.to.y - edge.from.y === dx) ??
    open[0]
  );
}

function removeStraightPoints(loop: Loop): Loop {
  return loop.filter((point, index) => {
    const prev = loop[(index - 1 + loop.length) % loop.length] as Point;
    const next = loop[(index + 1) % loop.length] as Point;
    return (point.x - prev.x) * (next.y - point.y) !== (point.y - prev.y) * (next.x - point.x);
  });
}

// Positive for outlines traced around the shape, negative for holes.
export function loopArea(loop: Loop): number {
  let sum = 0;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i] as Point;
    const b = loop[(i + 1) % loop.length] as Point;
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function simplifyOpen(points: Point[], tolerance: number): Point[] {
  if (points.length <= 2) return points;
  const first = points[0] as Point;
  const last = points[points.length - 1] as Point;
  let farthest = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const distance = distanceToSegment(points[i] as Point, first, last);
    if (distance > farthest) {
      farthest = distance;
      index = i;
    }
  }
  if (farthest <= tolerance) return [first, last];
  const left = simplifyOpen(points.slice(0, index + 1), tolerance);
  const right = simplifyOpen(points.slice(index), tolerance);
  return [...left.slice(0, -1), ...right];
}

// Douglas-Peucker on a closed outline: no point moves more than `tolerance`.
export function simplifyLoop(loop: Loop, tolerance: number): Loop {
  if (loop.length <= 4) return loop.slice();
  const start = loop[0] as Point;
  let far = 0;
  let farIndex = 0;
  loop.forEach((point, index) => {
    const distance = Math.hypot(point.x - start.x, point.y - start.y);
    if (distance > far) {
      far = distance;
      farIndex = index;
    }
  });
  const first = simplifyOpen(loop.slice(0, farIndex + 1), tolerance);
  const second = simplifyOpen([...loop.slice(farIndex), start], tolerance);
  const result = [...first.slice(0, -1), ...second.slice(0, -1)];
  return result.length >= 3 ? result : loop.slice();
}

export function loopLength(loop: Loop): number {
  let length = 0;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i] as Point;
    const b = loop[(i + 1) % loop.length] as Point;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return length;
}

// Keeps every corner and adds points along long sides, so no two neighbouring
// points are more than `spacing` apart. Corners are never cut off.
export function densifyLoop(loop: Loop, spacing: number): Loop {
  if (!(spacing > 0)) throw new Error('densifyLoop: spacing must be positive');
  const result: Loop = [];
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i] as Point;
    const b = loop[(i + 1) % loop.length] as Point;
    const pieces = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / spacing));
    for (let p = 0; p < pieces; p++) {
      result.push({ x: a.x + ((b.x - a.x) * p) / pieces, y: a.y + ((b.y - a.y) * p) / pieces });
    }
  }
  return result;
}
