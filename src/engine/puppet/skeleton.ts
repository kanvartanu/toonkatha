import type { Point } from '../../formats/common';

// A pin sits on a joint. Every pin except the root has a parent, and the line
// from the parent to the pin is a bone. Turning a bone carries every pin
// below it along, like a puppet.
export interface Pin {
  id: string;
  parent: string | null;
  position: Point;
}

export interface Skeleton {
  // Parents always come before their children.
  pins: readonly Pin[];
  root: Pin;
}

// A pose turns bones and moves the whole puppet. Angles are in radians and
// are relative to the parent bone; the root's angle turns the whole puppet
// around the root pin.
export interface Pose {
  offset: Point;
  angles: Readonly<Record<string, number>>;
}

export const REST_POSE: Pose = { offset: { x: 0, y: 0 }, angles: {} };

// x' = a*x + c*y + tx, y' = b*x + d*y + ty
export interface Affine {
  a: number;
  b: number;
  c: number;
  d: number;
  tx: number;
  ty: number;
}

export const IDENTITY: Affine = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };

export function apply(m: Affine, p: Point): Point {
  return { x: m.a * p.x + m.c * p.y + m.tx, y: m.b * p.x + m.d * p.y + m.ty };
}

// First `second`, then `first`.
export function multiply(first: Affine, second: Affine): Affine {
  return {
    a: first.a * second.a + first.c * second.b,
    b: first.b * second.a + first.d * second.b,
    c: first.a * second.c + first.c * second.d,
    d: first.b * second.c + first.d * second.d,
    tx: first.a * second.tx + first.c * second.ty + first.tx,
    ty: first.b * second.tx + first.d * second.ty + first.ty,
  };
}

export function rotateAround(center: Point, angle: number): Affine {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    a: cos,
    b: sin,
    c: -sin,
    d: cos,
    tx: center.x - cos * center.x + sin * center.y,
    ty: center.y - sin * center.x - cos * center.y,
  };
}

export function translate(offset: Point): Affine {
  return { ...IDENTITY, tx: offset.x, ty: offset.y };
}

export function createSkeleton(pins: readonly Pin[]): Skeleton {
  const byId = new Map<string, Pin>();
  for (const pin of pins) {
    if (byId.has(pin.id)) throw new Error(`createSkeleton: pin "${pin.id}" is used more than once`);
    byId.set(pin.id, pin);
  }
  const roots = pins.filter((pin) => pin.parent === null);
  if (roots.length !== 1) {
    throw new Error(
      `createSkeleton: needs exactly one pin without a parent, found ${roots.length}`,
    );
  }
  for (const pin of pins) {
    if (pin.parent !== null && !byId.has(pin.parent)) {
      throw new Error(`createSkeleton: pin "${pin.id}" has unknown parent "${pin.parent}"`);
    }
  }
  const ordered: Pin[] = [];
  const placed = new Set<string>();
  while (ordered.length < pins.length) {
    const before = ordered.length;
    for (const pin of pins) {
      if (placed.has(pin.id)) continue;
      if (pin.parent === null || placed.has(pin.parent)) {
        ordered.push(pin);
        placed.add(pin.id);
      }
    }
    if (ordered.length === before) throw new Error('createSkeleton: the pins form a parent loop');
  }
  return { pins: ordered, root: roots[0] as Pin };
}

export function findPin(skeleton: Skeleton, id: string): Pin {
  const pin = skeleton.pins.find((candidate) => candidate.id === id);
  if (!pin) throw new Error(`No pin "${id}"`);
  return pin;
}

// For every pin, the movement from the rest pose to `pose` of the bone that
// ends at it (the root's entry moves the whole puppet).
export function poseTransforms(skeleton: Skeleton, pose: Pose): Map<string, Affine> {
  const result = new Map<string, Affine>();
  for (const pin of skeleton.pins) {
    const angle = pose.angles[pin.id] ?? 0;
    if (pin.parent === null) {
      result.set(pin.id, multiply(translate(pose.offset), rotateAround(pin.position, angle)));
    } else {
      const parent = findPin(skeleton, pin.parent);
      const parentTransform = result.get(pin.parent) as Affine;
      result.set(pin.id, multiply(parentTransform, rotateAround(parent.position, angle)));
    }
  }
  return result;
}

export function posedPins(skeleton: Skeleton, pose: Pose): Map<string, Point> {
  const transforms = poseTransforms(skeleton, pose);
  return new Map(
    skeleton.pins.map((pin) => [pin.id, apply(transforms.get(pin.id) as Affine, pin.position)]),
  );
}

// Moves a pin towards `target`: the root pin moves the whole puppet, any
// other pin turns its bone around its parent pin so it points at the target.
// Bones keep their length.
export function dragPin(skeleton: Skeleton, pose: Pose, id: string, target: Point): Pose {
  const pin = findPin(skeleton, id);
  const positions = posedPins(skeleton, pose);
  const current = positions.get(id) as Point;
  if (pin.parent === null) {
    return {
      ...pose,
      offset: { x: pose.offset.x + target.x - current.x, y: pose.offset.y + target.y - current.y },
    };
  }
  const pivot = positions.get(pin.parent) as Point;
  const from = Math.atan2(current.y - pivot.y, current.x - pivot.x);
  const to = Math.atan2(target.y - pivot.y, target.x - pivot.x);
  if (Math.hypot(target.x - pivot.x, target.y - pivot.y) < 1e-9) return pose;
  let turn = to - from;
  while (turn > Math.PI) turn -= 2 * Math.PI;
  while (turn < -Math.PI) turn += 2 * Math.PI;
  return { ...pose, angles: { ...pose.angles, [id]: (pose.angles[id] ?? 0) + turn } };
}
