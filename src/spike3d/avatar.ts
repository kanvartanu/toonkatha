import * as THREE from 'three';
import { Random } from '../random';
import { at, ball, Builder, eyes, rod, shape, toon, type Character3D } from './characters';
import type { Colour } from './face';

// 3D TEST (spike): the child's own avatar, made from choices. These parts are
// placeholders made in code; real ones would be 3D models in the Bulu TV
// style, made to fit one shared body (see ART-3D-CHECKLIST.md).

export const AVATAR_OPTIONS = {
  skin: ['#f6d2b4', '#eab98f', '#d9a074', '#c08457', '#9a6640', '#70472b'],
  hairStyle: ['short', 'curly', 'plaits', 'bun', 'patka'],
  hairColour: ['#1b1411', '#3b2418', '#6b3f22', '#a0522d'],
  eyes: ['round', 'big', 'happy'],
  outfit: ['tshirt', 'frock', 'kurta'],
  outfitColour: ['#e8483d', '#2f6fd1', '#f2b632', '#3fa66b', '#d466b8'],
  extra: ['none', 'glasses', 'cap'],
} as const;

type Options = typeof AVATAR_OPTIONS;
export type AvatarChoice = { [K in keyof Options]: Options[K][number] };
export type AvatarPart = keyof Options;

export const AVATAR_PARTS = Object.keys(AVATAR_OPTIONS) as AvatarPart[];

export const DEFAULT_AVATAR: AvatarChoice = {
  skin: '#d9a074',
  hairStyle: 'curly',
  hairColour: '#1b1411',
  eyes: 'big',
  outfit: 'tshirt',
  outfitColour: '#e8483d',
  extra: 'none',
};

// For choices saved earlier: only known options are accepted.
export function isAvatarChoice(value: unknown): value is AvatarChoice {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return AVATAR_PARTS.every((part) =>
    (AVATAR_OPTIONS[part] as readonly unknown[]).includes(record[part]),
  );
}

function rgb(hex: string): Colour {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// The option closest to a colour read from a photo.
export function nearestColour<T extends string>(colour: Colour, options: readonly T[]): T {
  let best = options[0]!;
  let bestDistance = Infinity;
  for (const option of options) {
    const [r, g, b] = rgb(option);
    const d = (r - colour[0]) ** 2 + (g - colour[1]) ** 2 + (b - colour[2]) ** 2;
    if (d < bestDistance) {
      bestDistance = d;
      best = option;
    }
  }
  return best;
}

const HEAD_R = 0.3;

function hair(head: THREE.Object3D, choice: AvatarChoice) {
  const colour = choice.hairStyle === 'patka' ? '#f08a24' : choice.hairColour;
  const material = toon(colour);
  const r = HEAD_R * 1.05;
  const top = shape(
    new THREE.SphereGeometry(r, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.36),
    material,
  );
  head.add(at(top, 0, HEAD_R, 0));
  if (choice.hairStyle !== 'patka') {
    const back = shape(
      new THREE.SphereGeometry(r * 0.99, 40, 30, Math.PI * 1.1, Math.PI * 0.8, 0, Math.PI * 0.66),
      material,
    );
    head.add(at(back, 0, HEAD_R, 0));
  }
  if (choice.hairStyle === 'curly') {
    const random = new Random('avatar-curls');
    for (let i = 0; i < 46; i++) {
      const theta = random.next() * Math.PI * 0.6;
      const phi = random.next() * Math.PI * 2;
      const x = Math.sin(theta) * Math.cos(phi);
      const y = Math.cos(theta);
      const z = Math.sin(theta) * Math.sin(phi);
      // Keep the face clear.
      if (z > 0.35 && y < 0.75) continue;
      const curl = shape(ball(0.06 + random.next() * 0.035, 12), material, false);
      head.add(at(curl, x * r, HEAD_R + y * r, z * r));
    }
  } else if (choice.hairStyle === 'plaits') {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const piece = shape(ball(0.055 - i * 0.004, 12), material, false);
        head.add(at(piece, side * (0.24 + i * 0.01), HEAD_R - 0.02 - i * 0.085, -0.1));
      }
      const tie = shape(ball(0.03, 10), toon(choice.outfitColour), false);
      head.add(at(tie, side * 0.29, HEAD_R - 0.42, -0.1));
    }
  } else if (choice.hairStyle === 'bun') {
    head.add(at(shape(ball(0.12, 20), material), 0, HEAD_R * 2.05, -0.06));
    head.add(at(shape(ball(0.05, 10), toon(choice.outfitColour), false), 0, HEAD_R * 1.9, 0.02));
  } else if (choice.hairStyle === 'patka') {
    head.add(at(shape(ball(0.08, 16), toon(colour)), 0, HEAD_R * 1.95, 0.1));
  }
}

