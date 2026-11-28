import * as THREE from 'three';
import type { ClipName } from './motion';

// 3D TEST (spike): moving a real 3D character (a .glb from an artist or an AI
// tool) with a standard human skeleton. The bones are found by name, whatever
// tool made them, and the moves are made in the character's own space, so
// they work on any human skeleton.

export const HUMAN_BONES = [
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  'leftUpperArm',
  'leftLowerArm',
  'leftHand',
  'rightUpperArm',
  'rightLowerArm',
  'rightHand',
  'leftUpperLeg',
  'leftLowerLeg',
  'leftFoot',
  'rightUpperLeg',
  'rightLowerLeg',
  'rightFoot',
] as const;
export type HumanBone = (typeof HUMAN_BONES)[number];

export const REQUIRED_BONES: readonly HumanBone[] = HUMAN_BONES.filter((b) => b !== 'chest');

// Bone names, written the way normalise() writes them.
function sided(side: 'left' | 'right', names: string[]): string[] {
  const s = side[0]!;
  const out: string[] = [];
  for (const name of names) {
    out.push(`${side}${name}`, `${name}${s}`, `${s}${name}`, `${name}${side}`);
  }
  return out;
}

const ALIASES: Record<HumanBone, string[]> = {
  hips: ['hips', 'pelvis', 'hip'],
  spine: ['spine', 'spine01', 'spine0', 'abdomen'],
  chest: ['spine2', 'chest', 'spine02', 'upperchest', 'spine1', 'spine03'],
  neck: ['neck', 'neck01', 'neck1'],
  head: ['head'],
  leftUpperArm: sided('left', ['arm', 'upperarm', 'uparm']),
  leftLowerArm: sided('left', ['forearm', 'lowerarm', 'elbow']),
  leftHand: sided('left', ['hand', 'wrist']),
  rightUpperArm: sided('right', ['arm', 'upperarm', 'uparm']),
  rightLowerArm: sided('right', ['forearm', 'lowerarm', 'elbow']),
  rightHand: sided('right', ['hand', 'wrist']),
  leftUpperLeg: sided('left', ['upleg', 'upperleg', 'thigh']),
  leftLowerLeg: sided('left', ['leg', 'lowerleg', 'shin', 'calf', 'knee']),
  leftFoot: sided('left', ['foot', 'ankle']),
  rightUpperLeg: sided('right', ['upleg', 'upperleg', 'thigh']),
  rightLowerLeg: sided('right', ['leg', 'lowerleg', 'shin', 'calf', 'knee']),
  rightFoot: sided('right', ['foot', 'ankle']),
};

// "mixamorig:LeftForeArm" -> "leftforearm", "upper_arm.L" -> "upperarml".
export function normalise(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/^mixamorig\d*[:_]?/, '')
      // Tool prefixes only count with a separator, so "RightArm" keeps its "rig".
      .replace(/^(bip0?1|def|cc_base|rig|armature)[_:.\s-]+/, '')
      .replace(/[^a-z0-9]/g, '')
  );
}

export function findHumanBones(root: THREE.Object3D): Partial<Record<HumanBone, THREE.Bone>> {
  const byName = new Map<string, THREE.Bone>();
  root.traverse((object) => {
    if (object instanceof THREE.Bone) {
      const key = normalise(object.name);
      if (!byName.has(key)) byName.set(key, object);
    }
  });
  const found: Partial<Record<HumanBone, THREE.Bone>> = {};
  const used = new Set<THREE.Bone>();
  for (const bone of HUMAN_BONES) {
    for (const alias of ALIASES[bone]) {
      const match = byName.get(alias);
      if (match && !used.has(match)) {
        found[bone] = match;
        used.add(match);
        break;
      }
    }
  }
  return found;
}

export function missingBones(found: Partial<Record<HumanBone, THREE.Bone>>): HumanBone[] {
  return REQUIRED_BONES.filter((bone) => !found[bone]);
}

// A turn in the character's own space: x to its left, y up, z forwards.
type Turn = [axis: [number, number, number], angle: number];

export interface HumanPose {
  lift: number;
  turns: Partial<Record<HumanBone, Turn[]>>;
}

const X: [number, number, number] = [1, 0, 0];
const Y: [number, number, number] = [0, 1, 0];
const Z: [number, number, number] = [0, 0, 1];

