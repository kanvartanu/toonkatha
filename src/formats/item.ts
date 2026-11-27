import { z } from 'zod';
import { Gender, Id, LocalizedText, SchemaVersion, reportDuplicates } from './common';

export const Item = z
  .strictObject({
    schemaVersion: SchemaVersion,
    id: Id,
    name: LocalizedText,
    hindiGender: Gender,
    iconId: Id,
    kinds: z.array(Id).min(1),
  })
  .superRefine((item, ctx) => reportDuplicates(ctx, item.kinds, ['kinds'], 'kind'));
export type Item = z.infer<typeof Item>;
