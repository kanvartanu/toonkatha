import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Random } from '../random';
import {
  applyPose,
  buildCat,
  buildDrawing,
  buildElephant,
  buildKid,
  toon,
  type Character3D,
  type KidLook,
} from './characters';
import { defaultAlignment, hex, type Alignment, type Colour } from './face';
import { cartoonFace, drawGuideView, photoFace, sampleColours, type Picture } from './face-canvas';
import { inflate, isClosedShape, maskFromDrawing } from './inflate';
import { CLIPS, poseAt, type ClipName } from './motion';

// 3D TEST (spike) page: http://localhost:5173/3d.html
// Not part of the app yet. It shows the placeholder characters in 3D, the
// child's face on a shared 3D body, and a drawing inflated into 3D.

const host = document.getElementById('spike')!;
const ui = document.getElementById('panel')!;
const status = (key: string, value: string | number) =>
  host.setAttribute(`data-${key}`, String(value));

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.domElement.dataset.testid = 'spike-canvas';
host.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
camera.position.set(0, 1.7, 7.2);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.9, 0);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 2.5;
controls.maxDistance = 14;
controls.update();

// Light and world.
const sky = new THREE.HemisphereLight('#ffffff', '#5b7a3a', 1.4);
scene.add(sky);
const sun = new THREE.DirectionalLight('#fff4dd', 2.2);
sun.position.set(4, 8, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -6;
sun.shadow.camera.right = 6;
sun.shadow.camera.top = 6;
sun.shadow.camera.bottom = -6;
scene.add(sun);

const ground = new THREE.Mesh(new THREE.CircleGeometry(16, 64), toon('#8cc152'));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
const path = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.9, 64), toon('#d8c48f'));
path.rotation.x = -Math.PI / 2;
path.position.y = 0.005;
path.receiveShadow = true;
scene.add(path);

const random = new Random('spike3d-world');
for (let i = 0; i < 14; i++) {
  const angle = (i / 14) * Math.PI * 2 + random.next() * 0.3;
  const distance = 5.5 + random.next() * 5;
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.2, 10), toon('#8b5a2b'));
  trunk.position.y = 0.6;
  trunk.castShadow = true;
  tree.add(trunk);
  for (let k = 0; k < 3; k++) {
    const leaves = new THREE.Mesh(
      new THREE.SphereGeometry(0.75 - k * 0.15, 16, 12),
      toon(k % 2 ? '#3f8f3f' : '#4fa34a'),
    );
    leaves.position.set((random.next() - 0.5) * 0.4, 1.4 + k * 0.45, (random.next() - 0.5) * 0.4);
    leaves.castShadow = true;
    tree.add(leaves);
  }
  tree.position.set(Math.cos(angle) * distance, 0, Math.sin(angle) * distance);
  tree.scale.setScalar(0.8 + random.next() * 0.6);
  scene.add(tree);
}
const starPositions: number[] = [];
for (let i = 0; i < 300; i++) {
  const a = random.next() * Math.PI * 2;
  const up = 0.15 + random.next() * 0.8;
  starPositions.push(
    Math.cos(a) * 40 * Math.cos(up),
    40 * Math.sin(up),
    Math.sin(a) * 40 * Math.cos(up),
  );
}
const starGeometry = new THREE.BufferGeometry();
starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
const stars = new THREE.Points(
  starGeometry,
  new THREE.PointsMaterial({ color: '#ffffff', size: 0.25 }),
);
scene.add(stars);
const moon = new THREE.Mesh(
  new THREE.SphereGeometry(1.5, 24, 16),
  new THREE.MeshBasicMaterial({ color: '#f6f1d0' }),
);
moon.position.set(-14, 16, -24);
scene.add(moon);

function setNight(night: boolean) {
  scene.background = new THREE.Color(night ? '#1b2456' : '#a9dcf5');
  sky.intensity = night ? 0.5 : 1.4;
  sky.color.set(night ? '#8fa2ff' : '#ffffff');
  sun.color.set(night ? '#b8c6ff' : '#fff4dd');
  sun.intensity = night ? 0.8 : 2.2;
  stars.visible = night;
  moon.visible = night;
  status('night', String(night));
}
setNight(false);

// Pictures.
function loadPicture(url: string): Promise<Picture> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const width = image.naturalWidth || 512;
      const height = image.naturalHeight || 512;
      resolve({ image, width, height });
    };
    image.onerror = () => reject(new Error(`Could not open the picture ${url}`));
    image.src = url;
  });
}