// The moves for a human skeleton. Positive x turns swing a leg backwards, so
// forwards is negative. The character's left is +x.
export function humanPoseAt(clip: ClipName, seconds: number): HumanPose {
  const t = seconds;
  const turns: Partial<Record<HumanBone, Turn[]>> = {};
  let lift = 0;
  if (clip === 'idle') {
    turns.chest = [[X, 0.02 * Math.sin(t * 2)]];
    turns.head = [
      [Y, 0.15 * Math.sin(t * 0.7)],
      [Z, 0.04 * Math.sin(t)],
    ];
    turns.leftUpperArm = [[Z, 0.04 * Math.sin(t * 2)]];
    turns.rightUpperArm = [[Z, -0.04 * Math.sin(t * 2)]];
  } else if (clip === 'walk') {
    const step = Math.sin(t * 6);
    lift = 0.025 * Math.abs(Math.cos(t * 6));
    turns.leftUpperLeg = [[X, -0.5 * step]];
    turns.rightUpperLeg = [[X, 0.5 * step]];
    turns.leftLowerLeg = [[X, 0.6 * Math.max(0, -Math.cos(t * 6 + 0.6))]];
    turns.rightLowerLeg = [[X, 0.6 * Math.max(0, Math.cos(t * 6 + 0.6))]];
    turns.leftUpperArm = [[X, 0.45 * step]];
    turns.rightUpperArm = [[X, -0.45 * step]];
    turns.leftLowerArm = [[X, -0.25]];
    turns.rightLowerArm = [[X, -0.25]];
    turns.spine = [[Y, 0.08 * step]];
    turns.head = [[Y, -0.06 * step]];
  } else if (clip === 'wave') {
    turns.rightUpperArm = [[Z, -2.4]];
    turns.rightLowerArm = [[Z, -0.4 + 0.45 * Math.sin(t * 8)]];
    turns.head = [
      [Z, -0.1],
      [Y, -0.15],
    ];
    turns.chest = [[Z, 0.05]];
  } else {
    const beat = Math.sin(t * 5);
    lift = 0.06 * Math.abs(beat);
    turns.hips = [
      [Y, 0.3 * Math.sin(t * 2.5)],
      [Z, 0.08 * beat],
    ];
    turns.leftUpperArm = [[Z, 2.1 + 0.4 * beat]];
    turns.rightUpperArm = [[Z, -2.1 + 0.4 * beat]];
    turns.leftLowerArm = [[Z, 0.4 * beat]];
    turns.rightLowerArm = [[Z, 0.4 * beat]];
    turns.leftUpperLeg = [[X, -0.35 * Math.max(0, beat)]];
    turns.rightUpperLeg = [[X, 0.35 * Math.min(0, beat)]];
    turns.leftLowerLeg = [[X, 0.6 * Math.max(0, beat)]];
    turns.rightLowerLeg = [[X, -0.6 * Math.min(0, beat)]];
    turns.head = [[Z, -0.15 * beat]];
  }
  return { lift, turns };
}

export interface HumanRig {
  root: THREE.Object3D;
  bones: Partial<Record<HumanBone, THREE.Bone>>;
  rest: Map<THREE.Bone, THREE.Quaternion>;
  // Turns that bring the arms down from a T-pose or A-pose, in character space.
  armsDown: Partial<Record<HumanBone, THREE.Quaternion>>;
}

function worldPosition(object: THREE.Object3D): THREE.Vector3 {
  return new THREE.Vector3().setFromMatrixPosition(object.matrixWorld);
}

export function prepareRig(root: THREE.Object3D): HumanRig {
  root.updateWorldMatrix(true, true);
  const bones = findHumanBones(root);
  const rest = new Map<THREE.Bone, THREE.Quaternion>();
  for (const bone of Object.values(bones)) rest.set(bone, bone.quaternion.clone());

  const toCharacter = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const armsDown: Partial<Record<HumanBone, THREE.Quaternion>> = {};
  for (const [upper, lower, side] of [
    ['leftUpperArm', 'leftLowerArm', 1],
    ['rightUpperArm', 'rightLowerArm', -1],
  ] as const) {
    const a = bones[upper];
    const b = bones[lower];
    if (!a || !b) continue;
    const from = worldPosition(a).applyMatrix4(toCharacter);
    const to = worldPosition(b).applyMatrix4(toCharacter);
    const direction = to.sub(from).normalize();
    const hanging = new THREE.Vector3(side * 0.15, -1, 0.04).normalize();
    if (direction.angleTo(hanging) > 0.35) {
      armsDown[upper] = new THREE.Quaternion().setFromUnitVectors(direction, hanging);
    }
  }
  return { root, bones, rest, armsDown };
}

