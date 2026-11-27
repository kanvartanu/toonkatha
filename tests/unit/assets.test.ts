import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AssetLibrary } from '../../src/engine/assets';

const FIXTURE = readFileSync(join(__dirname, '..', 'fixtures', 'formats', 'manifest.json'), 'utf8');

function fakeFetch(files: Record<string, string>) {
  const requested: string[] = [];
  const load = async (url: string) => {
    requested.push(url);
    const text = files[url];
    if (text === undefined) throw new Error(`Could not load ${url}: 404 Not Found`);
    return text;
  };
  return { load, requested };
}

describe('AssetLibrary', () => {
  it('loads the manifest from the base address', async () => {
    const { load, requested } = fakeFetch({ '/manifest.json': FIXTURE });
    const library = await AssetLibrary.load('/', load);
    expect(requested).toEqual(['/manifest.json']);
    expect(library.characterArt('char-blob').parts).toHaveLength(2);
  });

  it('works with a base address with or without a slash', async () => {
    const { load } = fakeFetch({ '/app/manifest.json': FIXTURE });
    const library = await AssetLibrary.load('/app', load);
    expect(library.url('characters/blob/head.svg')).toBe('/app/characters/blob/head.svg');
  });

  it('reports a missing manifest', async () => {
    const { load } = fakeFetch({});
    await expect(AssetLibrary.load('/', load)).rejects.toThrow('404');
  });

  it('reports an invalid manifest with the reason', async () => {
    const broken = JSON.parse(FIXTURE);
    broken.assets[0].parts.pop();
    const { load } = fakeFetch({ '/manifest.json': JSON.stringify(broken) });
    await expect(AssetLibrary.load('/', load)).rejects.toThrow(/not valid[\s\S]*"head"/);
  });

  it('reports an unknown asset id', async () => {
    const { load } = fakeFetch({ '/manifest.json': FIXTURE });
    const library = await AssetLibrary.load('/', load);
    expect(() => library.characterArt('char-nobody')).toThrow('No asset "char-nobody"');
  });
});
