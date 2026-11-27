import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createMask, isInside, type Mask } from '../../src/engine/mesh/outline';
import {
  applyPose,
  buildCat,
  buildDrawing,
  buildElephant,
  buildKid,
  type Character3D,
} from '../../src/spike3d/characters';
import {
  applyAffine,
  defaultAlignment,
  frontUVs,
  GUIDE,
  invertAffine,
  ovalDistance,
  pictureToGuide,
  sampleRegion,
} from '../../src/spike3d/face';
import { distanceInside, inflate, isClosedShape, maskFromDrawing } from '../../src/spike3d/inflate';
import {
  CLIPS,
  poseAt,
  tailSwing,
  TAIL_SEGMENTS,
  TRUNK_SEGMENTS,
  type CharacterKind,
  type Pose3D,
} from '../../src/spike3d/motion';

// 3D TEST (spike) checks.

function paint(width: number, height: number, inside: (x: number, y: number) => boolean): Mask {
  const mask = createMask(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) mask.data[y * width + x] = inside(x + 0.5, y + 0.5) ? 1 : 0;
  }
  return mask;
}

function rgbaOf(
  width: number,
  height: number,
  colour: (x: number, y: number) => [number, number, number, number],
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) rgba.set(colour(x + 0.5, y + 0.5), (y * width + x) * 4);
  }
  return rgba;
}

describe('finding a drawing on its paper', () => {
  it('keeps white areas the child drew around, and drops paper and stray marks', () => {
    // A black ring with a white middle, on white paper, plus a stray dot.
    const rgba = rgbaOf(60, 60, (x, y) => {
      const r = Math.hypot(x - 30, y - 30);
      if (r > 17 && r < 21) return [20, 20, 20, 255];
      if (x > 2 && x < 5 && y > 2 && y < 5) return [20, 20, 20, 255];
      return [250, 248, 240, 255];
    });
    const mask = maskFromDrawing(rgba, 60, 60);
    expect(isInside(mask, 30, 30)).toBe(true);
    expect(isInside(mask, 30, 49)).toBe(true);
    expect(isInside(mask, 30, 56)).toBe(false);
    expect(isInside(mask, 3.5, 3.5)).toBe(false);
  });

  it('uses see-through pixels as paper when there is no paper colour', () => {
    const rgba = rgbaOf(40, 40, (x, y) =>
      Math.hypot(x - 20, y - 20) < 12 ? [255, 255, 255, 255] : [0, 0, 0, 0],
    );
    const mask = maskFromDrawing(rgba, 40, 40);
    expect(isInside(mask, 20, 20)).toBe(true);
    expect(isInside(mask, 2, 2)).toBe(false);
  });

  it('measures how deep each pixel is inside', () => {
    const d = distanceInside(paint(21, 21, () => true));
    expect(d[10 * 21 + 10]).toBeGreaterThanOrEqual(10);
    expect(d[0]).toBe(1);
  });
});

describe('inflating a drawing', () => {
  const shapes: Record<string, Mask> = {
    disc: paint(100, 100, (x, y) => Math.hypot(x - 50, y - 50) < 40),
    'thin bar': paint(120, 30, (x, y) => x > 10 && x < 110 && y > 12 && y < 18),
    ring: paint(100, 100, (x, y) => {
      const r = Math.hypot(x - 50, y - 50);
      return r > 25 && r < 40;
    }),
    'two blobs with a neck': paint(140, 80, (x, y) => {
      return (
        Math.hypot(x - 35, y - 40) < 28 || Math.hypot(x - 105, y - 40) < 28 || (y > 36 && y < 44)
      );
    }),
  };

  for (const [name, mask] of Object.entries(shapes)) {
    it(`makes a closed shape with no gaps: ${name}`, () => {
      const shape = inflate(mask);
      expect(shape.indices.length).toBeGreaterThan(30);
      expect(isClosedShape(shape.indices)).toBe(true);
    });
  }

  it('is thickest in the middle, flat at the outline and the same front and back', () => {
    const shape = inflate(shapes.disc!);
    let middleZ = 0;
    let best = Infinity;
    const count = shape.positions.length / 3;
    for (let i = 0; i < count; i++) {
      const x = shape.positions[i * 3]!;
      const y = -shape.positions[i * 3 + 1]!;
      const z = shape.positions[i * 3 + 2]!;
      const r = Math.hypot(x - 50, y - 50);
      if (r < best && z > 0) {
        best = r;
        middleZ = z;
      }
      if (r > 41) expect(Math.abs(z)).toBeLessThan(1e-6);
    }
    expect(middleZ).toBeCloseTo(shape.thickest, 0);
    expect(shape.thickest).toBeGreaterThan(10);
    const zs = Array.from({ length: count }, (_, i) => shape.positions[i * 3 + 2]!);
    expect(Math.min(...zs)).toBeCloseTo(-Math.max(...zs), 5);
  });

  it('notices a shape that is not closed', () => {
    expect(isClosedShape([0, 1, 2])).toBe(false);
  });
});

