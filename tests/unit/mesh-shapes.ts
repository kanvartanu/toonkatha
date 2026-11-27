import { createMask, type Mask } from '../../src/engine/mesh/outline';

// Sample shapes for the mesh tests, drawn pixel by pixel.

export function drawShape(
  width: number,
  height: number,
  inside: (x: number, y: number) => boolean,
): Mask {
  const mask = createMask(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (inside(x + 0.5, y + 0.5)) mask.data[y * width + x] = 1;
    }
  }
  return mask;
}

const circle = (cx: number, cy: number, r: number) => (x: number, y: number) =>
  (x - cx) ** 2 + (y - cy) ** 2 <= r * r;

const box = (x0: number, y0: number, x1: number, y1: number) => (x: number, y: number) =>
  x >= x0 && x < x1 && y >= y0 && y < y1;

function star(cx: number, cy: number, outer: number, inner: number, spikes: number) {
  return (x: number, y: number) => {
    const angle = Math.atan2(y - cy, x - cx);
    const step = Math.PI / spikes;
    const k = Math.abs((((angle + Math.PI * 4) % (2 * step)) - step) / step);
    const limit = inner + (outer - inner) * (1 - k);
    return Math.hypot(x - cx, y - cy) <= limit;
  };
}

export const SHAPES: Record<string, Mask> = {
  rectangle: drawShape(240, 180, box(40, 30, 200, 150)),
  circle: drawShape(200, 200, circle(100, 100, 70)),
  'l-shape': drawShape(
    220,
    220,
    (x, y) => box(30, 30, 90, 190)(x, y) || box(30, 130, 190, 190)(x, y),
  ),
  ring: drawShape(220, 220, (x, y) => circle(110, 110, 90)(x, y) && !circle(110, 110, 45)(x, y)),
  'two blobs': drawShape(300, 160, (x, y) => circle(70, 80, 50)(x, y) || circle(230, 80, 50)(x, y)),
  'thin diagonal bar': drawShape(200, 200, (x, y) => Math.abs(x - y) < 3 && x > 20 && x < 180),
  star: drawShape(240, 240, star(120, 120, 100, 40, 5)),
  'body with two legs': drawShape(
    240,
    260,
    (x, y) =>
      circle(120, 90, 70)(x, y) || box(70, 120, 105, 240)(x, y) || box(135, 120, 170, 240)(x, y),
  ),
  // Legs 12 pixels apart, like Gajju's legs at 2 pixels per unit.
  'body with close legs': drawShape(
    240,
    260,
    (x, y) =>
      circle(120, 90, 70)(x, y) || box(72, 120, 114, 240)(x, y) || box(126, 120, 168, 240)(x, y),
  ),
  'one pixel': drawShape(20, 20, box(10, 10, 11, 11)),
  'corner-touching squares': drawShape(
    60,
    60,
    (x, y) => box(10, 10, 30, 30)(x, y) || box(30, 30, 50, 50)(x, y),
  ),
};
