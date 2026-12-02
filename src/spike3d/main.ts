import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Random } from '../random';
import {
  AVATAR_OPTIONS,
  AVATAR_PARTS,
  buildAvatar,
  DEFAULT_AVATAR,
  isAvatarChoice,
  nearestColour,
  type AvatarChoice,
} from './avatar';
import {
  applyPose,
  buildCat,
  buildDrawing,
  buildElephant,
  buildKid,
  currentLook,
  setLook,
  toon,
  type Character3D,
  type KidLook,
  type Look,
} from './characters';
import { defaultAlignment, hex, type Alignment, type Colour } from './face';
import { cartoonFace, drawGuideView, photoFace, sampleColours, type Picture } from './face-canvas';
import { blinkAt } from './humanoid';
import { inflate, isClosedShape, maskFromDrawing, type InflatedMesh } from './inflate';
import { exportGlb, parseGlb, prepareModel, updateModel, type LoadedModel } from './model';
import { CLIPS, poseAt, type ClipName } from './motion';
import { makeSampleCharacter } from './sample-rig';
import { bleedColours, buildFromViews, figureMask, findFigures, makeView, type Box } from './views';

// 3D TEST (spike) page: http://localhost:5173/3d.html
// Not part of the app yet. Placeholder characters in 3D, real .glb characters
// with skeletons and face shapes, the child's face or avatar on a shared body,
// a drawing inflated into 3D, and a park or a room picture behind them.

const host = document.getElementById('spike')!;
const ui = document.getElementById('panel')!;
const status = (key: string, value: string | number) =>
  host.setAttribute(`data-${key}`, String(value));
const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
// Where the chosen avatar is remembered on this device. Defined before anything
// reads it at start-up.
const AVATAR_KEY = 'toonkatha-spike-avatar';

// Rendering: film-like colour, soft reflected light from a room-shaped light
// probe made in code (no downloads), and soft shadows.
function makeRenderer(): THREE.WebGLRenderer {
  const r = new THREE.WebGLRenderer({ antialias: true });
  r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  r.toneMapping = THREE.NeutralToneMapping;
  r.toneMappingExposure = 0.95;
  return r;
}
function softLight(r: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(r);
  const texture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  return texture;
}

const renderer = makeRenderer();
renderer.domElement.dataset.testid = 'spike-canvas';
host.prepend(renderer.domElement);
const scene = new THREE.Scene();
const environment = softLight(renderer);

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 2;
controls.maxDistance = 14;

// Lights: a soft sky, a warm main light with shadows, a fill from the other
// side and a rim light from behind that outlines the characters.
const sky = new THREE.HemisphereLight('#ffffff', '#6b8a4a', 1.1);
const sun = new THREE.DirectionalLight('#fff1dc', 2.4);
sun.position.set(4, 8, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.radius = 5;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 });
const fill = new THREE.DirectionalLight('#dfe8ff', 0.7);
fill.position.set(-6, 3, 4);
const rim = new THREE.DirectionalLight('#ffffff', 1.4);
rim.position.set(-2, 5, -7);
scene.add(sky, sun, fill, rim);

// The park.
let world = new THREE.Group();
const random = new Random('spike3d-world');
const treeSpots = Array.from({ length: 14 }, (_, i) => ({
  angle: (i / 14) * Math.PI * 2 + random.next() * 0.3,
  distance: 6 + random.next() * 5,
  size: 0.8 + random.next() * 0.6,
  wobble: [
    random.next(),
    random.next(),
    random.next(),
    random.next(),
    random.next(),
    random.next(),
  ],
}));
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
const stars = new THREE.Points(
  new THREE.BufferGeometry().setAttribute(
    'position',
    new THREE.Float32BufferAttribute(starPositions, 3),
  ),
  new THREE.PointsMaterial({ color: '#ffffff', size: 0.25 }),
);
const moon = new THREE.Mesh(
  new THREE.SphereGeometry(1.5, 24, 16),
  new THREE.MeshBasicMaterial({ color: '#f6f1d0' }),
);
moon.position.set(-14, 16, -24);
scene.add(stars, moon);