describe('moves', () => {
  const kinds: CharacterKind[] = ['elephant', 'cat', 'kid', 'drawing'];

  it('gives finite turns for every character and move', () => {
    for (const kind of kinds) {
      for (const clip of CLIPS) {
        for (const t of [0, 0.4, 1.7, 3.3]) {
          const pose = poseAt(kind, clip, t);
          expect(Number.isFinite(pose.lift) && Number.isFinite(pose.squash)).toBe(true);
          for (const turn of Object.values(pose.joints)) {
            expect([turn.x, turn.y, turn.z].every(Number.isFinite)).toBe(true);
          }
        }
      }
    }
  });

  it("swings the cat's tail at least 45 degrees each way", () => {
    let most = 0;
    let least = 0;
    for (let t = 0; t < 4; t += 0.02) {
      const swing = tailSwing(poseAt('cat', 'idle', t), 'cat');
      most = Math.max(most, swing);
      least = Math.min(least, swing);
    }
    expect(most).toBeGreaterThan(Math.PI / 4);
    expect(least).toBeLessThan(-Math.PI / 4);
  });
});

function worldPoint(object: THREE.Object3D): THREE.Vector3 {
  object.updateWorldMatrix(true, true);
  return new THREE.Vector3().setFromMatrixPosition(object.matrixWorld);
}

function bodyShapes(character: Character3D): THREE.Matrix4[] {
  character.root.updateWorldMatrix(true, true);
  return character.body.children
    .filter((child): child is THREE.Mesh => child instanceof THREE.Mesh)
    .map((mesh) => mesh.matrixWorld.clone());
}

const still: Pose3D = { lift: 0, squash: 1, joints: {} };

