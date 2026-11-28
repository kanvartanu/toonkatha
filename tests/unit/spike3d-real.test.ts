import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  AVATAR_OPTIONS,
  AVATAR_PARTS,
  buildAvatar,
  DEFAULT_AVATAR,
  isAvatarChoice,
  nearestColour,
  type AvatarChoice,
} from '../../src/spike3d/avatar';
import { applyPose } from '../../src/spike3d/characters';
import {
  applyHumanPose,
  blinkAt,
  faceShapeKind,
  findHumanBones,
  humanPoseAt,
  missingBones,
  normalise,
  prepareRig,
  talkAt,
} from '../../src/spike3d/humanoid';
import { clipFor, prepareModel, updateModel } from '../../src/spike3d/model';
import { CLIPS, poseAt } from '../../src/spike3d/motion';
import { makeSampleCharacter } from '../../src/spike3d/sample-rig';
import { Random } from '../../src/random';

// 3D TEST (spike) checks for real 3D characters and the avatar maker.

function boneChain(names: string[]): THREE.Group {
  const root = new THREE.Group();
  let parent: THREE.Object3D = root;
  for (const name of names) {
    const bone = new THREE.Bone();
    bone.name = name;
    parent.add(bone);
    parent = bone;
  }
  return root;
}

describe('finding a human skeleton by its bone names', () => {
  it('reads the names different tools use', () => {
    expect(normalise('mixamorig:LeftForeArm')).toBe('leftforearm');
    expect(normalise('mixamorigLeftForeArm')).toBe('leftforearm');
    expect(normalise('upper_arm.L')).toBe('upperarml');
    expect(normalise('DEF-thigh.R')).toBe('thighr');
    // "Right" starts with "rig", which must not be taken as a tool prefix.
    expect(normalise('RightArm')).toBe('rightarm');
  });

  it('finds every bone of a Mixamo-style skeleton', () => {
    const { scene } = makeSampleCharacter();
    const bones = findHumanBones(scene);
    expect(missingBones(bones)).toEqual([]);
    expect(bones.leftUpperArm?.name).toBe('mixamorigLeftArm');
    expect(bones.rightLowerLeg?.name).toBe('mixamorigRightLeg');
    expect(bones.chest?.name).toBe('mixamorigSpine2');
  });

  it('finds bones named the Blender (Rigify) way', () => {
    const root = new THREE.Group();
    root.add(boneChain(['hips', 'spine', 'chest', 'neck', 'head']));
    for (const s of ['L', 'R']) {
      root.add(boneChain([`upper_arm.${s}`, `forearm.${s}`, `hand.${s}`]));
      root.add(boneChain([`thigh.${s}`, `shin.${s}`, `foot.${s}`]));
    }
    expect(missingBones(findHumanBones(root))).toEqual([]);
  });

  it('reports the bones it cannot find', () => {
    const root = boneChain(['Hips', 'Spine', 'Head']);
    expect(missingBones(findHumanBones(root))).toContain('leftUpperArm');
  });
});

describe('moving a real skeleton', () => {
  const tipOf = (bone: THREE.Object3D) => {
    bone.updateWorldMatrix(true, true);
    return new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld);
  };

  it('brings the arms down from a T-pose', () => {
    const { scene } = makeSampleCharacter();
    const rig = prepareRig(scene);
    expect(rig.armsDown.leftUpperArm).toBeDefined();
    applyHumanPose(rig, { lift: 0, turns: {} });
    const shoulder = tipOf(rig.bones.leftUpperArm!);
    const elbow = tipOf(rig.bones.leftLowerArm!);
    const direction = elbow.sub(shoulder).normalize();
    // Hanging down and slightly out to the character's left (+x).
    expect(direction.y).toBeLessThan(-0.9);
    expect(direction.x).toBeGreaterThan(0);
  });

  it('swings the legs when walking and raises the right hand to wave', () => {
    const { scene } = makeSampleCharacter();
    const rig = prepareRig(scene);
    let forwards = -Infinity;
    for (let t = 0; t < 1.2; t += 0.05) {
      applyHumanPose(rig, humanPoseAt('walk', t));
      forwards = Math.max(forwards, tipOf(rig.bones.leftFoot!).z);
    }
    expect(forwards).toBeGreaterThan(0.08);

    applyHumanPose(rig, humanPoseAt('wave', 0.3));
    const hand = tipOf(rig.bones.rightHand!);
    const head = tipOf(rig.bones.head!);
    expect(hand.y).toBeGreaterThan(head.y);
    // The character's right is -x.
    expect(hand.x).toBeLessThan(0);
  });

  it('gives finite turns for every move', () => {
    for (const clip of CLIPS) {
      for (const t of [0, 0.7, 2.1]) {
        for (const turns of Object.values(humanPoseAt(clip, t).turns)) {
          for (const [axis, angle] of turns) {
            expect([...axis, angle].every(Number.isFinite)).toBe(true);
          }
        }
      }
    }
  });
});

