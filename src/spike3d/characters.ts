import * as THREE from 'three';
import { frontUVs } from './face';
import type { InflatedMesh } from './inflate';
import { TAIL_SEGMENTS, TRUNK_SEGMENTS, type CharacterKind, type Pose3D } from './motion';

// 3D TEST (spike): placeholder 3D characters built from simple rounded shapes,
// with joints (groups) that the moves turn. Real characters would be 3D models
// from an artist with their own skeletons; this is only to see how 3D feels.

export interface Character3D {
  kind: CharacterKind;
  root: THREE.Group;
  // The part that moves with the pose; root only places the character.
  body: THREE.Group;
  joints: Map<string, THREE.Object3D>;
  rest: Map<string, THREE.Euler>;
  // Where the body joint sits when standing still.
  bodyHeight: number;
  // Eye shapes that close when the character blinks.
  eyes: THREE.Object3D[];
  height: number;
}

let gradient: THREE.DataTexture | null = null;

// Three flat shades instead of smooth shading: the classic cartoon look.
function toonGradient(): THREE.DataTexture {
  if (gradient === null) {
    gradient = new THREE.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, THREE.RedFormat);
    gradient.minFilter = THREE.NearestFilter;
    gradient.magFilter = THREE.NearestFilter;
    gradient.needsUpdate = true;
  }
  return gradient;
}

// "soft": smooth, softly lit surfaces, like modern 3D cartoons.
// "toon": flat shades with dark outlines, like a drawn cartoon.
export type Look = 'soft' | 'toon';
let look: Look = 'soft';
export function setLook(next: Look): void {
  look = next;
}
export function currentLook(): Look {
  return look;
}

export function toon(color: THREE.ColorRepresentation, map?: THREE.Texture): THREE.Material {
  if (look === 'soft') {
    return new THREE.MeshStandardMaterial({
      color,
      map: map ?? null,
      roughness: 0.6,
      metalness: 0,
    });
  }
  return new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), map: map ?? null });
}

// Shiny, wet-looking eyes.
export function glossy(color: THREE.ColorRepresentation): THREE.Material {
  if (look === 'toon') return toon(color);
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.2,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
  });
}

const outlineMaterial = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: { thickness: { value: 0.012 } },
  vertexShader: `
    uniform float thickness;
    void main() {
      vec3 grown = position + normal * thickness;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(grown, 1.0);
    }`,
  fragmentShader: `void main() { gl_FragColor = vec4(0.13, 0.11, 0.16, 1.0); }`,
});

// A shape with a dark cartoon outline (a slightly bigger copy drawn inside out).
export function shape(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  outline = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  if (outline && look === 'toon') {
    const line = new THREE.Mesh(geometry, outlineMaterial);
    line.name = 'outline';
    mesh.add(line);
  }
  return mesh;
}

export function at<T extends THREE.Object3D>(
  object: T,
  x: number,
  y: number,
  z: number,
  scale?: [number, number, number],
): T {
  object.position.set(x, y, z);
  if (scale) object.scale.set(...scale);
  return object;
}

export const ball = (r: number, detail = 24) =>
  new THREE.SphereGeometry(r, detail, Math.round(detail * 0.75));
export const rod = (top: number, bottom: number, length: number) =>
  new THREE.CylinderGeometry(top, bottom, length, 16);

export class Builder {
  readonly joints = new Map<string, THREE.Object3D>();

  joint(name: string, parent: THREE.Object3D, x: number, y: number, z: number, rest?: THREE.Euler) {
    const group = new THREE.Group();
    group.name = name;
    group.position.set(x, y, z);
    if (rest) group.rotation.copy(rest);
    parent.add(group);
    this.joints.set(name, group);
    return group;
  }

  finish(kind: CharacterKind, root: THREE.Group, body: THREE.Group, height: number): Character3D {
    const rest = new Map<string, THREE.Euler>();
    for (const [name, joint] of this.joints) rest.set(name, joint.rotation.clone());
    const eyes: THREE.Object3D[] = [];
    root.traverse((object) => {
      if (object.name === 'eye') {
        object.userData.openY = object.scale.y;
        eyes.push(object);
      }
    });
    return {
      kind,
      root,
      body,
      joints: this.joints,
      rest,
      bodyHeight: body.position.y,
      eyes,
      height,
    };
  }
}

