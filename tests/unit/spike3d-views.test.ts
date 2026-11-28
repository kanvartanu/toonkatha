import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { findHumanBones, missingBones } from '../../src/spike3d/humanoid';
import {
  bonesMayTouch,
  buildFromViews,
  figureMask,
  findFigures,
  makeView,
  measure,
  signedVolume,
  surface,
  type Grid,
  type Sheet,
} from '../../src/spike3d/views';

// 3D TEST (spike) checks for building a character from a sheet of views.

type Shape = (x: number, y: number) => boolean;
const rect =
  (x0: number, y0: number, x1: number, y1: number): Shape =>
  (x, y) =>
    x >= x0 && x < x1 && y >= y0 && y < y1;
const disc =
  (cx: number, cy: number, r: number): Shape =>
  (x, y) =>
    (x - cx) ** 2 + (y - cy) ** 2 <= r * r;

// A simple child figure, 200 pixels tall, with its feet at y = 240.
function frontFigure(cx: number): Shape[] {
  return [
    disc(cx, 75, 35), // head
    rect(cx - 6, 108, cx + 6, 118), // neck
    rect(cx - 30, 116, cx + 30, 185), // body
    rect(cx - 44, 118, cx - 34, 175), // arm
    rect(cx + 34, 118, cx + 44, 175), // arm
    rect(cx - 30, 116, cx - 34 + 4, 126), // shoulder joining the left arm
    rect(cx - 44, 116, cx + 44, 124), // shoulders
    rect(cx - 24, 185, cx - 4, 240), // leg
    rect(cx + 4, 185, cx + 24, 240), // leg
  ];
}
function sideFigure(cx: number): Shape[] {
  return [
    disc(cx, 75, 33),
    rect(cx - 6, 108, cx + 6, 118),
    rect(cx - 18, 116, cx + 18, 185),
    rect(cx - 14, 185, cx + 14, 240),
  ];
}

function sheetOf(width: number, height: number, shapes: Shape[], colour = [210, 60, 50]): Sheet {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const inside = shapes.some((s) => s(x + 0.5, y + 0.5));
      rgba.set(inside ? [...colour, 255] : [252, 251, 250, 255], i);
    }
  }
  return { rgba, width, height };
}

const sheet = sheetOf(420, 260, [...frontFigure(70), ...frontFigure(210), ...sideFigure(350)]);

describe('finding the views on a sheet', () => {
  it('finds front, back and side, left to right, and leaves small extras out', () => {
    const withExtra = sheetOf(420, 260, [
      ...frontFigure(70),
      ...frontFigure(210),
      ...sideFigure(350),
      disc(400, 20, 10),
    ]);
    const mask = figureMask(withExtra);
    const figures = findFigures(mask, withExtra.width, withExtra.height);
    expect(figures.length).toBe(3);
    expect(figures.map((f) => Math.round((f.x0 + f.x1) / 2))).toEqual([70, 210, 350]);
  });

  it('keeps small light areas inside a figure, and opens big closed-off gaps', () => {
    // A ring with a small white middle, and a big white area closed off by a bar.
    const shapes: Shape[] = [
      (x, y) => {
        const r = Math.hypot(x - 60, y - 60);
        return r > 4 && r < 30;
      },
      rect(120, 20, 130, 120),
      rect(190, 20, 200, 120),
      rect(120, 110, 200, 120),
      rect(120, 20, 200, 30),
    ];
    const s = sheetOf(260, 140, shapes);
    const mask = figureMask(s);
    expect(mask[60 * 260 + 60]).toBe(1);
    expect(mask[70 * 260 + 160]).toBe(0);
  });
});

describe('measuring the body', () => {
  it('finds the crotch, arms and neck from the back view', () => {
    const mask = figureMask(sheet);
    const [, back] = findFigures(mask, sheet.width, sheet.height);
    const p = measure(makeView(mask, sheet.width, sheet.height, back!, -1));
    // Feet at 240, top at 40: 200 pixels to one unit.
    expect(p.crotch).toBeCloseTo((240 - 185) / 200, 1);
    expect(p.neck).toBeGreaterThan((240 - 118) / 200 - 0.03);
    expect(p.neck).toBeLessThan((240 - 105) / 200);
    expect(p.handBottom).toBeCloseTo((240 - 175) / 200, 1);
    expect(p.armX).toBeCloseTo(39 / 200, 1);
  });
});

describe('building the character', () => {
  const mask = figureMask(sheet);
  const [front, back, side] = findFigures(mask, sheet.width, sheet.height);
  const views = {
    front: makeView(mask, sheet.width, sheet.height, front!, 1),
    back: makeView(mask, sheet.width, sheet.height, back!, -1),
    side: makeView(mask, sheet.width, sheet.height, side!, -1),
  };
  const built = buildFromViews(views, new THREE.Texture(), 100);

  it('has a full human skeleton that the moves can find', () => {
    expect(missingBones(findHumanBones(built.scene))).toEqual([]);
  });

  it('is about as tall, wide and deep as the views', () => {
    const box = new THREE.Box3().setFromObject(built.scene);
    expect(box.min.y).toBeGreaterThan(-0.05);
    expect(box.max.y).toBeCloseTo(1, 1);
    expect(box.max.x - box.min.x).toBeCloseTo(88 / 200, 1);
    expect(box.max.z - box.min.z).toBeLessThan(0.45);
    expect(built.triangles).toBeGreaterThan(1000);
  });

  it('never joins parts that should move apart', () => {
    const mesh = built.scene.children[0] as THREE.SkinnedMesh;
    const index = mesh.geometry.index!;
    const skin = mesh.geometry.attributes.skinIndex!;
    const names = mesh.skeleton.bones.map((b) => b.name.replace('mixamorig', ''));
    for (let t = 0; t < index.count; t += 3) {
      const bones = [0, 1, 2].map((k) => names[skin.getX(index.getX(t + k))]!);
      for (const [a, b] of [
        [0, 1],
        [1, 2],
        [0, 2],
      ] as const) {
        expect(bonesMayTouch(bones[a] as never, bones[b] as never)).toBe(true);
      }
    }
  });

  it('only lets arms join the chest, legs the hips and parts never each other', () => {
    expect(bonesMayTouch('LeftArm', 'Spine2')).toBe(true);
    expect(bonesMayTouch('LeftHand', 'Hips')).toBe(false);
    expect(bonesMayTouch('LeftUpLeg', 'Hips')).toBe(true);
    expect(bonesMayTouch('LeftUpLeg', 'RightUpLeg')).toBe(false);
    expect(bonesMayTouch('Head', 'LeftArm')).toBe(false);
  });
});

describe('the surface', () => {
  it('faces outwards, enclosing a positive volume', () => {
    const n = 20;
    const field = new Float32Array(n * n * n);
    for (let k = 0; k < n; k++) {
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          field[(k * n + j) * n + i] = Math.hypot(i - 9.5, j - 9.5, k - 9.5) < 6 ? 1 : 0;
        }
      }
    }
    const grid: Grid = { nx: n, ny: n, nz: n, cell: 0.1, origin: [0, 0, 0], field };
    const shape = surface(grid);
    // A ball of radius 0.6: about 0.9 cubic units.
    const volume = signedVolume(shape.positions, shape.indices);
    expect(volume).toBeGreaterThan(0.6);
    expect(volume).toBeLessThan(1.1);
  });
});
