import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import {
  applyHumanPose,
  blinkAt,
  findFaceShapes,
  humanPoseAt,
  missingBones,
  normalise,
  prepareRig,
  setFaceShapes,
  talkAt,
  type FaceShape,
  type FaceShapeName,
  type HumanBone,
  type HumanRig,
} from './humanoid';
import type { ClipName } from './motion';

// 3D TEST (spike): a real 3D character from a .glb file, read on the device.

export interface ModelReport {
  bytes: number;
  triangles: number;
  largestTexture: number;
  bonesFound: number;
  missing: HumanBone[];
  faceShapes: FaceShapeName[];
  moves: string[];
}

export interface LoadedModel {
  // Places the character; the file's own scene sits inside.
  root: THREE.Group;
  scene: THREE.Object3D;
  rig: HumanRig;
  face: Record<FaceShapeName, FaceShape[]>;
  clips: THREE.AnimationClip[];
  mixer: THREE.AnimationMixer;
  playing: THREE.AnimationAction | null;
  // How far the current move lifts the character, in metres.
  lift: number;
  report: ModelReport;
}

export function parseGlb(
  buffer: ArrayBuffer,
): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return new Promise((resolve, reject) => {
    loader.parse(
      buffer,
      '',
      (gltf) => resolve(gltf),
      (error) => reject(new Error(String(error))),
    );
  });
}

export function exportGlb(
  scene: THREE.Object3D,
  clips: THREE.AnimationClip[],
): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    new GLTFExporter().parse(
      scene,
      (result) => {
        if (result instanceof ArrayBuffer) resolve(result);
        else reject(new Error('Expected a binary .glb'));
      },
      (error) => reject(new Error(String(error))),
      { binary: true, animations: clips },
    );
  });
}

function measure(scene: THREE.Object3D): { triangles: number; largestTexture: number } {
  let triangles = 0;
  let largestTexture = 0;
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const g = object.geometry as THREE.BufferGeometry;
    triangles += (g.index ? g.index.count : g.attributes.position!.count) / 3;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) {
          const image = value.image as { width?: number; height?: number } | undefined;
          largestTexture = Math.max(largestTexture, image?.width ?? 0, image?.height ?? 0);
        }
      }
    }
  });
  return { triangles: Math.round(triangles), largestTexture };
}

export function prepareModel(
  file: { scene: THREE.Group; animations: THREE.AnimationClip[] },
  bytes: number,
  height = 1.35,
): LoadedModel {
  const scene = file.scene;
  scene.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.castShadow = true;
      object.receiveShadow = true;
      // Skinned meshes move away from their resting box; never hide them by mistake.
      object.frustumCulled = false;
    }
  });
  scene.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(scene);
  const size = box.getSize(new THREE.Vector3());
  const scale = height / Math.max(0.001, size.y);
  scene.scale.multiplyScalar(scale);
  scene.updateWorldMatrix(true, true);
  const fitted = new THREE.Box3().setFromObject(scene);
  scene.position.x -= (fitted.min.x + fitted.max.x) / 2;
  scene.position.z -= (fitted.min.z + fitted.max.z) / 2;
  scene.position.y -= fitted.min.y;

  const root = new THREE.Group();
  root.add(scene);
  root.updateWorldMatrix(true, true);
  const rig = prepareRig(scene);
  const face = findFaceShapes(scene);
  const { triangles, largestTexture } = measure(scene);
  const report: ModelReport = {
    bytes,
    triangles,
    largestTexture,
    bonesFound: Object.keys(rig.bones).length,
    missing: missingBones(rig.bones),
    faceShapes: (['blink', 'talk', 'smile'] as const).filter((k) => face[k].length > 0),
    moves: file.animations.map((clip) => clip.name),
  };
  return {
    root,
    scene,
    rig,
    face,
    clips: file.animations,
    mixer: new THREE.AnimationMixer(scene),
    playing: null,
    lift: 0,
    report,
  };
}

// A move stored in the file is used when its name matches; otherwise the
// app's own move for a human skeleton.
export function clipFor(model: LoadedModel, move: ClipName): THREE.AnimationClip | null {
  return model.clips.find((clip) => normalise(clip.name).includes(move)) ?? null;
}

export function updateModel(
  model: LoadedModel,
  move: ClipName,
  seconds: number,
  delta: number,
  talking: boolean,
  offset: number,
): void {
  const clip = clipFor(model, move);
  if (clip) {
    if (model.playing?.getClip() !== clip) {
      model.playing?.stop();
      model.playing = model.mixer.clipAction(clip).play();
    }
    model.mixer.update(delta);
    model.lift = 0;
  } else {
    if (model.playing) {
      model.playing.stop();
      model.playing = null;
    }
    if (model.report.missing.length === 0) {
      const pose = humanPoseAt(move, seconds + offset);
      applyHumanPose(model.rig, pose);
      model.lift = pose.lift;
    }
  }
  setFaceShapes(model.face, {
    blink: blinkAt(seconds, offset),
    talk: talking ? talkAt(seconds) : 0,
    smile: move === 'dance' || move === 'wave' ? 0.8 : 0.25,
  });
}
