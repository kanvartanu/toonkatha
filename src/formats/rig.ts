import { z } from 'zod';
import { Id, Point, SchemaVersion, Size, isInside, reportDuplicates } from './common';

const Joint = z.strictObject({
  id: Id,
  parent: Id.nullable(),
  position: Point,
});

export const REQUIRED_JOINTS = ['root', 'head'] as const;

export const Rig = z
  .strictObject({
    schemaVersion: SchemaVersion,
    id: Id,
    size: Size,
    joints: z.array(Joint).min(1),
    mouth: Point.optional(),
  })
  .superRefine((rig, ctx) => {
    const ids = rig.joints.map((joint) => joint.id);
    reportDuplicates(ctx, ids, ['joints'], 'joint');
    const byId = new Map(rig.joints.map((joint) => [joint.id, joint]));

    for (const required of REQUIRED_JOINTS) {
      if (!byId.has(required)) {
        ctx.addIssue({
          code: 'custom',
          path: ['joints'],
          message: `missing the "${required}" joint`,
        });
      }
    }

    rig.joints.forEach((joint, index) => {
      const path = ['joints', index];
      if (joint.id === 'root' && joint.parent !== null) {
        ctx.addIssue({ code: 'custom', path, message: 'the "root" joint must have no parent' });
      }
      if (joint.id !== 'root' && joint.parent === null) {
        ctx.addIssue({ code: 'custom', path, message: `joint "${joint.id}" needs a parent` });
      }
      if (joint.parent !== null && !byId.has(joint.parent)) {
        ctx.addIssue({
          code: 'custom',
          path,
          message: `joint "${joint.id}" has unknown parent "${joint.parent}"`,
        });
      }
      if (!isInside(joint.position, rig.size)) {
        ctx.addIssue({ code: 'custom', path, message: `joint "${joint.id}" is outside the image` });
      }
    });

    for (const joint of rig.joints) {
      const visited = new Set<string>();
      let current: string | null = joint.id;
      while (current !== null && byId.has(current)) {
        if (visited.has(current)) {
          ctx.addIssue({
            code: 'custom',
            path: ['joints'],
            message: `joint "${joint.id}" is part of a parent loop`,
          });
          break;
        }
        visited.add(current);
        current = byId.get(current)?.parent ?? null;
      }
    }

    if (rig.mouth && !isInside(rig.mouth, rig.size)) {
      ctx.addIssue({ code: 'custom', path: ['mouth'], message: 'the mouth is outside the image' });
    }
  });
export type Rig = z.infer<typeof Rig>;
