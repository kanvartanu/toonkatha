import type { CharacterArt, CharacterPart } from '../formats/manifest';
import type { Point } from '../formats/common';

export interface PartPlacement {
  // Where the part's pivot sits inside the character.
  position: Point;
  // The pivot inside the part's own image.
  pivot: Point;
}

export function placePart(part: CharacterPart): PartPlacement {
  return {
    position: { x: part.pivot.x, y: part.pivot.y },
    pivot: { x: part.pivot.x - part.position.x, y: part.pivot.y - part.position.y },
  };
}

export function partsInDrawOrder(art: CharacterArt): CharacterPart[] {
  return art.parts
    .map((part, index) => ({ part, index }))
    .sort((a, b) => a.part.z - b.part.z || a.index - b.index)
    .map(({ part }) => part);
}

// Characters stand on their feet: the bottom middle of the character image.
export function feetOf(art: CharacterArt): Point {
  return { x: art.size.width / 2, y: art.size.height };
}
