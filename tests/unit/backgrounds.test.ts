import { describe, expect, it } from 'vitest';
import {
  PLACEHOLDER_BACKGROUNDS,
  buildPlaceholderBackground,
  isPlaceholderBackground,
} from '../../src/engine/backgrounds';

describe('placeholder backgrounds', () => {
  it('recognises only known names', () => {
    expect(isPlaceholderBackground('river')).toBe(true);
    expect(isPlaceholderBackground('moon')).toBe(false);
  });

  it.each(PLACEHOLDER_BACKGROUNDS)('builds the %s background', (name) => {
    const background = buildPlaceholderBackground(name);
    expect(background.label).toBe(name);
    expect(background.children.length).toBeGreaterThan(0);
    background.destroy({ children: true });
  });
});