function buildWorld() {
  scene.remove(world);
  world = new THREE.Group();
  const ground = new THREE.Mesh(new THREE.CircleGeometry(18, 64), toon('#8cc152'));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  const path = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.9, 64), toon('#e2cf98'));
  path.rotation.x = -Math.PI / 2;
  path.position.y = 0.005;
  path.receiveShadow = true;
  world.add(ground, path);
  for (const spot of treeSpots) {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.2, 12), toon('#8b5a2b'));
    trunk.position.y = 0.6;
    trunk.castShadow = true;
    tree.add(trunk);
    for (let k = 0; k < 3; k++) {
      const leaves = new THREE.Mesh(
        new THREE.SphereGeometry(0.75 - k * 0.15, 24, 16),
        toon(k % 2 ? '#3f8f3f' : '#56ad4c'),
      );
      leaves.position.set(
        (spot.wobble[k]! - 0.5) * 0.4,
        1.4 + k * 0.45,
        (spot.wobble[k + 3]! - 0.5) * 0.4,
      );
      leaves.castShadow = true;
      tree.add(leaves);
    }
    tree.position.set(
      Math.cos(spot.angle) * spot.distance,
      0,
      Math.sin(spot.angle) * spot.distance,
    );
    tree.scale.setScalar(spot.size);
    world.add(tree);
  }
  world.visible = backdrop === 'park';
  scene.add(world);
}

// A room picture behind the characters, with a see-through floor that only
// shows their shadows.
let backdrop: 'park' | 'room' = 'park';
let roomTexture: THREE.Texture | null = null;
const shadowFloor = new THREE.Mesh(
  new THREE.PlaneGeometry(30, 30),
  new THREE.ShadowMaterial({ opacity: 0.32 }),
);
shadowFloor.rotation.x = -Math.PI / 2;
shadowFloor.receiveShadow = true;
scene.add(shadowFloor);

let night = false;
function applySceneMood() {
  const room = backdrop === 'room' && roomTexture !== null;
  world.visible = !room;
  shadowFloor.visible = room;
  stars.visible = night && !room;
  moon.visible = night && !room;
  if (room) {
    scene.background = roomTexture;
    fitBackground();
  } else {
    scene.background = new THREE.Color(night ? '#1b2456' : '#a9dcf5');
  }
  scene.environment = currentLook() === 'soft' ? environment : null;
  scene.environmentIntensity = night ? 0.15 : 0.35;
  sky.intensity = night ? 0.4 : 0.75;
  sky.color.set(night ? '#8fa2ff' : '#ffffff');
  sun.color.set(night ? '#b8c6ff' : '#fff1dc');
  sun.intensity = night ? 0.7 : 2.0;
  rim.intensity = night ? 1.6 : 1.1;
  status('night', String(night));
  status('backdrop', room ? 'room' : 'park');
}

function setCamera() {
  if (backdrop === 'room') {
    camera.position.set(0, 1.3, 8.2);
    controls.target.set(0, 0.75, 0);
    controls.minAzimuthAngle = -0.45;
    controls.maxAzimuthAngle = 0.45;
  } else {
    camera.position.set(0, 1.7, 7.6);
    controls.target.set(0, 0.85, 0);
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;
  }
  if (solo) {
    // Close up on the one 3D character.
    camera.position.set(0, 1.05, backdrop === 'room' ? 4.6 : 3.9);
    controls.target.set(0, 0.7, 0);
  }
  controls.update();
}

// Shows only the loaded 3D character, in the middle, close up.
let solo = false;
function setSolo(next: boolean) {
  solo = next && model !== null;
  for (const character of [elephant, cat, child, drawing]) {
    if (character) character.root.visible = !solo;
  }
  byId('solo').classList.toggle('on', solo);
  status('solo', String(solo));
  setCamera();
}

// Fills the screen with the picture without stretching it.
function fitBackground() {
  if (!roomTexture) return;
  const image = roomTexture.image as { width: number; height: number };
  const screen = camera.aspect;
  const picture = image.width / image.height;
  roomTexture.matrixAutoUpdate = true;
  if (screen > picture) {
    roomTexture.repeat.set(1, picture / screen);
    roomTexture.offset.set(0, (1 - picture / screen) / 2);
  } else {
    roomTexture.repeat.set(screen / picture, 1);
    roomTexture.offset.set((1 - screen / picture) / 2, 0);
  }
}

