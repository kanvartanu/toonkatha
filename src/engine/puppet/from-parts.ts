import type { Point } from '../../formats/common';
import type { CharacterArt, CharacterPart, PartName } from '../../formats/manifest';
import { createSkeleton, type Pin, type Skeleton } from './skeleton';

// Pins for a character made of parts, taken from each part's pivot. Each
// limb also gets an end pin on the far side of the part from its pivot
// (hand, foot, top of the head, tail tip). Day 8 replaces this with rig files.

function partEnd(part: CharacterPart): Point {
  const centerX = part.position.x + part.size.width / 2;
  const centerY = part.position.y + part.size.height / 2;
  const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
  return {
    x: clamp(2 * centerX - part.pivot.x, part.position.x, part.position.x + part.size.width),
    y: clamp(2 * centerY - part.pivot.y, part.position.y, part.position.y + part.size.height),
  };
}

const LIMBS: readonly { part: PartName; joint: string; end: string; parent: 'root' | 'chest' }[] = [
  { part: 'head', joint: 'neck', end: 'head-top', parent: 'chest' },
  { part: 'arm-left', joint: 'shoulder-left', end: 'hand-left', parent: 'chest' },
  { part: 'arm-right', joint: 'shoulder-right', end: 'hand-right', parent: 'chest' },
  { part: 'leg-left', joint: 'hip-left', end: 'foot-left', parent: 'root' },
  { part: 'leg-right', joint: 'hip-right', end: 'foot-right', parent: 'root' },
  { part: 'tail', joint: 'tail-base', end: 'tail-tip', parent: 'root' },
];

export function skeletonFromParts(art: CharacterArt): Skeleton {
  const body = art.parts.find((part) => part.name === 'body');
  if (!body) throw new Error(`Character "${art.id}" has no body part`);
  const pins: Pin[] = [
    { id: 'root', parent: null, position: { ...body.pivot } },
    {
      id: 'chest',
      parent: 'root',
      position: {
        x: body.position.x + body.size.width / 2,
        y: body.position.y + body.size.height * 0.15,
      },
    },
  ];
  for (const limb of LIMBS) {
    const part = art.parts.find((candidate) => candidate.name === limb.part);
    if (!part) continue;
    pins.push({ id: limb.joint, parent: limb.parent, position: { ...part.pivot } });
    pins.push({ id: limb.end, parent: limb.joint, position: partEnd(part) });
  }
  return createSkeleton(pins);
}
