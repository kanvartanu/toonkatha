import { z } from 'zod';
import { Id, SchemaVersion, reportDuplicates } from './common';

export const Bag = z
  .strictObject({
    schemaVersion: SchemaVersion,
    pairId: Id,
    items: z.array(
      z.strictObject({
        itemId: Id,
        fromEpisode: z.number().int().min(1),
      }),
    ),
  })
  .superRefine((bag, ctx) =>
    reportDuplicates(
      ctx,
      bag.items.map((entry) => entry.itemId),
      ['items'],
      'item',
    ),
  );
export type Bag = z.infer<typeof Bag>;
