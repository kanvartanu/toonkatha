import { z } from 'zod';
import { Gender, Id, LocalizedText, PlaceTag, SchemaVersion, reportDuplicates } from './common';

export const Place = z
  .strictObject({
    schemaVersion: SchemaVersion,
    id: Id,
    name: LocalizedText,
    hindiGender: Gender,
    backgroundId: Id,
    musicId: Id,
    tags: z.array(PlaceTag).min(1),
  })
  .superRefine((place, ctx) => reportDuplicates(ctx, place.tags, ['tags'], 'tag'));
export type Place = z.infer<typeof Place>;
