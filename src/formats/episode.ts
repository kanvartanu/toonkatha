import { z } from 'zod';
import {
  Id,
  LocalizedClip,
  LocalizedText,
  MoveName,
  SchemaVersion,
  Text,
  reportDuplicates,
} from './common';

export const NARRATOR = 'narrator';
export const MAX_EPISODES_PER_PAIR = 100;

const FlagCondition = z.strictObject({ flag: Id, is: z.boolean() });

const StageMark = z.enum(['offstage-left', 'left', 'center', 'right', 'offstage-right']);

const LineStep = z.strictObject({
  type: z.literal('line'),
  speaker: Id,
  text: LocalizedText,
  audio: LocalizedClip,
  when: FlagCondition.optional(),
});

export const Step = z.discriminatedUnion('type', [
  LineStep,
  z.strictObject({
    type: z.literal('move'),
    actor: Id,
    move: MoveName,
    to: StageMark.optional(),
    when: FlagCondition.optional(),
  }),
  z.strictObject({ type: z.literal('sound'), clipId: Id }),
  z.strictObject({ type: z.literal('wait'), ms: z.number().int().positive() }),
  z.strictObject({ type: z.literal('giveItem'), itemId: Id }),
  z.strictObject({ type: z.literal('useItem'), itemId: Id }),
]);
export type Step = z.infer<typeof Step>;

const ChoiceOption = z.strictObject({
  id: Id,
  label: LocalizedText,
  pictureId: Id,
  goTo: Id,
  setFlag: Id.optional(),
});

const Choice = z.strictObject({
  id: Id,
  prompt: LineStep.omit({ type: true, when: true }),
  options: z.tuple([ChoiceOption, ChoiceOption]),
});

const Next = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('scene'), sceneId: Id }),
  z.strictObject({ type: z.literal('choice'), choice: Choice }),
  z.strictObject({ type: z.literal('end') }),
]);

const Scene = z.strictObject({
  id: Id,
  placeId: Id.optional(),
  steps: z.array(Step).min(1),
  next: Next,
});
export type Scene = z.infer<typeof Scene>;

export const Episode = z
  .strictObject({
    schemaVersion: SchemaVersion,
    id: Id,
    pairId: Id,
    number: z.number().int().min(1).max(MAX_EPISODES_PER_PAIR),
    seed: Text,
    patternId: Id,
    title: LocalizedText,
    characters: z.tuple([Id, Id]),
    placeId: Id,
    givesItemId: Id.nullable(),
    usesItemIds: z.array(Id),
    startSceneId: Id,
    scenes: z.array(Scene).min(1),
  })
  .superRefine((episode, ctx) => {
    const [first, second] = episode.characters;
    if (first === second) {
      ctx.addIssue({
        code: 'custom',
        path: ['characters'],
        message: 'the two characters must be different',
      });
    }
    const actors = new Set<string>(episode.characters);
    const speakers = new Set<string>([...episode.characters, NARRATOR]);
    const sceneIds = new Set(episode.scenes.map((scene) => scene.id));
    const usable = new Set(episode.usesItemIds);

    reportDuplicates(
      ctx,
      episode.scenes.map((scene) => scene.id),
      ['scenes'],
      'scene',
    );
    reportDuplicates(ctx, episode.usesItemIds, ['usesItemIds'], 'item');

    if (!sceneIds.has(episode.startSceneId)) {
      ctx.addIssue({
        code: 'custom',
        path: ['startSceneId'],
        message: `start scene "${episode.startSceneId}" does not exist`,
      });
    }

    const choiceIds: string[] = [];
    episode.scenes.forEach((scene, sceneIndex) => {
      const scenePath = ['scenes', sceneIndex];
      scene.steps.forEach((step, stepIndex) => {
        const path = [...scenePath, 'steps', stepIndex];
        if (step.type === 'line' && !speakers.has(step.speaker)) {
          ctx.addIssue({ code: 'custom', path, message: `unknown speaker "${step.speaker}"` });
        }
        if (step.type === 'move' && !actors.has(step.actor)) {
          ctx.addIssue({ code: 'custom', path, message: `unknown actor "${step.actor}"` });
        }
        if (step.type === 'giveItem' && step.itemId !== episode.givesItemId) {
          ctx.addIssue({
            code: 'custom',
            path,
            message: `gives item "${step.itemId}", but the episode's item is "${episode.givesItemId}"`,
          });
        }
        if (step.type === 'useItem' && !usable.has(step.itemId)) {
          ctx.addIssue({
            code: 'custom',
            path,
            message: `uses item "${step.itemId}", which is not in usesItemIds`,
          });
        }
      });

      const next = scene.next;
      if (next.type === 'scene' && !sceneIds.has(next.sceneId)) {
        ctx.addIssue({
          code: 'custom',
          path: [...scenePath, 'next'],
          message: `goes to unknown scene "${next.sceneId}"`,
        });
      }
      if (next.type === 'choice') {
        const { choice } = next;
        choiceIds.push(choice.id);
        if (!speakers.has(choice.prompt.speaker)) {
          ctx.addIssue({
            code: 'custom',
            path: [...scenePath, 'next', 'choice', 'prompt'],
            message: `unknown speaker "${choice.prompt.speaker}"`,
          });
        }
        reportDuplicates(
          ctx,
          choice.options.map((option) => option.id),
          [...scenePath, 'next', 'choice', 'options'],
          'option',
        );
        choice.options.forEach((option, optionIndex) => {
          if (!sceneIds.has(option.goTo)) {
            ctx.addIssue({
              code: 'custom',
              path: [...scenePath, 'next', 'choice', 'options', optionIndex],
              message: `option "${option.id}" goes to unknown scene "${option.goTo}"`,
            });
          }
        });
      }
    });
    reportDuplicates(ctx, choiceIds, ['scenes'], 'choice');
  });
export type Episode = z.infer<typeof Episode>;