function extras(head: THREE.Object3D, choice: AvatarChoice) {
  if (choice.extra === 'glasses') {
    const frame = toon('#2a2a35');
    for (const side of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 24), frame);
      head.add(at(ring, side * 0.11, HEAD_R + 0.02, HEAD_R * 0.93));
    }
    const bridge = new THREE.Mesh(rod(0.008, 0.008, 0.07), frame);
    bridge.rotation.z = Math.PI / 2;
    head.add(at(bridge, 0, HEAD_R + 0.03, HEAD_R * 0.95));
  } else if (choice.extra === 'cap') {
    const cap = toon('#d93b3b');
    head.add(
      at(
        shape(
          new THREE.SphereGeometry(HEAD_R * 1.1, 40, 16, 0, Math.PI * 2, 0, Math.PI * 0.42),
          cap,
        ),
        0,
        HEAD_R + 0.01,
        0,
      ),
    );
    const brim = shape(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 24, 1, false, 0, Math.PI), cap);
    brim.rotation.set(-0.15, Math.PI / 2, 0);
    head.add(at(brim, 0, HEAD_R * 1.42, HEAD_R * 0.75));
  }
}

export function buildAvatar(choice: AvatarChoice): Character3D {
  const b = new Builder();
  const root = new THREE.Group();
  const body = b.joint('body', root, 0, 0.53, 0);
  const cloth = choice.outfitColour;
  const legColour = choice.outfit === 'kurta' ? '#f4efe6' : choice.skin;

  body.add(at(shape(ball(0.2, 28), toon(cloth)), 0, 0.17, 0, [1, 1.05, 0.85]));
  if (choice.outfit === 'tshirt') {
    body.add(at(shape(ball(0.19, 24), toon('#2f3d73')), 0, -0.02, 0, [1, 0.6, 0.85]));
  } else if (choice.outfit === 'frock') {
    body.add(at(shape(new THREE.CylinderGeometry(0.17, 0.31, 0.3, 28), toon(cloth)), 0, -0.04, 0));
  } else {
    body.add(at(shape(new THREE.CylinderGeometry(0.19, 0.23, 0.36, 28), toon(cloth)), 0, 0.0, 0));
  }

  for (const [name, side] of [
    ['leg-left', -1],
    ['leg-right', 1],
  ] as const) {
    const leg = b.joint(name, body, side * 0.09, -0.08, 0);
    leg.add(at(shape(rod(0.06, 0.055, 0.34), toon(legColour)), 0, -0.17, 0));
    leg.add(at(shape(ball(0.075, 16), toon('#f2f2f2')), 0, -0.4, 0.04, [1, 0.55, 1.5]));
  }
  for (const [name, side] of [
    ['arm-left', -1],
    ['arm-right', 1],
  ] as const) {
    const arm = b.joint(name, body, side * 0.21, 0.27, 0, new THREE.Euler(0, 0, side * 0.2));
    arm.add(at(shape(ball(0.075, 16), toon(cloth), false), 0, -0.02, 0));
    const sleeve = choice.outfit === 'kurta' ? 0.2 : 0.08;
    arm.add(at(shape(rod(0.07, 0.065, sleeve), toon(cloth)), 0, -sleeve / 2 - 0.02, 0));
    arm.add(at(shape(rod(0.045, 0.042, 0.26), toon(choice.skin)), 0, -0.16, 0));
    arm.add(at(shape(ball(0.055, 16), toon(choice.skin)), 0, -0.3, 0));
  }

  body.add(at(shape(rod(0.06, 0.07, 0.12), toon(choice.skin), false), 0, 0.37, 0));
  const head = b.joint('head', body, 0, 0.4, 0);
  head.add(at(shape(ball(HEAD_R, 40), toon(choice.skin)), 0, HEAD_R, 0, [1, 0.95, 0.95]));
  for (const side of [-1, 1]) {
    head.add(
      at(
        shape(ball(0.06, 12), toon(choice.skin)),
        side * HEAD_R * 0.97,
        HEAD_R * 0.95,
        0,
        [0.6, 1, 1],
      ),
    );
    head.add(
      at(
        shape(ball(0.04, 12), toon('#f08b8b'), false),
        side * 0.17,
        HEAD_R * 0.75,
        0.215,
        [1, 0.6, 0.3],
      ),
    );
    const brow = shape(rod(0.012, 0.012, 0.09), toon(choice.hairColour), false);
    brow.rotation.z = Math.PI / 2 + side * 0.15;
    head.add(at(brow, side * 0.11, HEAD_R + 0.13, 0.245));
  }
  const eyeSize = choice.eyes === 'big' ? 0.085 : 0.068;
  eyes(head, 0.11, HEAD_R + 0.03, 0.255, eyeSize, '#4a2e1f');
  if (choice.eyes === 'happy') {
    head.traverse((object) => {
      if (object.name === 'eye') object.scale.y *= 0.55;
    });
  }
  head.add(at(shape(ball(0.03, 12), toon(choice.skin), false), 0, HEAD_R - 0.04, 0.29));
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.05, 0.012, 8, 20, Math.PI),
    toon('#8e2a2a'),
  );
  smile.rotation.z = Math.PI;
  head.add(at(smile, 0, HEAD_R - 0.1, 0.27));

  hair(head, choice);
  extras(head, choice);
  return b.finish('kid', root, body, 1.3);
}
