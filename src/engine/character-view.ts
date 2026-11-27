import { Container, Sprite, type Texture } from 'pixi.js';
import type { CharacterArt, PartName } from '../formats/manifest';
import { feetOf, partsInDrawOrder, placePart } from './parts';

// The character's parts in their rest pose, in the character's own
// coordinates (top-left at 0,0).
export function buildPartsContainer(
  art: CharacterArt,
  textures: ReadonlyMap<PartName, Texture>,
): Container {
  const container = new Container({ label: `${art.id}-parts` });
  for (const part of partsInDrawOrder(art)) {
    const texture = textures.get(part.name);
    if (!texture) throw new Error(`Character "${art.id}" has no image for part "${part.name}"`);
    const placement = placePart(part);
    const sprite = new Sprite({ texture, label: part.name });
    sprite.pivot.set(placement.pivot.x, placement.pivot.y);
    sprite.position.set(placement.position.x, placement.position.y);
    container.addChild(sprite);
  }
  return container;
}

// A character drawn from its parts, positioned by its feet.
export function buildCharacterView(
  art: CharacterArt,
  textures: ReadonlyMap<PartName, Texture>,
): Container {
  const view = new Container({ label: art.id, children: [buildPartsContainer(art, textures)] });
  const feet = feetOf(art);
  view.pivot.set(feet.x, feet.y);
  return view;
}
