// 3D TEST (spike): putting a child's face (from a photo or a drawing) on the
// shared 3D head. No face detection: a grown-up lines the face up with an oval
// guide by moving, zooming and turning the picture. Nothing leaves the phone.

// Everything here is in "guide" space: a square from (0, 0) at the top left to
// (1, 1) at the bottom right. The face texture uses the same square.
export const GUIDE = {
  oval: { x: 0.5, y: 0.52, rx: 0.3, ry: 0.38 },
  eyes: [
    { x: 0.39, y: 0.46 },
    { x: 0.61, y: 0.46 },
  ],
  mouth: { x: 0.5, y: 0.7 },
} as const;

// Where the picture sits in the guide: its centre, its width (in guide
// widths) and its turn, in radians.
export interface Alignment {
  x: number;
  y: number;
  width: number;
  rotation: number;
}

// Start with the picture centred and its shorter side just covering the oval.
export function defaultAlignment(imageWidth: number, imageHeight: number): Alignment {
  const ovalHeight = GUIDE.oval.ry * 2 * 1.15;
  const width = imageWidth >= imageHeight ? (ovalHeight * imageWidth) / imageHeight : ovalHeight;
  return { x: 0.5, y: 0.5, width, rotation: 0 };
}

export interface Affine2 {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

// From picture pixels to guide space (x' = a x + c y + e, y' = b x + d y + f),
// the same order as a canvas transform.
export function pictureToGuide(
  alignment: Alignment,
  imageWidth: number,
  imageHeight: number,
): Affine2 {
  const s = alignment.width / imageWidth;
  const cos = Math.cos(alignment.rotation) * s;
  const sin = Math.sin(alignment.rotation) * s;
  const cx = imageWidth / 2;
  const cy = imageHeight / 2;
  return {
    a: cos,
    b: sin,
    c: -sin,
    d: cos,
    e: alignment.x - (cos * cx - sin * cy),
    f: alignment.y - (sin * cx + cos * cy),
  };
}

export function applyAffine(m: Affine2, x: number, y: number): { x: number; y: number } {
  return { x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f };
}

export function invertAffine(m: Affine2): Affine2 {
  const det = m.a * m.d - m.b * m.c;
  if (Math.abs(det) < 1e-12) throw new Error('invertAffine: the picture has no size');
  const a = m.d / det;
  const b = -m.b / det;
  const c = -m.c / det;
  const d = m.a / det;
  return { a, b, c, d, e: -(a * m.e + c * m.f), f: -(b * m.e + d * m.f) };
}

// 0 at the oval's middle, 1 on its edge, more than 1 outside.
export function ovalDistance(x: number, y: number): number {
  const { oval } = GUIDE;
  return Math.hypot((x - oval.x) / oval.rx, (y - oval.y) / oval.ry);
}

// Where to read the skin and hair colours from, once the face is lined up:
// the cheeks, and a band just above the forehead.
export function sampleRegion(x: number, y: number): 'skin' | 'hair' | null {
  const { oval } = GUIDE;
  const dx = Math.abs(x - oval.x);
  if (y > 0.52 && y < 0.62 && dx > 0.1 && dx < 0.2) return 'skin';
  const top = oval.y - oval.ry;
  if (y > top - 0.02 && y < top + 0.04 && dx < 0.12) return 'hair';
  return null;
}

// The head is a ball of the given radius, facing +z. The front half is mapped
// straight onto the face texture, as if the picture were projected from in
// front, so the face sits on the front and stretches towards the sides, just
// as a front photo would.
export function frontUVs(positions: ArrayLike<number>, radius: number): Float32Array {
  const count = positions.length / 3;
  const uvs = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const x = positions[i * 3]!;
    const y = positions[i * 3 + 1]!;
    // Guide space has y going down; texture v goes up.
    const gx = 0.5 + x / (2 * radius);
    const gy = 0.5 - y / (2 * radius);
    uvs[i * 2] = gx;
    uvs[i * 2 + 1] = 1 - gy;
  }
  return uvs;
}

export type Colour = [number, number, number];

export function hex(colour: Colour): string {
  return `#${colour
    .map((c) =>
      Math.round(Math.min(255, Math.max(0, c)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}
