import { z } from 'zod';
import { Gender, HindiText, Id, SchemaVersion, Text, Trait, reportDuplicates } from './common';

const CharacterName = z.strictObject({ en: Text, hi: HindiText.optional() });

const NameAudio = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('clip'), clipId: Id }),
  z.strictObject({ kind: z.literal('recording'), recordingId: Id }),
]);

const shared = {
  schemaVersion: SchemaVersion,
  id: Id,
  name: CharacterName,
  nameAudio: NameAudio,
  gender: Gender,
  traits: z.array(Trait),
};

export const Character = z
  .discriminatedUnion('kind', [
    z.strictObject({ ...shared, kind: z.literal('builtin'), artId: Id, rigId: Id }),
    z.strictObject({ ...shared, kind: z.literal('drawn'), drawingId: Id, rigId: Id }),
    z.strictObject({
      ...shared,
      kind: z.literal('photo'),
      faceId: Id,
      bodyId: Id,
      faceScale: z.number().positive(),
    }),
  ])
  .superRefine((character, ctx) => reportDuplicates(ctx, character.traits, ['traits'], 'trait'));
export type Character = z.infer<typeof Character>;
