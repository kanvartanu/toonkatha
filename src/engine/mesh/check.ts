import type { MeshData } from './build';
import { createMask, type Mask } from './outline';

// Checks used by the tests and the mesh debug view.

export interface MeshReport {
  triangles: number;
  vertices: number;
  // Pixels of the drawing that no triangle covers. Must be 0.
  uncovered: number;
  // Triangles with no area or facing the other way. Must be 0.
  badTriangles: number;
  // Pixels covered by more than one triangle. Must be 0.
  overlapping: number;
}

function corner(mesh: MeshData, index: number): [number, number] {
  return [mesh.positions[index * 2] as number, mesh.positions[index * 2 + 1] as number];
}

function signedArea(ax: number, ay: number, bx: number, by: number, cx: number, cy: number) {
  return ((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2;
}

// Counts how many triangles cover the middle of each pixel.
export function coverageCounts(mesh: MeshData): Uint8Array {
  const counts = new Uint8Array(mesh.width * mesh.height);
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const [ax, ay] = corner(mesh, mesh.indices[t] as number);
    const [bx, by] = corner(mesh, mesh.indices[t + 1] as number);
    const [cx, cy] = corner(mesh, mesh.indices[t + 2] as number);
    const area = signedArea(ax, ay, bx, by, cx, cy);
    if (area === 0) continue;
    const sign = Math.sign(area);
    const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const maxX = Math.min(mesh.width - 1, Math.ceil(Math.max(ax, bx, cx)));
    const minY = Math.max(0, Math.floor(Math.min(ay, by, cy)));
    const maxY = Math.min(mesh.height - 1, Math.ceil(Math.max(ay, by, cy)));
    // Each side is tested on its own, without dividing, so a pixel exactly on a
    // side shared by two triangles is counted for exactly one of them.
    const onInnerSide = (
      fromX: number,
      fromY: number,
      toX: number,
      toY: number,
      px: number,
      py: number,
    ) => {
      const value = sign * ((toX - fromX) * (py - fromY) - (toY - fromY) * (px - fromX));
      if (value !== 0) return value > 0;
      const ex = sign * (toX - fromX);
      const ey = sign * (toY - fromY);
      return ey > 0 || (ey === 0 && ex < 0);
    };
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        if (
          onInnerSide(bx, by, cx, cy, px, py) &&
          onInnerSide(cx, cy, ax, ay, px, py) &&
          onInnerSide(ax, ay, bx, by, px, py)
        ) {
          const i = y * mesh.width + x;
          counts[i] = Math.min(255, (counts[i] ?? 0) + 1);
        }
      }
    }
  }
  return counts;
}

export function coveredMask(mesh: MeshData): Mask {
  const mask = createMask(mesh.width, mesh.height);
  coverageCounts(mesh).forEach((count, i) => (mask.data[i] = count > 0 ? 1 : 0));
  return mask;
}

export function checkMesh(mesh: MeshData, drawing: Mask): MeshReport {
  if (mesh.width !== drawing.width || mesh.height !== drawing.height) {
    throw new Error('checkMesh: the mesh and the drawing must be the same size');
  }
  const counts = coverageCounts(mesh);
  let uncovered = 0;
  let overlapping = 0;
  for (let i = 0; i < counts.length; i++) {
    if (drawing.data[i] === 1 && counts[i] === 0) uncovered++;
    if ((counts[i] ?? 0) > 1) overlapping++;
  }

  // All triangles should face the same way; the ones facing the other way
  // (fewer of them) and the flat ones are bad.
  let flat = 0;
  let positive = 0;
  let negative = 0;
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const [ax, ay] = corner(mesh, mesh.indices[t] as number);
    const [bx, by] = corner(mesh, mesh.indices[t + 1] as number);
    const [cx, cy] = corner(mesh, mesh.indices[t + 2] as number);
    const area = signedArea(ax, ay, bx, by, cx, cy);
    if (Math.abs(area) < 1e-6) flat++;
    else if (area > 0) positive++;
    else negative++;
  }
  const badTriangles = flat + Math.min(positive, negative);

  return {
    triangles: mesh.indices.length / 3,
    vertices: mesh.positions.length / 2,
    uncovered,
    badTriangles,
    overlapping,
  };
}