export function eyes(
  parent: THREE.Object3D,
  spread: number,
  y: number,
  z: number,
  size: number,
  iris?: string,
) {
  for (const side of [-1, 1]) {
    const white = shape(ball(size, 16), glossy('#ffffff'));
    white.name = 'eye';
    at(white, side * spread, y, z, [1, 1.15, 0.6]);
    parent.add(white);
    const dot = shape(ball(size * 0.62, 12), glossy(iris ?? '#1d1b26'), false);
    at(dot, 0, -size * 0.1, size * 0.55);
    white.add(dot);
    if (iris) {
      const pupil = shape(ball(size * 0.32, 10), glossy('#141218'), false);
      at(pupil, 0, 0, size * 0.42);
      dot.add(pupil);
    }
    const shine = shape(
      ball(size * 0.2, 8),
      new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      false,
    );
    at(shine, size * 0.25, size * 0.3, size * 0.95);
    white.add(shine);
  }
}

function limb(
  b: Builder,
  name: string,
  parent: THREE.Object3D,
  from: [number, number, number],
  length: number,
  radius: number,
  colour: string,
  end: string,
  restZ = 0,
  restX = 0,
) {
  const joint = b.joint(name, parent, ...from, new THREE.Euler(restX, 0, restZ));
  joint.add(at(shape(rod(radius, radius * 0.92, length), toon(colour)), 0, -length / 2, 0));
  joint.add(at(shape(ball(radius * 1.1, 16), toon(colour), false), 0, 0, 0));
  joint.add(at(shape(ball(radius * 1.15, 16), toon(end)), 0, -length, 0.02));
  return joint;
}

function chain(
  b: Builder,
  prefix: string,
  count: number,
  parent: THREE.Object3D,
  from: [number, number, number],
  length: number,
  thick: number,
  thin: number,
  colour: string,
  firstRest: THREE.Euler,
  nextRest: THREE.Euler,
): THREE.Object3D {
  let joint: THREE.Object3D = parent;
  for (let i = 0; i < count; i++) {
    const r0 = thick + ((thin - thick) * i) / count;
    const r1 = thick + ((thin - thick) * (i + 1)) / count;
    const [x, y, z]: [number, number, number] = i === 0 ? from : [0, -length, 0];
    joint = b.joint(`${prefix}-${i}`, joint, x, y, z, i === 0 ? firstRest : nextRest);
    joint.add(at(shape(rod(r0, r1, length), toon(colour)), 0, -length / 2, 0));
    joint.add(at(shape(ball(r0, 12), toon(colour), false), 0, 0, 0));
  }
  return joint;
}

export function buildElephant(): Character3D {
  const b = new Builder();
  const grey = '#9aa6b4';
  const dark = '#8592a1';
  const pink = '#f1b7c6';
  const root = new THREE.Group();
  const body = b.joint('body', root, 0, 0.95, 0);
  body.add(at(shape(ball(0.5, 32), toon(grey)), 0, 0.05, 0, [1, 0.95, 0.85]));
  body.add(at(shape(ball(0.36, 24), toon('#b4bfcb'), false), 0, 0.0, 0.17, [0.95, 0.9, 0.6]));

  limb(b, 'leg-left', body, [-0.22, -0.28, 0], 0.55, 0.15, dark, '#d9dde3');
  limb(b, 'leg-right', body, [0.22, -0.28, 0], 0.55, 0.15, dark, '#d9dde3');
  limb(b, 'arm-left', body, [-0.42, 0.28, 0.05], 0.42, 0.12, grey, '#d9dde3', -0.35);
  limb(b, 'arm-right', body, [0.42, 0.28, 0.05], 0.42, 0.12, grey, '#d9dde3', 0.35);

  const head = b.joint('head', body, 0, 0.5, 0.08);
  head.add(at(shape(ball(0.42, 32), toon(grey)), 0, 0.3, 0));
  eyes(head, 0.15, 0.4, 0.37, 0.07);
  for (const side of [-1, 1]) {
    head.add(at(shape(ball(0.06, 12), toon(pink), false), side * 0.25, 0.22, 0.33, [1, 0.7, 0.4]));
    const tusk = shape(new THREE.ConeGeometry(0.035, 0.14, 12), toon('#fffaf0'));
    tusk.rotation.x = Math.PI * 0.75;
    head.add(at(tusk, side * 0.13, 0.14, 0.36));
    const ear = b.joint(side < 0 ? 'ear-left' : 'ear-right', head, side * 0.34, 0.34, -0.04);
    ear.add(at(shape(ball(0.3, 24), toon(dark)), side * 0.2, 0, 0, [1, 1.15, 0.18]));
    ear.add(at(shape(ball(0.22, 20), toon(pink), false), side * 0.21, -0.02, 0.04, [1, 1.1, 0.1]));
  }
  const tip = chain(
    b,
    'trunk',
    TRUNK_SEGMENTS,
    head,
    [0, 0.2, 0.38],
    0.13,
    0.12,
    0.06,
    grey,
    new THREE.Euler(-0.5, 0, 0),
    new THREE.Euler(-0.14, 0, 0),
  );
  tip.add(at(shape(rod(0.07, 0.07, 0.03), toon(dark)), 0, -0.13, 0));

  const tail = chain(
    b,
    'tail',
    TAIL_SEGMENTS.elephant,
    body,
    [0, -0.05, -0.42],
    0.12,
    0.035,
    0.025,
    dark,
    new THREE.Euler(0.5, 0, 0),
    new THREE.Euler(0.1, 0, 0),
  );
  tail.add(at(shape(ball(0.05, 10), toon('#4b4f5c')), 0, -0.14, 0, [1, 1.6, 1]));
  return b.finish('elephant', root, body, 2.0);
}

