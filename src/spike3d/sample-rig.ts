import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 3D TEST (spike): a test character made in code the way a real one comes
// from a rigging tool: one skinned mesh, a Mixamo-style skeleton in a T-pose,
// face shapes for blinking, talking and smiling, and a short "idle" move. It
// checks the whole path a real .glb takes, until real characters arrive.

interface BoneSpec {
  name: string;
  parent: string | null;
  at: [number, number, number];
}

// Positions relative to the parent bone. The character faces +z, and its
// left is +x. Arms point straight out sideways (a T-pose).
const BONES: BoneSpec[] = [
  { name: 'Hips', parent: null, at: [0, 0.6, 0] },
  { name: 'Spine', parent: 'Hips', at: [0, 0.08, 0] },
  { name: 'Spine1', parent: 'Spine', at: [0, 0.08, 0] },
  { name: 'Spine2', parent: 'Spine1', at: [0, 0.08, 0] },
  { name: 'Neck', parent: 'Spine2', at: [0, 0.1, 0] },
  { name: 'Head', parent: 'Neck', at: [0, 0.06, 0] },
  { name: 'LeftShoulder', parent: 'Spine2', at: [0.06, 0.06, 0] },
  { name: 'LeftArm', parent: 'LeftShoulder', at: [0.08, 0, 0] },
  { name: 'LeftForeArm', parent: 'LeftArm', at: [0.18, 0, 0] },
  { name: 'LeftHand', parent: 'LeftForeArm', at: [0.16, 0, 0] },
  { name: 'RightShoulder', parent: 'Spine2', at: [-0.06, 0.06, 0] },
  { name: 'RightArm', parent: 'RightShoulder', at: [-0.08, 0, 0] },
  { name: 'RightForeArm', parent: 'RightArm', at: [-0.18, 0, 0] },
  { name: 'RightHand', parent: 'RightForeArm', at: [-0.16, 0, 0] },
  { name: 'LeftUpLeg', parent: 'Hips', at: [0.08, -0.04, 0] },
  { name: 'LeftLeg', parent: 'LeftUpLeg', at: [0, -0.26, 0] },
  { name: 'LeftFoot', parent: 'LeftLeg', at: [0, -0.24, 0] },
  { name: 'RightUpLeg', parent: 'Hips', at: [-0.08, -0.04, 0] },
  { name: 'RightLeg', parent: 'RightUpLeg', at: [0, -0.26, 0] },
  { name: 'RightFoot', parent: 'RightLeg', at: [0, -0.24, 0] },
];

// Names as they arrive after loading a Mixamo .glb ("mixamorig:" loses its colon).
const PREFIX = 'mixamorig';

type Face = 'eye' | 'mouth' | null;

interface Part {
  geometry: THREE.BufferGeometry;
  bone: string;
  colour: string;
  face: Face;
}

function placed(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry {
  geometry.applyMatrix4(matrix);
  return geometry;
}

const m = () => new THREE.Matrix4();

// A rod between two points.
function rod(from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number) {
  const length = from.distanceTo(to);
  const geometry = new THREE.CylinderGeometry(r1, r0, length, 14, 3);
  const middle = from.clone().add(to).multiplyScalar(0.5);
  const turn = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    to.clone().sub(from).normalize(),
  );
  return placed(geometry, m().compose(middle, turn, new THREE.Vector3(1, 1, 1)));
}

function ball(
  r: number,
  x: number,
  y: number,
  z: number,
  scale: [number, number, number] = [1, 1, 1],
) {
  return placed(
    new THREE.SphereGeometry(r, 20, 14),
    m().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(...scale)),
  );
}

