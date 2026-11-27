import { describe, expect, it } from 'vitest';
import type { CharacterArt, CharacterPart } from '../../src/formats/manifest';
import { feetOf, partsInDrawOrder, placePart } from '../../src/engine/parts';
import { characterSpots } from '../../src/ui/StageView';
import { STAGE_WIDTH } from '../../src/engine/layout';

function part(name: CharacterPart['name'], z: number): CharacterPart {
  return {
    name,
    path: `characters/x/${name}.svg`,
    position: { x: 40, y: 200 },
    size: { width: 50, height: 110 },
    pivot: { x: 75, y: 215 },
    z,
  };
}

describe('placePart', () => {
  it('puts the pivot at the joint and the image around it', () => {
    expect(placePart(part('arm-left', 0))).toEqual({
      position: { x: 75, y: 215 },
      pivot: { x: 35, y: 15 },
    });
  });

  it('a part with its pivot at the top-left corner needs no offset', () => {
    const corner = { ...part('tail', 0), pivot: { x: 40, y: 200 } };
    expect(placePart(corner).pivot).toEqual({ x: 0, y: 0 });
  });
});

describe('partsInDrawOrder', () => {
  it('draws lower z first and keeps file order for equal z', () => {
    const art: CharacterArt = {
      kind: 'character-art',
      id: 'char-x',
      size: { width: 300, height: 420 },
      parts: [part('head', 4), part('leg-left', 1), part('body', 2), part('leg-right', 1)],
    };
    expect(partsInDrawOrder(art).map((p) => p.name)).toEqual([
      'leg-left',
      'leg-right',
      'body',
      'head',
    ]);
    expect(art.parts[0]?.name).toBe('head');
  });
});

describe('feetOf', () => {
  it('is the bottom middle of the character', () => {
    const art: CharacterArt = {
      kind: 'character-art',
      id: 'char-x',
      size: { width: 300, height: 420 },
      parts: [],
    };
    expect(feetOf(art)).toEqual({ x: 150, y: 420 });
  });
});

describe('characterSpots', () => {
  it('centres the characters on the stage', () => {
    const spots = characterSpots(2);
    expect(spots).toHaveLength(2);
    expect(((spots[0] ?? 0) + (spots[1] ?? 0)) / 2).toBe(STAGE_WIDTH / 2);
  });

  it('puts one character in the middle and none for an empty list', () => {
    expect(characterSpots(1)).toEqual([STAGE_WIDTH / 2]);
    expect(characterSpots(0)).toEqual([]);
  });

  it('keeps two 300-wide characters apart and inside the safe area', () => {
    const [left = 0, right = 0] = characterSpots(2);
    expect(right - left).toBeGreaterThanOrEqual(300);
    expect(left - 150).toBeGreaterThanOrEqual(0);
    expect(right + 150).toBeLessThanOrEqual(STAGE_WIDTH);
  });
});