// Pictures.
function loadPicture(url: string): Promise<Picture> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () =>
      resolve({ image, width: image.naturalWidth || 512, height: image.naturalHeight || 512 });
    image.onerror = () => reject(new Error(`Could not open the picture ${url}`));
    image.src = url;
  });
}

function pixelsOf(picture: Picture, longest: number, blur = 0) {
  const scale = Math.min(1, longest / Math.max(picture.width, picture.height));
  const width = Math.max(8, Math.round(picture.width * scale));
  const height = Math.max(8, Math.round(picture.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  if (blur > 0) context.filter = `blur(${blur}px)`;
  context.drawImage(picture.image, 0, 0, width, height);
  return { data: context.getImageData(0, 0, width, height).data, width, height, canvas };
}

async function useRoomPicture(url: string, source: string) {
  const picture = await loadPicture(url);
  // A slight blur makes the room read as "behind", like a camera's focus.
  const pixels = pixelsOf(picture, 1600, 1.5);
  roomTexture = new THREE.CanvasTexture(pixels.canvas);
  roomTexture.colorSpace = THREE.SRGBColorSpace;
  backdrop = 'room';
  applySceneMood();
  setCamera();
  status('room-source', source);
}

// Characters.
let elephant = buildElephant();
let cat = buildCat();
let child: Character3D | null = null;
let drawing: Character3D | null = null;
let drawingSource: { shape: InflatedMesh; texture: THREE.Texture } | null = null;
let model: LoadedModel | null = null;
let childMode: 'face' | 'avatar' = 'face';
let avatar: AvatarChoice = loadSavedAvatar();

function allCharacters(): { character: Character3D | null; model: LoadedModel | null }[] {
  if (solo && model) return [{ character: null, model }];
  return [
    { character: elephant, model: null },
    { character: cat, model: null },
    { character: child, model: null },
    { character: drawing, model: null },
    { character: null, model },
  ].filter((entry) => entry.character !== null || entry.model !== null);
}

function swap(old: Character3D | null, next: Character3D): Character3D {
  if (old) scene.remove(old.root);
  next.root.traverse((o) => {
    if (o instanceof THREE.Mesh && o.name !== 'outline') {
      o.castShadow = true;
    }
  });
  scene.add(next.root);
  return next;
}

// The child: either the face picture on the shared body, or the avatar.
const faceTexture = new THREE.CanvasTexture(document.createElement('canvas'));
faceTexture.colorSpace = THREE.SRGBColorSpace;
let facePicture: Picture | null = null;
let alignment: Alignment = { x: 0.5, y: 0.5, width: 1, rotation: 0 };
let faceMode: 'photo' | 'cartoon' = 'photo';
let kidLook: KidLook = { skin: '#f1c291', hair: '#2d201c', shirt: '#4f7cff' };
let faceColours: { skin: Colour; hair: Colour } = { skin: [241, 194, 145], hair: [45, 32, 28] };
const guideCanvas = byId<HTMLCanvasElement>('guide');
const guideContext = guideCanvas.getContext('2d')!;

function rebuildChild() {
  child = swap(
    child,
    childMode === 'avatar' ? buildAvatar(avatar) : buildKid(faceTexture, kidLook),
  );
  status('child', childMode);
  status('avatar', JSON.stringify(avatar));
}

let faceDirty = true;
function refreshFace() {
  if (!faceDirty) return;
  faceDirty = false;
  drawGuideView(guideContext, facePicture, alignment, guideCanvas.width);
  if (facePicture) faceColours = sampleColours(facePicture, alignment);
  const { skin, hair } = faceColours;
  faceTexture.image =
    faceMode === 'photo' && facePicture
      ? photoFace(facePicture, alignment, skin)
      : cartoonFace(skin, hair);
  faceTexture.needsUpdate = true;
  if (kidLook.skin !== hex(skin) || kidLook.hair !== hex(hair) || !child) {
    kidLook = { ...kidLook, skin: hex(skin), hair: hex(hair) };
    if (childMode === 'face' || !child) rebuildChild();
  }
  status('face-mode', faceMode);
  status('skin', kidLook.skin);
  status('hair', kidLook.hair);
}

async function useFacePicture(url: string, source: string) {
  facePicture = await loadPicture(url);
  alignment = defaultAlignment(facePicture.width, facePicture.height);
  baseWidth = alignment.width;
  zoom.value = '100';
  spin.value = '0';
  faceDirty = true;
  status('face-source', source);
}

const zoom = byId<HTMLInputElement>('zoom');
const spin = byId<HTMLInputElement>('spin');
let baseWidth = 1;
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
function rebuildDrawing() {
  if (drawingSource)
    drawing = swap(drawing, buildDrawing(drawingSource.shape, drawingSource.texture));
}
async function useDrawing(url: string, source: string) {
  const picture = await loadPicture(url);
  const pixels = pixelsOf(picture, 360);
  const shape = inflate(maskFromDrawing(pixels.data, pixels.width, pixels.height));
  const texture = new THREE.CanvasTexture(pixels.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  drawingSource = { shape, texture };
  rebuildDrawing();
  status('drawing-source', source);
  status('drawing-triangles', shape.indices.length / 3);
  status('drawing-closed', String(isClosedShape(shape.indices)));
}

// A real 3D character from a .glb file.
async function useModel(buffer: ArrayBuffer, source: string) {
  showModel(await parseGlb(buffer), buffer.byteLength, source, null);
}

function showModel(
  file: { scene: THREE.Group; animations: THREE.AnimationClip[] },
  bytes: number,
  source: string,
  firstLine: string | null,
) {
  if (model) scene.remove(model.root);
  model = prepareModel(file, bytes);
  scene.add(model.root);
  const r = model.report;
  const lines = [
    firstLine ??
      `${(r.bytes / 1024 / 1024).toFixed(1)} MB, ${r.triangles.toLocaleString()} triangles, largest texture ${r.largestTexture || 'none'}`,
    `Skeleton: ${r.bonesFound} of 17 bones found${r.missing.length ? `. Missing: ${r.missing.join(', ')}` : ''}`,
    `Face shapes: ${r.faceShapes.length ? r.faceShapes.join(', ') : 'none'}`,
    `Moves in the file: ${r.moves.length ? r.moves.join(', ') : 'none (the app makes its own)'}`,
  ];
  byId('model-report').textContent = lines.join('\n');
  status('model-source', source);
  status('model-bones', r.bonesFound);
  status('model-missing', r.missing.join(','));
  status('model-face', r.faceShapes.join(','));
  status('model-moves', r.moves.join(','));
  status('model-triangles', r.triangles);
}

// A character built from a sheet of views: front, back and side, left to right.
async function useViewsSheet(url: string, source: string) {
  byId('model-report').textContent = 'Building the character from its views…';
  const picture = await loadPicture(url);
  const canvas = document.createElement('canvas');
  canvas.width = picture.width;
  canvas.height = picture.height;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(picture.image, 0, 0);
  const pixels = context.getImageData(0, 0, picture.width, picture.height);
  const sheet = { rgba: pixels.data, width: picture.width, height: picture.height };
  const mask = figureMask(sheet);
  const figures = findFigures(mask, sheet.width, sheet.height);
  status('views-figures', figures.length);
  if (figures.length < 3) {
    throw new Error(`Found ${figures.length} views on the sheet; front, back and side are needed`);
  }
  const [front, back, side] = figures as [Box, Box, Box];
  const views = {
    front: makeView(mask, sheet.width, sheet.height, front, 1),
    back: makeView(mask, sheet.width, sheet.height, back, -1),
    side: makeView(mask, sheet.width, sheet.height, side, -1),
  };
  pixels.data.set(bleedColours(sheet, mask));
  context.putImageData(pixels, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const started = performance.now();
  const built = buildFromViews(views, texture);
  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  showModel(
    { scene: built.scene, animations: [] },
    0,
    source,
    `Built from ${figures.length} views in ${seconds} s: ${built.triangles.toLocaleString()} triangles`,
  );
  status('views-triangles', built.triangles);
}

async function useTestModel() {
  // Made in code, saved as a .glb and read back, the same path a real file takes.
  const sample = makeSampleCharacter();
  const bytes = await exportGlb(sample.scene, sample.clips);
  await useModel(bytes, 'test');
}

// Soft or toon look.
function setLookTo(next: Look) {
  setLook(next);
  elephant = swap(elephant, buildElephant());
  cat = swap(cat, buildCat());
  rebuildChild();
  rebuildDrawing();
  buildWorld();
  applySceneMood();
  status('look', next);
  document
    .querySelectorAll('[data-look]')
    .forEach((b) => b.classList.toggle('on', b.getAttribute('data-look') === next));
}

// Make your character.
function loadSavedAvatar(): AvatarChoice {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(AVATAR_KEY) ?? 'null');
    return isAvatarChoice(saved) ? saved : { ...DEFAULT_AVATAR };
  } catch {
    return { ...DEFAULT_AVATAR };
  }
}
function saveAvatar(choice: AvatarChoice) {
  try {
    localStorage.setItem(AVATAR_KEY, JSON.stringify(choice));
  } catch {
    // Saving is a convenience here; the choice still works without it.
  }
}

const LABELS: Record<string, string> = {
  skin: 'Skin',
  hairStyle: 'Hair',
  hairColour: 'Hair colour',
  eyes: 'Eyes',
  outfit: 'Clothes',
  outfitColour: 'Clothes colour',
  extra: 'Extras',
  short: 'Short',
  curly: 'Curly',
  plaits: 'Plaits',
  bun: 'Bun',
  patka: 'Patka',
  round: 'Round',
  big: 'Big',
  happy: 'Happy',
  tshirt: 'T-shirt',
  frock: 'Frock',
  kurta: 'Kurta',
  none: 'None',
  glasses: 'Glasses',
  cap: 'Cap',
};

const maker = byId('maker');
let makerChoice: AvatarChoice = { ...avatar };
let makerView: {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  character: Character3D | null;
} | null = null;

function buildMakerOptions() {
  const rows = byId('maker-options');
  rows.textContent = '';
  for (const part of AVATAR_PARTS) {
    const row = document.createElement('div');
    row.className = 'row';
    const label = document.createElement('span');
    label.textContent = LABELS[part] ?? part;
    row.append(label);
    for (const option of AVATAR_OPTIONS[part]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.part = part;
      button.dataset.option = option;
      if (option.startsWith('#')) {
        button.className = 'swatch';
        button.style.background = option;
        button.setAttribute('aria-label', `${LABELS[part]} ${option}`);
      } else {
        button.textContent = LABELS[option] ?? option;
      }
      button.addEventListener('click', () => {
        makerChoice = { ...makerChoice, [part]: option } as AvatarChoice;
        refreshMaker();
      });
      row.append(button);
    }
    rows.append(row);
  }
}

function refreshMaker() {
  if (!makerView) return;
  document.querySelectorAll<HTMLElement>('#maker-options [data-part]').forEach((b) => {
    b.classList.toggle(
      'on',
      makerChoice[b.dataset.part as keyof AvatarChoice] === b.dataset.option,
    );
  });
  if (makerView.character) makerView.scene.remove(makerView.character.root);
  makerView.character = buildAvatar(makerChoice);
  makerView.scene.add(makerView.character.root);
  maker.dataset.choice = JSON.stringify(makerChoice);
}

function openMaker() {
  maker.hidden = false;
  makerChoice = { ...avatar };
  if (!makerView) {
    const r = makeRenderer();
    r.shadowMap.enabled = false;
    r.domElement.dataset.testid = 'maker-canvas';
    byId('maker-view').append(r.domElement);
    const s = new THREE.Scene();
    s.background = new THREE.Color('#fdf1e4');
    s.environment = softLight(r);
    s.environmentIntensity = 0.35;
    const key = new THREE.DirectionalLight('#fff1dc', 2.2);
    key.position.set(2, 3, 4);
    const back = new THREE.DirectionalLight('#ffffff', 1.2);
    back.position.set(-2, 3, -4);
    s.add(new THREE.HemisphereLight('#ffffff', '#c9a98a', 1), key, back);
    const c = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
    c.position.set(0, 0.9, 4.3);
    c.lookAt(0, 0.78, 0);
    makerView = { renderer: r, scene: s, camera: c, character: null };
    buildMakerOptions();
  }
  const box = byId('maker-view');
  makerView.renderer.setSize(box.clientWidth, box.clientHeight);
  makerView.camera.aspect = box.clientWidth / Math.max(1, box.clientHeight);
  makerView.camera.updateProjectionMatrix();
  refreshMaker();
  status('maker', 'open');
}

function closeMaker() {
  maker.hidden = true;
  status('maker', 'closed');
}

byId('make-avatar').addEventListener('click', openMaker);
byId('maker-close').addEventListener('click', closeMaker);
byId('maker-use').addEventListener('click', () => {
  avatar = { ...makerChoice };
  saveAvatar(avatar);
  childMode = 'avatar';
  rebuildChild();
  closeMaker();
});
byId('maker-photo').addEventListener('click', () => {
  // Suggests skin and hair colours from the face picture, on the device.
  makerChoice = {
    ...makerChoice,
    skin: nearestColour(faceColours.skin, AVATAR_OPTIONS.skin),
    hairColour: nearestColour(faceColours.hair, AVATAR_OPTIONS.hairColour),
  };
  refreshMaker();
});

// Controls.
let clip: ClipName = 'idle';
let circle = false;
let talking = false;
for (const name of CLIPS) {
  const button = document.querySelector<HTMLButtonElement>(`[data-clip="${name}"]`)!;
  button.addEventListener('click', () => {
    clip = name;
    status('clip', clip);
    document.querySelectorAll('[data-clip]').forEach((b) => b.classList.toggle('on', b === button));
  });
}
status('clip', clip);
byId('circle').addEventListener('click', (event) => {
  circle = !circle;
  (event.currentTarget as HTMLElement).classList.toggle('on', circle);
  if (circle) {
    clip = 'walk';
    status('clip', clip);
  }
  status('circle', String(circle));
});
byId('talk').addEventListener('click', (event) => {
  talking = !talking;
  (event.currentTarget as HTMLElement).classList.toggle('on', talking);
  status('talking', String(talking));
});
byId('night').addEventListener('click', (event) => {
  night = !night;
  (event.currentTarget as HTMLElement).classList.toggle('on', night);
  applySceneMood();
});
byId('turn').addEventListener('click', () => {
  const offset = camera.position.clone().sub(controls.target);
  offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  camera.position.copy(controls.target).add(offset);
  controls.update();
});
for (const next of ['soft', 'toon'] as const) {
  document.querySelector(`[data-look="${next}"]`)!.addEventListener('click', () => setLookTo(next));
}
byId('park').addEventListener('click', () => {
  backdrop = 'park';
  applySceneMood();
  setCamera();
});
byId('room').addEventListener('click', () => {
  if (roomTexture) {
    backdrop = 'room';
    applySceneMood();
    setCamera();
  } else {
    void useRoomPicture(`${import.meta.env.BASE_URL}spike3d/sample-room.svg`, 'sample');
  }
});
for (const mode of ['photo', 'cartoon'] as const) {
  document.querySelector(`[data-face="${mode}"]`)!.addEventListener('click', () => {
    faceMode = mode;
    childMode = 'face';
    faceDirty = true;
    rebuildChild();
    document
      .querySelectorAll('[data-face]')
      .forEach((b) => b.classList.toggle('on', b.getAttribute('data-face') === mode));
  });
}
function onFile(id: string, use: (file: File) => Promise<void>, errorKey: string) {
  const input = byId<HTMLInputElement>(id);
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (file) use(file).catch((error: Error) => status(errorKey, error.message));
  });
}
onFile('face-file', (file) => useFacePicture(URL.createObjectURL(file), 'file'), 'face-error');
onFile('drawing-file', (file) => useDrawing(URL.createObjectURL(file), 'file'), 'drawing-error');
onFile('room-file', (file) => useRoomPicture(URL.createObjectURL(file), 'file'), 'room-error');
onFile(
  'views-file',
  (file) => useViewsSheet(URL.createObjectURL(file), 'views-file'),
  'model-error',
);
onFile('model-file', async (file) => useModel(await file.arrayBuffer(), 'file'), 'model-error');
byId('model-test').addEventListener('click', () => {
  useTestModel().catch((error: Error) => status('model-error', error.message));
});
byId('solo').addEventListener('click', () => setSolo(!solo));
byId('hide').addEventListener('click', () => ui.classList.toggle('closed'));

