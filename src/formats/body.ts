import { z } from 'zod';
import {
  Id,
  LocalizedText,
  Point,
  SchemaVersion,
  Size,
  Trait,
  isInside,
  reportDuplicates,
} from './common';

export const Body = z
  .strictObject({
    schemaVersion: SchemaVersion,
    id: Id,
    name: LocalizedText,
    artId: Id,
    rigId: Id,
    size: Size,
    neck: Point,
    faceSize: z.number().positive(),
    traits: z.array(Trait),
  })
  .superRefine((body, ctx) => {
    if (!isInside(body.neck, body.size)) {
      ctx.addIssue({
        code: 'custom',
        path: ['neck'],
        message: 'the neck point is outside the image',
      });
    }
    if (body.faceSize > Math.min(body.size.width, body.size.height)) {
      ctx.addIssue({
        code: 'custom',
        path: ['faceSize'],
        message: 'the face is bigger than the body image',
      });
    }
    reportDuplicates(ctx, body.traits, ['traits'], 'trait');
  });
export type Body = z.infer<typeof Body>;
