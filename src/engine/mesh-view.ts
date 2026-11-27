import { Container, Graphics, MeshSimple, Rectangle, type Renderer, type Texture } from 'pixi.js';
import type { CharacterArt, PartName } from '../formats/manifest';
import { buildPartsContainer } from './character-view';
import { buildMesh, type MeshData, type MeshOptions } from './mesh/build';
import { maskFromAlpha, type Mask } from './mesh/outline';
import { feetOf } from './parts';

// The character is drawn into one picture at this many pixels per unit, and
// the mesh is built from that picture.
export const MESH_RESOLUTION = 2;

// In picture pixels: points 14 units apart, a 2-unit margin around the
// drawing, and outlines smoothed by at most 1 unit.
export const MESH_OPTIONS: MeshOptions = { spacing: 28, margin: 4, tolerance: 2 };

export interface CharacterMesh {
  art: CharacterArt;
  texture: Texture;
  // Where the drawing is, in picture pixels.
  drawing: Mask;
  // The triangles, in picture pixels.
  mesh: MeshData;
  // Mesh points in character units, and where each sits in the picture (0 to 1).
  vertices: Float32Array;
  uvs: Float32Array;
  // The mesh on stage: positioned by its feet, drawn in character units.
  view: Container;
  meshView: MeshSimple;
}

function renderParts(
  renderer: Renderer,
  art: CharacterArt,
  textures: ReadonlyMap<PartName, Texture>,
): Texture {
  const parts = buildPartsContainer(art, textures);
  const texture = renderer.generateTexture({
    target: parts,
    frame: new Rectangle(0, 0, art.size.width, art.size.height),
    resolution: MESH_RESOLUTION,
    antialias: true,
  });
  parts.destroy({ children: true });
  return texture;
}

export function buildCharacterMesh(
  renderer: Renderer,
  art: CharacterArt,
  textures: ReadonlyMap<PartName, Texture>,
): CharacterMesh {
  const texture = renderParts(renderer, art, textures);
  const { pixels, width, height } = renderer.extract.pixels(texture);
  const drawing = maskFromAlpha(pixels, width, height);
  const mesh = buildMesh(drawing, MESH_OPTIONS);

  const vertices = new Float32Array(mesh.positions.length);
  const uvs = new Float32Array(mesh.positions.length);
  for (let i = 0; i < mesh.positions.length; i += 2) {
    const x = mesh.positions[i] as number;
    const y = mesh.positions[i + 1] as number;
    vertices[i] = x / MESH_RESOLUTION;
    vertices[i + 1] = y / MESH_RESOLUTION;
    uvs[i] = x / width;
    uvs[i + 1] = y / height;
  }
  const meshView = new MeshSimple({ texture, vertices, uvs, indices: mesh.indices, label: 'mesh' });
  const view = new Container({ label: art.id, children: [meshView] });
  const feet = feetOf(art);
  view.pivot.set(feet.x, feet.y);
  return { art, texture, drawing, mesh, vertices, uvs, view, meshView };
}

// Lines along every triangle side, in character units, for the debug view.
export function buildWireframe(character: CharacterMesh): Graphics {
  const { mesh } = character;
  const g = new Graphics({ label: 'wireframe' });
  const at = (index: number) => [
    (mesh.positions[index * 2] as number) / MESH_RESOLUTION,
    (mesh.positions[index * 2 + 1] as number) / MESH_RESOLUTION,
  ];
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const [ax = 0, ay = 0] = at(mesh.indices[t] as number);
    const [bx = 0, by = 0] = at(mesh.indices[t + 1] as number);
    const [cx = 0, cy = 0] = at(mesh.indices[t + 2] as number);
    g.moveTo(ax, ay).lineTo(bx, by).lineTo(cx, cy).closePath();
  }
  g.stroke({ width: 1, color: 0xe03131, alpha: 0.8, pixelLine: true });
  for (let i = 0; i < mesh.positions.length; i += 2) {
    g.circle(
      (mesh.positions[i] as number) / MESH_RESOLUTION,
      (mesh.positions[i + 1] as number) / MESH_RESOLUTION,
      1.5,
    );
  }
  g.fill(0x1864ab);
  return g;
}

export interface Comparison {
  // Pixels visible in either drawing.
  compared: number;
  // Share of those pixels where any colour channel differs by more than the threshold.
  difference: number;
}

// How much the mesh drawing differs from the parts drawing.
export function compareMeshToParts(
  renderer: Renderer,
  character: CharacterMesh,
  textures: ReadonlyMap<PartName, Texture>,
  threshold = 32,
): Comparison {
  const { art } = character;
  const frame = new Rectangle(0, 0, art.size.width, art.size.height);
  const partsTexture = renderParts(renderer, art, textures);
  const meshOnly = new MeshSimple({
    texture: character.texture,
    vertices: character.vertices,
    uvs: character.uvs,
    indices: character.mesh.indices,
  });
  const meshTexture = renderer.generateTexture({
    target: meshOnly,
    frame,
    resolution: MESH_RESOLUTION,
    antialias: true,
  });
  const a = renderer.extract.pixels(partsTexture).pixels;
  const b = renderer.extract.pixels(meshTexture).pixels;
  partsTexture.destroy(true);
  meshTexture.destroy(true);
  meshOnly.destroy();

  let visible = 0;
  let different = 0;
  for (let i = 0; i < a.length; i += 4) {
    if ((a[i + 3] ?? 0) === 0 && (b[i + 3] ?? 0) === 0) continue;
    visible++;
    for (let c = 0; c < 4; c++) {
      if (Math.abs((a[i + c] ?? 0) - (b[i + c] ?? 0)) > threshold) {
        different++;
        break;
      }
    }
  }
  return { compared: visible, difference: visible === 0 ? 0 : different / visible };
}
