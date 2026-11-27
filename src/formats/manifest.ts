import { z } from 'zod';
import { Id, Point, SchemaVersion, Size, isInside, reportDuplicates } from './common';

// Paths are relative to the assets folder: lowercase, no "..", no leading "/".
export const AssetPath = z
  .string()
  .regex(
    /^[a-z0-9-]+(?:\/[a-z0-9-]+)*\.(?:svg|png|webp|mp3|ogg|m4a|json)$/,
    'must be a lowercase path inside the assets folder, like "characters/gajju/head.svg"',
  );

export const PART_NAMES = [
  'head',
  'body',
  'arm-left',
  'arm-right',
  'leg-left',
  'leg-right',
  'tail',
] as const;
export const PartName = z.enum(PART_NAMES);
export type PartName = z.infer<typeof PartName>;

export const REQUIRED_PARTS: readonly PartName[] = ['head', 'body'];

// A part's position is its top-left corner and its pivot is the joint it turns
// around, both in the character's own coordinates (feet at the bottom middle).
const CharacterPart = z.strictObject({
  name: PartName,
  path: AssetPath,
  position: Point,
  size: Size,
  pivot: Point,
  z: z.number().int(),
});
export type CharacterPart = z.infer<typeof CharacterPart>;

const CharacterArt = z
  .strictObject({
    kind: z.literal('character-art'),
    id: Id,
    size: Size,
    parts: z.array(CharacterPart).min(1),
  })
  .superRefine((art, ctx) => {
    reportDuplicates(
      ctx,
      art.parts.map((part) => part.name),
      ['parts'],
      'part',
    );
    for (const required of REQUIRED_PARTS) {
      if (!art.parts.some((part) => part.name === required)) {
        ctx.addIssue({
          code: 'custom',
          path: ['parts'],
          message: `missing the "${required}" part`,
        });
      }
    }
    art.parts.forEach((part, index) => {
      const { x, y } = part.position;
      const corner = { x: x + part.size.width, y: y + part.size.height };
      if (!isInside(part.position, art.size) || !isInside(corner, art.size)) {
        ctx.addIssue({
          code: 'custom',
          path: ['parts', index],
          message: `part "${part.name}" sticks out of the character`,
        });
      }
      const local = { x: part.pivot.x - x, y: part.pivot.y - y };
      if (!isInside(local, part.size)) {
        ctx.addIssue({
          code: 'custom',
          path: ['parts', index, 'pivot'],
          message: `the pivot of part "${part.name}" is outside the part`,
        });
      }
    });
  });
export type CharacterArt = z.infer<typeof CharacterArt>;

export const AssetEntry = z.discriminatedUnion('kind', [CharacterArt]);
export type AssetEntry = z.infer<typeof AssetEntry>;

export const Manifest = z
  .strictObject({
    schemaVersion: SchemaVersion,
    assets: z.array(AssetEntry),
  })
  .superRefine((manifest, ctx) =>
    reportDuplicates(
      ctx,
      manifest.assets.map((asset) => asset.id),
      ['assets'],
      'asset',
    ),
  );
export type Manifest = z.infer<typeof Manifest>;

export function manifestFiles(manifest: Manifest): string[] {
  return manifest.assets.flatMap((asset) => asset.parts.map((part) => part.path));
}