describe('3D characters', () => {
  const characters = {
    elephant: buildElephant(),
    cat: buildCat(),
    kid: buildKid(new THREE.Texture(), { skin: '#f1c291', hair: '#2d201c', shirt: '#4f7cff' }),
  };

  it('have the joints the moves use', () => {
    for (const [kind, character] of Object.entries(characters)) {
      for (const name of ['body', 'head', 'arm-left', 'arm-right', 'leg-left', 'leg-right']) {
        expect(character.joints.has(name), `${kind} ${name}`).toBe(true);
      }
      for (let i = 0; i < TAIL_SEGMENTS[character.kind]; i++) {
        expect(character.joints.has(`tail-${i}`)).toBe(true);
      }
    }
    for (let i = 0; i < TRUNK_SEGMENTS; i++) {
      expect(characters.elephant.joints.has(`trunk-${i}`)).toBe(true);
    }
  });

  it('move a hand without changing the belly', () => {
    for (const character of Object.values(characters)) {
      applyPose(character, still);
      const belly = bodyShapes(character);
      const hand = worldPoint(character.joints.get('arm-right')!.children.at(-1)!);
      applyPose(character, { ...still, joints: { 'arm-right': { x: 0, y: 0, z: 2.3 } } });
      const after = bodyShapes(character);
      expect(after.length).toBeGreaterThan(0);
      after.forEach((matrix, i) => expect(matrix.equals(belly[i]!)).toBe(true));
      const moved = worldPoint(character.joints.get('arm-right')!.children.at(-1)!);
      expect(moved.distanceTo(hand)).toBeGreaterThan(0.3);
    }
  });

  it("swing the cat's tail tip well to the side", () => {
    const cat = characters.cat;
    const tipOf = () => worldPoint(cat.joints.get(`tail-${TAIL_SEGMENTS.cat - 1}`)!);
    applyPose(cat, still);
    const rest = tipOf();
    let widest = 0;
    for (let t = 0; t < 4; t += 0.05) {
      applyPose(cat, poseAt('cat', 'idle', t));
      widest = Math.max(widest, Math.abs(tipOf().x - rest.x));
    }
    expect(widest).toBeGreaterThan(0.2);
  });

  it('stand an inflated drawing on the ground at the asked height', () => {
    const shape = inflate(paint(80, 100, (x, y) => Math.hypot((x - 40) / 30, (y - 50) / 45) < 1));
    const drawing = buildDrawing(shape, new THREE.Texture(), 1.3);
    const box = new THREE.Box3().setFromObject(drawing.root);
    expect(box.min.y).toBeCloseTo(0, 5);
    expect(box.max.y - box.min.y).toBeGreaterThan(1.29);
  });
});

describe('lining up a face', () => {
  it('maps the picture to the guide and back', () => {
    const alignment = { x: 0.45, y: 0.55, width: 1.3, rotation: 0.3 };
    const m = pictureToGuide(alignment, 640, 480);
    const back = invertAffine(m);
    const p = applyAffine(back, ...(Object.values(applyAffine(m, 123, 45)) as [number, number]));
    expect(p.x).toBeCloseTo(123, 6);
    expect(p.y).toBeCloseTo(45, 6);
    const middle = applyAffine(m, 320, 240);
    expect(middle.x).toBeCloseTo(0.45, 9);
    expect(middle.y).toBeCloseTo(0.55, 9);
  });

  it('starts with the picture covering the whole oval', () => {
    for (const [w, h] of [
      [400, 400],
      [640, 480],
      [480, 640],
    ] as const) {
      const toPicture = invertAffine(pictureToGuide(defaultAlignment(w, h), w, h));
      const { oval } = GUIDE;
      for (const [gx, gy] of [
        [oval.x - oval.rx, oval.y],
        [oval.x + oval.rx, oval.y],
        [oval.x, oval.y - oval.ry],
        [oval.x, oval.y + oval.ry],
      ] as const) {
        const p = applyAffine(toPicture, gx, gy);
        expect(p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h).toBe(true);
      }
    }
  });

  it('reads skin from inside the face and hair from above it', () => {
    let skin = 0;
    let hair = 0;
    for (let y = 0; y < 1; y += 0.01) {
      for (let x = 0; x < 1; x += 0.01) {
        const region = sampleRegion(x, y);
        if (region === 'skin') {
          skin++;
          expect(ovalDistance(x, y)).toBeLessThan(1);
        }
        if (region === 'hair') {
          hair++;
          expect(y).toBeLessThan(GUIDE.eyes[0].y);
        }
      }
    }
    expect(skin).toBeGreaterThan(50);
    expect(hair).toBeGreaterThan(50);
  });

  it('puts the face on the front of the head', () => {
    const r = 0.34;
    const front = new THREE.SphereGeometry(r, 20, 14, 0, Math.PI);
    const uvs = frontUVs(front.attributes.position!.array, r);
    for (let i = 0; i < uvs.length; i += 2) {
      expect(Math.hypot(uvs[i]! - 0.5, uvs[i + 1]! - 0.5)).toBeLessThanOrEqual(0.5 + 1e-6);
    }
    const [u, v] = frontUVs([0, 0, r], r);
    expect([u, v]).toEqual([0.5, 0.5]);
    expect(frontUVs([0, r, 0], r)[1]).toBeCloseTo(1, 9);
  });
});
