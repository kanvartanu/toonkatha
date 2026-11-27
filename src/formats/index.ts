import { z } from 'zod';
import { Bag } from './bag';
import { Body } from './body';
import { Character } from './character';
import { Episode } from './episode';
import { Item } from './item';
import { Manifest } from './manifest';
import { StoryPattern } from './pattern';
import { Place } from './place';
import { Rig } from './rig';

export { Bag, Body, Character, Episode, Item, Manifest, Place, Rig, StoryPattern };
export * from './common';

export const formats = {
  manifest: Manifest,
  character: Character,
  rig: Rig,
  body: Body,
  place: Place,
  item: Item,
  episode: Episode,
  pattern: StoryPattern,
  bag: Bag,
} as const;

export type FormatName = keyof typeof formats;
export type FormatOf<N extends FormatName> = z.infer<(typeof formats)[N]>;

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function parseFormat<N extends FormatName>(
  name: N,
  data: unknown,
): ParseResult<FormatOf<N>> {
  const result = formats[name].safeParse(data);
  if (result.success) {
    return { ok: true, value: result.data as FormatOf<N> };
  }
  return { ok: false, error: `${name}: ${z.prettifyError(result.error)}` };
}