export function makeSampleCharacter(): { scene: THREE.Group; clips: THREE.AnimationClip[] } {
  const bones = new Map<string, THREE.Bone>();
  const world = new Map<string, THREE.Vector3>();
  for (const spec of BONES) {
    const bone = new THREE.Bone();
    bone.name = `${PREFIX}${spec.name}`;
    bone.position.set(...spec.at);
    const parentWorld = spec.parent ? world.get(spec.parent)! : new THREE.Vector3();
    world.set(spec.name, parentWorld.clone().add(new THREE.Vector3(...spec.at)));
    if (spec.parent) bones.get(spec.parent)!.add(bone);
    bones.set(spec.name, bone);
  }
  const p = (name: string) => world.get(name)!;
  const skin = '#f0b98d';
  const shirt = '#e8483d';
  const shorts = '#2f6fd1';
  const hair = '#3a2418';

  const parts: Part[] = [
    { geometry: ball(0.17, 0, 0.6, 0, [1, 0.75, 0.9]), bone: 'Hips', colour: shorts, face: null },
    {
      geometry: ball(0.18, 0, 0.79, 0, [1, 1.05, 0.85]),
      bone: 'Spine1',
      colour: shirt,
      face: null,
    },
    { geometry: rod(p('Neck'), p('Head'), 0.06, 0.06), bone: 'Neck', colour: skin, face: null },
    { geometry: ball(0.21, 0, 1.17, 0), bone: 'Head', colour: skin, face: null },
    { geometry: ball(0.225, 0, 1.22, -0.02, [1, 0.8, 1]), bone: 'Head', colour: hair, face: null },
    {
      geometry: ball(0.05, 0.075, 1.19, 0.175, [1, 1.2, 0.6]),
      bone: 'Head',
      colour: '#ffffff',
      face: 'eye',
    },
    {
      geometry: ball(0.05, -0.075, 1.19, 0.175, [1, 1.2, 0.6]),
      bone: 'Head',
      colour: '#ffffff',
      face: 'eye',
    },
    { geometry: ball(0.028, 0.075, 1.19, 0.2), bone: 'Head', colour: '#2b1a12', face: 'eye' },
    { geometry: ball(0.028, -0.075, 1.19, 0.2), bone: 'Head', colour: '#2b1a12', face: 'eye' },
    {
      geometry: ball(0.045, 0, 1.08, 0.185, [1.3, 0.35, 0.4]),
      bone: 'Head',
      colour: '#8e2a2a',
      face: 'mouth',
    },
  ];
  for (const side of ['Left', 'Right']) {
    parts.push(
      {
        geometry: ball(0.07, p(`${side}Arm`).x, p(`${side}Arm`).y, 0),
        bone: `${side}Arm`,
        colour: shirt,
        face: null,
      },
      {
        geometry: rod(p(`${side}Arm`), p(`${side}ForeArm`), 0.05, 0.045),
        bone: `${side}Arm`,
        colour: skin,
        face: null,
      },
      {
        geometry: rod(p(`${side}ForeArm`), p(`${side}Hand`), 0.045, 0.04),
        bone: `${side}ForeArm`,
        colour: skin,
        face: null,
      },
      {
        geometry: ball(0.055, p(`${side}Hand`).x * 1.06, p(`${side}Hand`).y, 0),
        bone: `${side}Hand`,
        colour: skin,
        face: null,
      },
      {
        geometry: rod(p(`${side}UpLeg`), p(`${side}Leg`), 0.07, 0.06),
        bone: `${side}UpLeg`,
        colour: shorts,
        face: null,
      },
      {
        geometry: rod(p(`${side}Leg`), p(`${side}Foot`), 0.055, 0.05),
        bone: `${side}Leg`,
        colour: skin,
        face: null,
      },
      {
        geometry: ball(0.07, p(`${side}Foot`).x, 0.04, 0.04, [0.9, 0.55, 1.4]),
        bone: `${side}Foot`,
        colour: '#f2f2f2',
        face: null,
      },
    );
  }

  const order = BONES.map((b) => b.name);
  const faceOf: Face[] = [];
  const prepared = parts.map((part) => {
    const g = part.geometry;
    g.deleteAttribute('uv');
    const count = g.attributes.position!.count;
    const colour = new THREE.Color(part.colour);
    const colours = new Float32Array(count * 3);
    const skinIndex = new Uint16Array(count * 4);
    const skinWeight = new Float32Array(count * 4);
    const boneIndex = order.indexOf(part.bone);
    for (let i = 0; i < count; i++) {
      colours.set([colour.r, colour.g, colour.b], i * 3);
      skinIndex[i * 4] = boneIndex;
      skinWeight[i * 4] = 1;
      faceOf.push(part.face);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
    return g;
  });
  const geometry = mergeGeometries(prepared)!;

  // Face shapes, as whole positions (not offsets).
  const base = geometry.attributes.position!;
  const shape = (name: string, move: (v: THREE.Vector3, face: Face) => void) => {
    const out = new Float32Array(base.array.length);
    const v = new THREE.Vector3();
    for (let i = 0; i < base.count; i++) {
      v.fromBufferAttribute(base, i);
      move(v, faceOf[i] ?? null);
      out.set([v.x, v.y, v.z], i * 3);
    }
    const attribute = new THREE.BufferAttribute(out, 3);
    attribute.name = name;
    return attribute;
  };
  geometry.morphAttributes.position = [
    shape('eyeBlink', (v, face) => {
      if (face === 'eye') v.y = 1.19 + (v.y - 1.19) * 0.08;
    }),
    shape('jawOpen', (v, face) => {
      if (face === 'mouth') v.y = 1.075 + (v.y - 1.08) * 3.2;
    }),
    shape('mouthSmile', (v, face) => {
      if (face === 'mouth') {
        v.x *= 1.45;
        v.y += 0.12 * v.x * v.x * 40;
      }
    }),
  ];

  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = 'Body';
  mesh.updateMorphTargets();
  const rootBone = bones.get('Hips')!;
  mesh.add(rootBone);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(order.map((name) => bones.get(name)!)));

  const scene = new THREE.Group();
  scene.name = 'TestCharacter';
  scene.add(mesh);

  // A small nod, stored inside the file. Its name matches none of the moves, so the
  // app's own moves drive the body.
  const nod = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.25);
  const still = new THREE.Quaternion();
  const idle = new THREE.AnimationClip('nod', 2, [
    new THREE.QuaternionKeyframeTrack(
      `${PREFIX}Head.quaternion`,
      [0, 1, 2],
      [...still.toArray(), ...nod.toArray(), ...still.toArray()],
    ),
  ]);
  return { scene, clips: [idle] };
}
