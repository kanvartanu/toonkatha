import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseFormat } from '../../src/formats';
import { AssetPath, PART_NAMES, manifestFiles, type Manifest } from '../../src/formats/manifest';

const ASSETS = join(__dirname, '..', '..', 'assets');
const FIXTURE = join(__dirname, '..', 'fixtures', 'formats', 'manifest.json');

type Draft = ReturnType<typeof JSON.parse>;

function readJson(path: string): Draft {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function realManifest(): Manifest {
  const result = parseFormat('manifest', readJson(join(ASSETS, 'manifest.json')));
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

function variant(change: (draft: Draft) => void): Draft {
  const draft = readJson(FIXTURE);
  change(draft);
  return draft;
}

function expectInvalid(data: unknown, message: string): void {
  const result = parseFormat('manifest', data);
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error).toContain(message);
}

describe('the real asset manifest', () => {
  it('is valid', () => {
    expect(realManifest().assets.length).toBeGreaterThan(0);
  });

  it('points only to files that exist', () => {
    const missing = manifestFiles(realManifest()).filter((path) => !existsSync(join(ASSETS, path)));
    expect(missing).toEqual([]);
  });

  it('has the two placeholder characters with all seven parts', () => {
    const manifest = realManifest();
    for (const id of ['char-gajju', 'char-mishti']) {
      const art = manifest.assets.find((asset) => asset.id === id);
      expect(art?.parts.map((part) => part.name).sort()).toEqual([...PART_NAMES].sort());
    }
  });

  describe.each(
    realManifest().assets.flatMap((asset) => asset.parts.map((part) => [part.path, part] as const)),
  )('%s', (path, part) => {
    const svg = readFileSync(join(ASSETS, path), 'utf8');
    const root = /<svg\b[^>]*>/.exec(svg)?.[0] ?? '';
    const attribute = (name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(root)?.[1];

    it('is an SVG with the size the manifest says', () => {
      expect(attribute('xmlns')).toBe('http://www.w3.org/2000/svg');
      expect(Number(attribute('width'))).toBe(part.size.width);
      expect(Number(attribute('height'))).toBe(part.size.height);
      expect(attribute('viewBox')).toBe(`0 0 ${part.size.width} ${part.size.height}`);
    });

    it('does not load anything else or run scripts', () => {
      const withoutNamespace = svg.replace('xmlns="http://www.w3.org/2000/svg"', '');
      expect(withoutNamespace).not.toMatch(
        /href|<image|<script|<foreignObject|@import|url\(|https?:/i,
      );
    });
  });
});

describe('manifest format', () => {
  it('accepts the sample', () => {
    expect(parseFormat('manifest', readJson(FIXTURE)).ok).toBe(true);
  });

  it('rejects two assets with the same id', () => {
    expectInvalid(
      variant((d) => d.assets.push(structuredClone(d.assets[0]))),
      'asset "char-blob" is used more than once',
    );
  });

  it('rejects character art without a head', () => {
    expectInvalid(
      variant((d) => d.assets[0].parts.pop()),
      'missing the "head" part',
    );
  });

  it('rejects the same part twice', () => {
    expectInvalid(
      variant((d) => (d.assets[0].parts[1].name = 'body')),
      'part "body" is used more than once',
    );
  });

  it('rejects a part that sticks out of the character', () => {
    expectInvalid(
      variant((d) => (d.assets[0].parts[0].position.x = 60)),
      'sticks out',
    );
  });

  it('rejects a pivot outside its part', () => {
    expectInvalid(
      variant((d) => (d.assets[0].parts[1].pivot = { x: 50, y: 150 })),
      'pivot of part "head" is outside',
    );
  });

  it('rejects an unknown part name', () => {
    expectInvalid(
      variant((d) => (d.assets[0].parts[1].name = 'wing')),
      'name',
    );
  });

  it('rejects an unknown asset kind', () => {
    expectInvalid(
      variant((d) => (d.assets[0].kind = 'video')),
      'kind',
    );
  });

  it.each([
    '../secret.svg',
    '/characters/a.svg',
    'Characters/a.svg',
    'characters/a b.svg',
    'characters/a.exe',
    'https://example.com/a.svg',
    'characters//a.svg',
  ])('rejects the path %s', (path) => {
    expect(AssetPath.safeParse(path).success).toBe(false);
  });

  it('accepts normal paths', () => {
    expect(AssetPath.safeParse('characters/gajju/head.svg').success).toBe(true);
    expect(AssetPath.safeParse('audio/en/line-1.mp3').success).toBe(true);
  });
});