describe('face shapes', () => {
  it('reads the names different tools use', () => {
    expect(faceShapeKind('eyeBlink')).toBe('blink');
    expect(faceShapeKind('Eyes_Closed')).toBe('blink');
    expect(faceShapeKind('jawOpen')).toBe('talk');
    expect(faceShapeKind('viseme_aa')).toBe('talk');
    expect(faceShapeKind('mouthSmile')).toBe('smile');
    expect(faceShapeKind('browInnerUp')).toBe(null);
  });

  it('blinks briefly every few seconds, and talks with pauses', () => {
    let closed = 0;
    let open = 0;
    let talkingPause = 0;
    for (let t = 0; t < 20; t += 0.01) {
      if (blinkAt(t) > 0.5) closed++;
      else open++;
      if (talkAt(t) === 0) talkingPause++;
    }
    expect(closed).toBeGreaterThan(0);
    expect(closed / (closed + open)).toBeLessThan(0.05);
    expect(talkingPause).toBeGreaterThan(0);
  });
});

describe('a loaded 3D character', () => {
  it('is fitted to the stage, standing on the ground, with its report', () => {
    const file = makeSampleCharacter();
    const model = prepareModel({ scene: file.scene, animations: file.clips }, 1234, 1.35);
    model.root.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(model.root);
    expect(box.min.y).toBeCloseTo(0, 3);
    expect(box.max.y - box.min.y).toBeCloseTo(1.35, 2);
    expect(model.report.bonesFound).toBe(17);
    expect(model.report.missing).toEqual([]);
    expect(model.report.faceShapes).toEqual(['blink', 'talk', 'smile']);
    expect(model.report.moves).toEqual(['nod']);
    expect(model.report.triangles).toBeGreaterThan(1000);
  });

  it('uses a move from the file when its name matches, and its own moves otherwise', () => {
    const file = makeSampleCharacter();
    const wave = new THREE.AnimationClip('Wave_Loop', 1, []);
    const model = prepareModel({ scene: file.scene, animations: [...file.clips, wave] }, 1);
    expect(clipFor(model, 'wave')).toBe(wave);
    expect(clipFor(model, 'walk')).toBe(null);
    updateModel(model, 'wave', 0.5, 0.016, false, 0);
    expect(model.playing?.getClip()).toBe(wave);
    updateModel(model, 'walk', 0.5, 0.016, true, 0);
    expect(model.playing).toBe(null);
  });

  it('opens its mouth when talking', () => {
    const file = makeSampleCharacter();
    const model = prepareModel({ scene: file.scene, animations: [] }, 1);
    expect(model.face.talk.length).toBe(1);
    const { mesh, index } = model.face.talk[0]!;
    let widest = 0;
    for (let t = 0; t < 3; t += 0.05) {
      updateModel(model, 'idle', t, 0.05, true, 0);
      widest = Math.max(widest, mesh.morphTargetInfluences![index]!);
    }
    expect(widest).toBeGreaterThan(0.5);
    updateModel(model, 'idle', 1, 0.05, false, 0);
    expect(mesh.morphTargetInfluences![index]).toBe(0);
  });
});

describe('make your character', () => {
  it('builds every option of every part, with the joints the moves use', () => {
    for (const part of AVATAR_PARTS) {
      for (const option of AVATAR_OPTIONS[part]) {
        const choice = { ...DEFAULT_AVATAR, [part]: option } as AvatarChoice;
        const avatar = buildAvatar(choice);
        for (const joint of ['body', 'head', 'arm-left', 'arm-right', 'leg-left', 'leg-right']) {
          expect(avatar.joints.has(joint), `${part}=${option} ${joint}`).toBe(true);
        }
        expect(avatar.eyes.length).toBe(2);
        applyPose(avatar, poseAt('kid', 'dance', 1.3), 0.5);
        const box = new THREE.Box3().setFromObject(avatar.root);
        expect(Number.isFinite(box.max.y)).toBe(true);
      }
    }
  });

  it('stands on the ground at about a child-character height', () => {
    const random = new Random('avatar-test');
    for (let i = 0; i < 20; i++) {
      const choice = Object.fromEntries(
        AVATAR_PARTS.map((part) => [part, random.pick([...AVATAR_OPTIONS[part]])]),
      ) as AvatarChoice;
      const avatar = buildAvatar(choice);
      applyPose(avatar, { lift: 0, squash: 1, joints: {} });
      avatar.root.updateWorldMatrix(true, true);
      const box = new THREE.Box3().setFromObject(avatar.root);
      expect(box.min.y).toBeGreaterThan(-0.06);
      expect(box.min.y).toBeLessThan(0.06);
      expect(box.max.y).toBeGreaterThan(1.3);
      expect(box.max.y).toBeLessThan(1.9);
    }
  });

  it('only accepts saved choices that are real options', () => {
    expect(isAvatarChoice(DEFAULT_AVATAR)).toBe(true);
    expect(isAvatarChoice({ ...DEFAULT_AVATAR, hairStyle: 'mohawk' })).toBe(false);
    expect(isAvatarChoice({ ...DEFAULT_AVATAR, skin: undefined })).toBe(false);
    expect(isAvatarChoice(null)).toBe(false);
    expect(isAvatarChoice('curly')).toBe(false);
  });

  it('suggests the nearest skin and hair colours from a photo', () => {
    expect(nearestColour([215, 160, 115], AVATAR_OPTIONS.skin)).toBe('#d9a074');
    expect(nearestColour([20, 15, 12], AVATAR_OPTIONS.hairColour)).toBe('#1b1411');
  });
});