export function buildCat(): Character3D {
  const b = new Builder();
  const orange = '#f4a259';
  const cream = '#fde8c8';
  const pink = '#f3a1b5';
  const root = new THREE.Group();
  const body = b.joint('body', root, 0, 0.72, 0);
  body.add(at(shape(ball(0.36, 32), toon(orange)), 0, 0.08, 0, [1, 1.1, 0.9]));
  body.add(at(shape(ball(0.26, 24), toon(cream), false), 0, 0.04, 0.14, [0.9, 1.05, 0.7]));

  limb(b, 'leg-left', body, [-0.15, -0.25, 0], 0.42, 0.1, orange, cream);
  limb(b, 'leg-right', body, [0.15, -0.25, 0], 0.42, 0.1, orange, cream);
  limb(b, 'arm-left', body, [-0.31, 0.26, 0.04], 0.34, 0.085, orange, cream, -0.3);
  limb(b, 'arm-right', body, [0.31, 0.26, 0.04], 0.34, 0.085, orange, cream, 0.3);

  const head = b.joint('head', body, 0, 0.44, 0.04);
  head.add(at(shape(ball(0.4, 32), toon(orange)), 0, 0.3, 0, [1.12, 0.95, 1]));
  head.add(at(shape(ball(0.2, 20), toon(cream), false), 0, 0.18, 0.27, [1.3, 0.8, 0.6]));
  eyes(head, 0.15, 0.36, 0.35, 0.085, '#5fbf6a');
  head.add(at(shape(ball(0.04, 12), toon(pink), false), 0, 0.25, 0.4, [1.3, 0.9, 0.8]));
  for (const side of [-1, 1]) {
    const ear = b.joint(side < 0 ? 'ear-left' : 'ear-right', head, side * 0.24, 0.58, 0);
    const outer = shape(new THREE.ConeGeometry(0.13, 0.26, 16), toon(orange));
    ear.add(at(outer, 0, 0.1, 0));
    ear.rotation.z = -side * 0.3;
    const inner = shape(new THREE.ConeGeometry(0.075, 0.17, 12), toon(pink), false);
    ear.add(at(inner, 0, 0.07, 0.06, [1, 1, 0.4]));
    for (const lift of [-1, 0, 1]) {
      const whisker = new THREE.Mesh(rod(0.006, 0.006, 0.24), toon('#3b3440'));
      whisker.rotation.z = Math.PI / 2 + side * lift * 0.18;
      head.add(at(whisker, side * 0.3, 0.22 + lift * 0.035, 0.33));
    }
  }

  const tail = chain(
    b,
    'tail',
    TAIL_SEGMENTS.cat,
    body,
    [0, -0.1, -0.3],
    0.11,
    0.06,
    0.045,
    orange,
    new THREE.Euler(2.1, 0, 0),
    new THREE.Euler(0.12, 0, 0),
  );
  tail.add(at(shape(ball(0.05, 12), toon(cream)), 0, -0.11, 0));
  return b.finish('cat', root, body, 1.6);
}

export interface KidLook {
  skin: string;
  hair: string;
  shirt: string;
}

export const KID_HEAD_RADIUS = 0.34;