const parentTurn = new THREE.Quaternion();
const characterTurn = new THREE.Quaternion();
const turn = new THREE.Quaternion();
const step = new THREE.Quaternion();
const axis = new THREE.Vector3();

// Sets every found bone to its resting turn plus the pose's turns, which are
// given in the character's own space.
export function applyHumanPose(rig: HumanRig, pose: HumanPose): void {
  rig.root.updateWorldMatrix(true, false);
  rig.root.getWorldQuaternion(characterTurn);
  for (const name of HUMAN_BONES) {
    const bone = rig.bones[name];
    if (!bone) continue;
    const rest = rig.rest.get(bone)!;
    // In character space: first bring the arm down, then the move's turns.
    turn.identity();
    const down = rig.armsDown[name];
    if (down) turn.copy(down);
    for (const [[x, y, z], angle] of pose.turns[name] ?? []) {
      step.setFromAxisAngle(axis.set(x, y, z), angle);
      turn.premultiply(step);
    }
    // To world space, then into the bone's parent space.
    turn.premultiply(characterTurn).multiply(characterTurn.clone().invert());
    bone.parent!.updateWorldMatrix(true, false);
    bone.parent!.getWorldQuaternion(parentTurn);
    bone.quaternion.copy(parentTurn).invert().multiply(turn).multiply(parentTurn).multiply(rest);
    bone.updateMatrixWorld(true);
  }
}

// Face shapes (morph targets), found by name.
export type FaceShapeName = 'blink' | 'talk' | 'smile';

export interface FaceShape {
  mesh: THREE.Mesh;
  index: number;
}

export function faceShapeKind(name: string): FaceShapeName | null {
  const n = normalise(name);
  if (/blink|eyesclosed|eyeclose|eyesclose/.test(n)) return 'blink';
  if (/jawopen|mouthopen|^visemeaa$|^aa$|^a$|^ah$|talk/.test(n)) return 'talk';
  if (/smile|happy|joy/.test(n)) return 'smile';
  return null;
}

export function findFaceShapes(root: THREE.Object3D): Record<FaceShapeName, FaceShape[]> {
  const found: Record<FaceShapeName, FaceShape[]> = { blink: [], talk: [], smile: [] };
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || !object.morphTargetDictionary) return;
    for (const [name, index] of Object.entries(object.morphTargetDictionary)) {
      const kind = faceShapeKind(name);
      if (kind) found[kind].push({ mesh: object, index });
    }
  });
  return found;
}

// How closed the eyes are (0 to 1): a quick blink every few seconds, at
// slightly uneven times so characters don't blink together.
export function blinkAt(seconds: number, offset = 0): number {
  const period = 3.7 + 0.6 * Math.sin(offset * 12.9898);
  const phase = ((seconds + offset * 1.3) % period) / period;
  const blinkLength = 0.16 / period;
  if (phase > blinkLength) return 0;
  return Math.sin((phase / blinkLength) * Math.PI);
}

// A stand-in for talking until narration drives it: a mouth that opens and
// closes in an uneven, speech-like rhythm.
export function talkAt(seconds: number): number {
  const t = seconds;
  const open = 0.5 + 0.3 * Math.sin(t * 11) + 0.2 * Math.sin(t * 17.3 + 1);
  const pause = Math.sin(t * 1.7) > 0.75 ? 0 : 1;
  return Math.max(0, Math.min(1, open)) * pause;
}

export function setFaceShapes(
  shapes: Record<FaceShapeName, FaceShape[]>,
  amounts: Record<FaceShapeName, number>,
): void {
  for (const kind of ['blink', 'talk', 'smile'] as const) {
    for (const { mesh, index } of shapes[kind]) {
      if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[index] = amounts[kind];
    }
  }
}