// Drawing every frame.
function resize() {
  const width = host.clientWidth;
  const height = host.clientHeight;
  renderer.setSize(width, height, false);
  renderer.domElement.style.width = `${width}px`;
  renderer.domElement.style.height = `${height}px`;
  camera.aspect = width / Math.max(1, height);
  camera.updateProjectionMatrix();
  fitBackground();
}
window.addEventListener('resize', resize);

const started = performance.now();
let last = started;
let frames = 0;
let since = started;
function frame() {
  refreshFace();
  const now = performance.now();
  const t = (now - started) / 1000;
  const delta = Math.min(0.1, (now - last) / 1000);
  last = now;
  const entries = allCharacters();
  const gap = 1.6;
  entries.forEach((entry, i) => {
    const offset = i * 0.37;
    const root = entry.character ? entry.character.root : entry.model!.root;
    if (entry.character) {
      applyPose(
        entry.character,
        poseAt(entry.character.kind, clip, t + offset),
        blinkAt(t, offset),
      );
    } else {
      updateModel(entry.model!, clip, t, delta, talking, offset);
    }
    if (circle) {
      const a = t * 0.35 + (i * Math.PI * 2) / entries.length;
      root.position.set(Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6);
      root.rotation.y = -a;
    } else {
      root.position.set((i - (entries.length - 1) / 2) * gap, 0, 0);
      root.rotation.y = 0;
    }
    if (entry.model) root.position.y = entry.model.lift;
  });
  controls.update();
  renderer.render(scene, camera);
  if (makerView && !maker.hidden && makerView.character) {
    makerView.character.root.rotation.y = Math.sin(t * 0.6) * 0.7;
    applyPose(makerView.character, poseAt('kid', 'idle', t), blinkAt(t));
    makerView.renderer.render(makerView.scene, makerView.camera);
  }
  frames++;
  if (now - since > 1000) {
    const fps = Math.round((frames * 1000) / (now - since));
    byId('fps').textContent = `${fps} frames a second`;
    status('fps', fps);
    frames = 0;
    since = now;
  }
  requestAnimationFrame(frame);
}