// One body shared by every child. Only the face and colours change.
export function buildKid(face: THREE.Texture, look: KidLook): Character3D {
  const b = new Builder();
  const root = new THREE.Group();
  const body = b.joint('body', root, 0, 0.78, 0);
  body.add(at(shape(new THREE.CapsuleGeometry(0.22, 0.28, 8, 20), toon(look.shirt)), 0, 0.2, 0));
  body.add(at(shape(rod(0.235, 0.25, 0.2), toon('#2f3d73')), 0, -0.06, 0));

  for (const [name, side] of [
    ['leg-left', -1],
    ['leg-right', 1],
  ] as const) {
    const leg = b.joint(name, body, side * 0.11, -0.12, 0);
    leg.add(at(shape(rod(0.08, 0.07, 0.5), toon(look.skin)), 0, -0.25, 0));
    leg.add(at(shape(ball(0.1, 16), toon('#e84a5f')), 0, -0.54, 0.05, [1, 0.6, 1.5]));
  }
  for (const [name, side] of [
    ['arm-left', -1],
    ['arm-right', 1],
  ] as const) {
    const arm = b.joint(name, body, side * 0.27, 0.4, 0, new THREE.Euler(0, 0, side * 0.15));
    arm.add(at(shape(ball(0.1, 16), toon(look.shirt), false), 0, 0, 0));
    arm.add(at(shape(rod(0.09, 0.085, 0.16), toon(look.shirt)), 0, -0.08, 0));
    arm.add(at(shape(rod(0.065, 0.06, 0.3), toon(look.skin)), 0, -0.3, 0));
    arm.add(at(shape(ball(0.075, 16), toon(look.skin)), 0, -0.47, 0));
  }

  body.add(at(shape(rod(0.08, 0.09, 0.14), toon(look.skin), false), 0, 0.5, 0));
  const head = b.joint('head', body, 0, 0.56, 0);
  const r = KID_HEAD_RADIUS;
  const front = new THREE.SphereGeometry(r, 40, 30, 0, Math.PI);
  front.setAttribute(
    'uv',
    new THREE.BufferAttribute(frontUVs(front.attributes.position!.array, r), 2),
  );
  const faceMesh = shape(front, toon('#ffffff', face));
  faceMesh.name = 'face';
  head.add(at(faceMesh, 0, r, 0));
  head.add(
    at(shape(new THREE.SphereGeometry(r, 40, 30, Math.PI, Math.PI), toon(look.skin)), 0, r, 0),
  );
  for (const side of [-1, 1]) {
    head.add(at(shape(ball(0.07, 12), toon(look.skin)), side * r * 0.98, r * 0.95, 0, [0.6, 1, 1]));
  }
  // Hair: a cap over the top and the back of the head.
  const hairMaterial = toon(look.hair);
  const cap = shape(
    new THREE.SphereGeometry(r * 1.05, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.3),
    hairMaterial,
  );
  cap.name = 'hair';
  head.add(at(cap, 0, r, 0));
  const back = shape(
    new THREE.SphereGeometry(r * 1.04, 40, 30, Math.PI * 1.08, Math.PI * 0.84, 0, Math.PI * 0.62),
    hairMaterial,
  );
  back.name = 'hair';
  head.add(at(back, 0, r, 0));
  return b.finish('kid', root, body, 1.7);
}

// A drawing, inflated into a puffy shape, standing on the ground.
export function buildDrawing(
  inflated: InflatedMesh,
  picture: THREE.Texture,
  height = 1.3,
): Character3D {
  const b = new Builder();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(inflated.positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(inflated.uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(inflated.indices, 1));
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const scale = height / Math.max(1, box.max.y - box.min.y);
  geometry.translate(-(box.min.x + box.max.x) / 2, -box.min.y, 0);
  geometry.scale(scale, scale, scale);
  geometry.computeVertexNormals();

  const root = new THREE.Group();
  const body = b.joint('body', root, 0, 0, 0);
  const mesh = shape(geometry, toon('#ffffff', picture));
  mesh.name = 'drawing';
  body.add(mesh);
  return b.finish('drawing', root, body, height);
}

export function applyPose(character: Character3D, pose: Pose3D, blink = 0): void {
  for (const eye of character.eyes) {
    eye.scale.y = (eye.userData.openY as number) * (1 - 0.92 * blink);
  }
  for (const [name, joint] of character.joints) {
    const rest = character.rest.get(name)!;
    const turn = pose.joints[name];
    joint.rotation.set(rest.x + (turn?.x ?? 0), rest.y + (turn?.y ?? 0), rest.z + (turn?.z ?? 0));
  }
  character.body.position.y = character.bodyHeight + pose.lift;
  character.body.scale.set(1 / Math.sqrt(pose.squash), pose.squash, 1 / Math.sqrt(pose.squash));
}
