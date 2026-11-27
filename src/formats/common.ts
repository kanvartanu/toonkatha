import { z } from 'zod';

export const SCHEMA_VERSION = 1;
export const SchemaVersion = z.literal(SCHEMA_VERSION);

export const Id = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'must be lowercase words joined by dashes, like "river-1"');

export const Text = z.string().regex(/\S/, 'must not be empty');

const DEVANAGARI = /[ऀ-ॿ]/;
export const HindiText = Text.regex(DEVANAGARI, 'Hindi text must be written in Devanagari');

export const LocalizedText = z.strictObject({ en: Text, hi: HindiText });
export type LocalizedText = z.infer<typeof LocalizedText>;

export const LocalizedClip = z.strictObject({ en: Id, hi: Id });
export type LocalizedClip = z.infer<typeof LocalizedClip>;

export const Gender = z.enum(['male', 'female']);
export type Gender = z.infer<typeof Gender>;

export const Trait = z.enum(['fly', 'swim', 'brave', 'shy', 'fast']);
export type Trait = z.infer<typeof Trait>;

export const PlaceTag = z.enum(['land', 'water', 'sky', 'space', 'night', 'festival']);
export type PlaceTag = z.infer<typeof PlaceTag>;

export const MoveName = z.enum([
  'idle',
  'walk',
  'run',
  'jump',
  'wave',
  'turn',
  'talk',
  'swim',
  'fly',
  'pick-up',
  'dance',
  'sit',
]);
export type MoveName = z.infer<typeof MoveName>;

export const Point = z.strictObject({ x: z.number(), y: z.number() });
export type Point = z.infer<typeof Point>;

export const Size = z.strictObject({
  width: z.number().positive(),
  height: z.number().positive(),
});

export function uniqueStrings(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) duplicates.add(value);
    seen.add(value);
  }
  return [...duplicates];
}

export function reportDuplicates(
  ctx: z.RefinementCtx,
  values: readonly string[],
  path: PropertyKey[],
  label: string,
): void {
  for (const duplicate of uniqueStrings(values)) {
    ctx.addIssue({
      code: 'custom',
      path,
      message: `${label} "${duplicate}" is used more than once`,
    });
  }
}

export function isInside(point: Point, size: z.infer<typeof Size>): boolean {
  return point.x >= 0 && point.y >= 0 && point.x <= size.width && point.y <= size.height;
}
