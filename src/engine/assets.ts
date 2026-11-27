import { Assets, type Texture } from 'pixi.js';
import { parseFormat } from '../formats';
import type { CharacterArt, Manifest, PartName } from '../formats/manifest';

export const MANIFEST_FILE = 'manifest.json';

// SVG parts are turned into images at this many pixels per stage unit, so they
// stay sharp when the stage is scaled up on high-density screens.
export const SVG_RESOLUTION = 2;

export type FetchText = (url: string) => Promise<string>;

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not load ${url}: ${response.status} ${response.statusText}`);
  }
  return response.text();
}

function withSlash(baseUrl: string): string {
  return baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
}

export class AssetLibrary {
  readonly manifest: Manifest;
  readonly baseUrl: string;

  constructor(manifest: Manifest, baseUrl: string) {
    this.manifest = manifest;
    this.baseUrl = withSlash(baseUrl);
  }

  static async load(baseUrl: string, load: FetchText = fetchText): Promise<AssetLibrary> {
    const text = await load(`${withSlash(baseUrl)}${MANIFEST_FILE}`);
    const result = parseFormat('manifest', JSON.parse(text));
    if (!result.ok) throw new Error(`The asset manifest is not valid.\n${result.error}`);
    return new AssetLibrary(result.value, baseUrl);
  }

  url(path: string): string {
    return `${this.baseUrl}${path}`;
  }

  characterArt(id: string): CharacterArt {
    const asset = this.manifest.assets.find((entry) => entry.id === id);
    if (!asset) throw new Error(`No asset "${id}" in the manifest`);
    if (asset.kind !== 'character-art') throw new Error(`Asset "${id}" is not character art`);
    return asset;
  }

  async loadCharacterTextures(art: CharacterArt): Promise<Map<PartName, Texture>> {
    const entries = await Promise.all(
      art.parts.map(async (part) => {
        const texture = await Assets.load<Texture>({
          src: this.url(part.path),
          data: { resolution: SVG_RESOLUTION },
        });
        return [part.name, texture] as const;
      }),
    );
    return new Map(entries);
  }
}
