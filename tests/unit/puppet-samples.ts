import type { Point } from '../../src/formats/common';
import { DEFAULT_MESH_OPTIONS, buildMesh } from '../../src/engine/mesh/build';
import { createSkeleton, type Pin, type Skeleton } from '../../src/engine/puppet/skeleton';
import { SHAPES, drawShape } from './mesh-shapes';

// Sample puppets: a shape drawn at 2 pixels per unit (like the app), its mesh
// in units, and pins in units.

export interface SamplePuppet {
  vertices: Float32Array;
  indices: Uint32Array;
  skeleton: Skeleton;
}

function puppet(shape: ReturnType<typeof drawShape>, pins: Pin[]): SamplePuppet {
  const mesh = buildMesh(shape, DEFAULT_MESH_OPTIONS);
  return {
    vertices: Float32Array.from(mesh.positions, (value) => value / 2),
    indices: mesh.indices,
    skeleton: createSkeleton(pins),
  };
}

const pin = (id: string, parent: string | null, x: number, y: number): Pin => ({
  id,
  parent,
  position: { x, y },
});

function starTips(): Pin[] {
  const tips: Pin[] = [pin('root', null, 60, 60)];
  [1, 3, 5, 7, 9].forEach((k, i) => {
    const angle = (k * Math.PI) / 5;
    const tip: Point = { x: 60 + 45 * Math.cos(angle), y: 60 + 45 * Math.sin(angle) };
    tips.push(pin(`spike-${i}`, 'root', tip.x, tip.y));
  });
  return tips;
}

export const SAMPLE_PUPPETS: Record<string, () => SamplePuppet> = {
  arm: () =>
    puppet(
      drawShape(400, 120, (x, y) => x >= 20 && x < 380 && y >= 40 && y < 80),
      [
        pin('shoulder', null, 15, 30),
        pin('elbow', 'shoulder', 100, 30),
        pin('hand', 'elbow', 185, 30),
      ],
    ),
  'body with close legs': () =>
    puppet(SHAPES['body with close legs']!, [
      pin('root', null, 60, 62),
      pin('chest', 'root', 60, 20),
      pin('hip-left', 'root', 46, 65),
      pin('foot-left', 'hip-left', 46, 116),
      pin('hip-right', 'root', 74, 65),
      pin('foot-right', 'hip-right', 74, 116),
    ]),
  star: () => puppet(SHAPES.star!, starTips()),
};
