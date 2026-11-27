// @vitest-environment node
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint();

async function ruleErrors(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? [])
    .filter((message) => message.ruleId === 'no-restricted-properties')
    .map((message) => message.message);
}

describe('randomness only through src/random.ts', () => {
  it.each([
    'export const a = Math.random();',
    'export const b = crypto.getRandomValues(new Uint8Array(4));',
    'export const c = crypto.randomUUID();',
  ])('blocks %s in app code', async (code) => {
    const errors = await ruleErrors(code, 'src/story/example.ts');
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('src/random.ts');
  });

  it('allows it inside src/random.ts', async () => {
    expect(await ruleErrors('export const a = Math.random();', 'src/random.ts')).toEqual([]);
  });
});