async function start() {
  buildWorld();
  setCamera();
  resize();
  applySceneMood();
  status('look', currentLook());
  childMode = localStorageHasAvatar() ? 'avatar' : 'face';
  await Promise.all([
    useFacePicture(`${import.meta.env.BASE_URL}spike3d/sample-face.svg`, 'sample'),
    useDrawing(`${import.meta.env.BASE_URL}spike3d/sample-drawing.svg`, 'sample'),
  ]);
  refreshFace();
  rebuildChild();
  elephant = swap(null, elephant);
  cat = swap(null, cat);
  status('ready', 'true');
  // ?views=Bulu.jpg builds a character from a sheet in test-assets/views.
  const viewsName = new URLSearchParams(window.location.search).get('views');
  if (viewsName && /^[\w.-]+$/.test(viewsName)) {
    useViewsSheet(`/test-assets/views/${viewsName}`, 'views')
      .then(() => setSolo(true))
      .catch((error: Error) => {
        status('model-error', error.message);
        byId('model-report').textContent = error.message;
      });
  }
  requestAnimationFrame(frame);
}
function localStorageHasAvatar(): boolean {
  try {
    return localStorage.getItem(AVATAR_KEY) !== null;
  } catch {
    return false;
  }
}
start().catch((error: Error) => {
  status('error', error.message);
  throw error;
});