function pixelsOf(
  picture: Picture,
  longest: number,
): { data: Uint8ClampedArray; width: number; height: number; canvas: HTMLCanvasElement } {
  const scale = Math.min(1, longest / Math.max(picture.width, picture.height));
  const width = Math.max(8, Math.round(picture.width * scale));
  const height = Math.max(8, Math.round(picture.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(picture.image, 0, 0, width, height);
  return { data: context.getImageData(0, 0, width, height).data, width, height, canvas };
}

// Characters.
const SPOTS = [-2.4, -0.8, 0.8, 2.4];
const characters: Character3D[] = [];
const elephant = buildElephant();
const cat = buildCat();
characters.push(elephant, cat);

const faceTexture = new THREE.CanvasTexture(document.createElement('canvas'));
faceTexture.colorSpace = THREE.SRGBColorSpace;
let kid: Character3D | null = null;
let drawing: Character3D | null = null;

function placeAll() {
  const order = [elephant, cat, kid, drawing].filter((c): c is Character3D => c !== null);
  characters.length = 0;
  characters.push(...order);
  for (const character of characters) {
    if (!character.root.parent) scene.add(character.root);
    character.root.traverse((o) => {
      if (o instanceof THREE.Mesh && o.name !== 'outline') o.castShadow = true;
    });
  }
}

// The face.
let facePicture: Picture | null = null;
let alignment: Alignment = { x: 0.5, y: 0.5, width: 1, rotation: 0 };
let faceMode: 'photo' | 'cartoon' = 'photo';
let look: KidLook = { skin: '#f1c291', hair: '#2d201c', shirt: '#4f7cff' };
const guideCanvas = document.getElementById('guide') as HTMLCanvasElement;
const guideContext = guideCanvas.getContext('2d')!;

function rebuildKid() {
  if (kid) {
    scene.remove(kid.root);
  }
  kid = buildKid(faceTexture, look);
  placeAll();
}

let faceDirty = true;
function refreshFace() {
  if (!faceDirty) return;
  faceDirty = false;
  drawGuideView(guideContext, facePicture, alignment, guideCanvas.width);
  let skin: Colour = [241, 194, 145];
  let hair: Colour = [45, 32, 28];
  if (facePicture) ({ skin, hair } = sampleColours(facePicture, alignment));
  const image =
    faceMode === 'photo' && facePicture
      ? photoFace(facePicture, alignment, skin)
      : cartoonFace(skin, hair);
  faceTexture.image = image;
  faceTexture.needsUpdate = true;
  if (look.skin !== hex(skin) || look.hair !== hex(hair) || !kid) {
    look = { ...look, skin: hex(skin), hair: hex(hair) };
    rebuildKid();
  }
  status('face-mode', faceMode);
  status('skin', look.skin);
  status('hair', look.hair);
}

async function useFacePicture(url: string, source: string) {
  facePicture = await loadPicture(url);
  alignment = defaultAlignment(facePicture.width, facePicture.height);
  syncSliders();
  faceDirty = true;
  status('face-source', source);
}

// Moving and zooming the picture under the guide.
const zoom = document.getElementById('zoom') as HTMLInputElement;
const spin = document.getElementById('spin') as HTMLInputElement;
let baseWidth = 1;
function syncSliders() {
  baseWidth = alignment.width;
  zoom.value = '100';
  spin.value = '0';
}
zoom.addEventListener('input', () => {
  alignment = { ...alignment, width: (baseWidth * Number(zoom.value)) / 100 };
  faceDirty = true;
});
spin.addEventListener('input', () => {
  alignment = { ...alignment, rotation: (Number(spin.value) * Math.PI) / 180 };
  faceDirty = true;
});
let dragFrom: { x: number; y: number } | null = null;
guideCanvas.addEventListener('pointerdown', (event) => {
  dragFrom = { x: event.offsetX, y: event.offsetY };
  guideCanvas.setPointerCapture(event.pointerId);
});
guideCanvas.addEventListener('pointermove', (event) => {
  if (!dragFrom) return;
  const size = guideCanvas.clientWidth;
  alignment = {
    ...alignment,
    x: alignment.x + (event.offsetX - dragFrom.x) / size,
    y: alignment.y + (event.offsetY - dragFrom.y) / size,
  };
  dragFrom = { x: event.offsetX, y: event.offsetY };
  faceDirty = true;
});
guideCanvas.addEventListener('pointerup', () => (dragFrom = null));

// The drawing.
async function useDrawing(url: string, source: string) {
  const picture = await loadPicture(url);
  const pixels = pixelsOf(picture, 360);
  const mask = maskFromDrawing(pixels.data, pixels.width, pixels.height);
  const shape = inflate(mask);
  const texture = new THREE.CanvasTexture(pixels.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (drawing) scene.remove(drawing.root);
  drawing = buildDrawing(shape, texture);
  placeAll();
  status('drawing-source', source);
  status('drawing-triangles', shape.indices.length / 3);
  status('drawing-closed', String(isClosedShape(shape.indices)));
}

// Controls.
let clip: ClipName = 'idle';
let circle = false;
for (const name of CLIPS) {
  const button = document.querySelector<HTMLButtonElement>(`[data-clip="${name}"]`)!;
  button.addEventListener('click', () => {
    clip = name;
    status('clip', clip);
    document.querySelectorAll('[data-clip]').forEach((b) => b.classList.toggle('on', b === button));
  });
}
status('clip', clip);
document.getElementById('circle')!.addEventListener('click', (event) => {
  circle = !circle;
  (event.currentTarget as HTMLElement).classList.toggle('on', circle);
  if (circle) {
    clip = 'walk';
    status('clip', clip);
  }
  status('circle', String(circle));
});
let night = false;
document.getElementById('night')!.addEventListener('click', (event) => {
  night = !night;
  (event.currentTarget as HTMLElement).classList.toggle('on', night);
  setNight(night);
});
document.getElementById('turn')!.addEventListener('click', () => {
  // Turns the camera a quarter of the way round the characters.
  const offset = camera.position.clone().sub(controls.target);
  offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  camera.position.copy(controls.target).add(offset);
  controls.update();
});
for (const mode of ['photo', 'cartoon'] as const) {
  document.querySelector(`[data-face="${mode}"]`)!.addEventListener('click', () => {
    faceMode = mode;
    faceDirty = true;
    document
      .querySelectorAll('[data-face]')
      .forEach((b) => b.classList.toggle('on', b.getAttribute('data-face') === mode));
  });
}
const fileUrl = (input: HTMLInputElement) => {
  const file = input.files?.[0];
  return file ? URL.createObjectURL(file) : null;
};
const faceInput = document.getElementById('face-file') as HTMLInputElement;
faceInput.addEventListener('change', () => {
  const url = fileUrl(faceInput);
  if (url) void useFacePicture(url, 'file');
});
const drawingInput = document.getElementById('drawing-file') as HTMLInputElement;
drawingInput.addEventListener('change', () => {
  const url = fileUrl(drawingInput);
  if (url)
    void useDrawing(url, 'file').catch((error: Error) => status('drawing-error', error.message));
});
document.getElementById('hide')!.addEventListener('click', () => ui.classList.toggle('closed'));

// Drawing every frame.
function resize() {
  const width = host.clientWidth;
  const height = host.clientHeight;
  renderer.setSize(width, height, false);
  renderer.domElement.style.width = `${width}px`;
  renderer.domElement.style.height = `${height}px`;
  camera.aspect = width / Math.max(1, height);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const started = performance.now();
let frames = 0;
let since = performance.now();
function frame() {
  refreshFace();
  const t = (performance.now() - started) / 1000;
  characters.forEach((character, i) => {
    applyPose(character, poseAt(character.kind, clip, t + i * 0.37));
    if (circle) {
      const a = t * 0.35 + (i * Math.PI) / 2;
      character.root.position.set(Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6);
      character.root.rotation.y = -a;
    } else {
      character.root.position.set(SPOTS[i] ?? 0, 0, 0);
      character.root.rotation.y = 0;
    }
  });
  controls.update();
  renderer.render(scene, camera);
  frames++;
  const now = performance.now();
  if (now - since > 1000) {
    const fps = Math.round((frames * 1000) / (now - since));
    document.getElementById('fps')!.textContent = `${fps} frames a second`;
    status('fps', fps);
    frames = 0;
    since = now;
  }
  requestAnimationFrame(frame);
}

async function start() {
  await Promise.all([
    useFacePicture('/spike3d/sample-face.svg', 'sample'),
    useDrawing('/spike3d/sample-drawing.svg', 'sample'),
  ]);
  refreshFace();
  placeAll();
  status('ready', 'true');
  requestAnimationFrame(frame);
}
start().catch((error: Error) => {
  status('error', error.message);
  throw error;
});
