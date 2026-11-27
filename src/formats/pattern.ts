import { z } from 'zod';
import {
  HindiText,
  Id,
  LocalizedText,
  PlaceTag,
  SchemaVersion,
  Text,
  Trait,
  reportDuplicates,
} from './common';

export const CHOICE_POINTS_PER_PATTERN = 3;

export const Role = z.enum(['narrator', 'hero', 'friend']);
export type Role = z.infer<typeof Role>;

const LineVersion = z.strictObject({ id: Id, en: Text, hi: HindiText });

const PatternLine = z.strictObject({
  speaker: Role,
  versions: z.array(LineVersion).min(1),
  when: z.strictObject({ flag: Id, is: z.boolean() }).optional(),
});
export type PatternLine = z.infer<typeof PatternLine>;

const PatternOption = z.strictObject({
  id: Id,
  label: LocalizedText,
  pictureId: Id,
  needsTrait: Trait.optional(),
  setFlag: Id.optional(),
  lines: z.array(PatternLine).min(1),
});

const ChoicePoint = z.strictObject({
  id: Id,
  prompt: PatternLine,
  options: z.tuple([PatternOption, PatternOption]),
  after: z.array(PatternLine),
});

export const StoryPattern = z
  .strictObject({
    schemaVersion: SchemaVersion,
    id: Id,
    approved: z.boolean(),
    title: LocalizedText,
    fits: z.strictObject({
      traits: z.array(Trait),
      placeTags: z.array(PlaceTag).min(1),
    }),
    item: z.strictObject({
      gives: z.boolean(),
      needsKind: Id.nullable(),
    }),
    beginning: z.array(PatternLine).min(1),
    problem: z.array(PatternLine).min(1),
    choicePoints: z.array(ChoicePoint).length(CHOICE_POINTS_PER_PATTERN),
    ending: z.array(PatternLine).min(1),
  })
  .superRefine((pattern, ctx) => {
    const allLines: PatternLine[] = [
      ...pattern.beginning,
      ...pattern.problem,
      ...pattern.ending,
      ...pattern.choicePoints.flatMap((point) => [
        point.prompt,
        ...point.after,
        ...point.options.flatMap((option) => option.lines),
      ]),
    ];

    reportDuplicates(
      ctx,
      allLines.flatMap((line) => line.versions.map((version) => version.id)),
      [],
      'line version',
    );
    reportDuplicates(
      ctx,
      pattern.choicePoints.map((point) => point.id),
      ['choicePoints'],
      'choice point',
    );

    const flagsSet = new Set<string>();
    pattern.choicePoints.forEach((point, index) => {
      reportDuplicates(
        ctx,
        point.options.map((option) => option.id),
        ['choicePoints', index, 'options'],
        'option',
      );
      for (const option of point.options) {
        if (option.setFlag) flagsSet.add(option.setFlag);
      }
    });

    for (const line of allLines) {
      if (line.when && !flagsSet.has(line.when.flag)) {
        ctx.addIssue({
          code: 'custom',
          path: [],
          message: `a line checks flag "${line.when.flag}", but no choice sets it`,
        });
      }
    }
  });
export type StoryPattern = z.infer<typeof StoryPattern>;
