import { describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { App, backgroundFromSearch } from '../../src/ui/App';
import { APP_NAME, LANGUAGES } from '../../src/config';

// jsdom has no WebGL, so the PixiJS stage is replaced here. The real stage is
// covered by the Playwright tests in tests/e2e/stage.spec.ts.
vi.mock('../../src/ui/StageView', () => ({
  StageView: ({ background, characters }: { background: string; characters: string[] }) => (
    <div data-testid="stage" data-background={background} data-characters={characters.join(',')} />
  ),
}));

describe('App', () => {
  it('renders the app name', () => {
    const container = document.createElement('div');
    render(<App />, container);
    expect(container.querySelector('h1')?.textContent).toBe(APP_NAME);
  });

  it('renders the stage with the forest by default', () => {
    const container = document.createElement('div');
    render(<App />, container);
    const stage = container.querySelector('[data-testid="stage"]');
    expect(stage?.getAttribute('data-background')).toBe('forest');
  });

  it('puts the two placeholder characters on the stage', () => {
    const container = document.createElement('div');
    render(<App />, container);
    const stage = container.querySelector('[data-testid="stage"]');
    expect(stage?.getAttribute('data-characters')).toBe('char-gajju,char-mishti');
  });
});

describe('backgroundFromSearch', () => {
  it('reads a known background from the address', () => {
    expect(backgroundFromSearch('?bg=river')).toBe('river');
    expect(backgroundFromSearch('?bg=night-sky')).toBe('night-sky');
  });

  it('falls back to the forest for missing or unknown values', () => {
    expect(backgroundFromSearch('')).toBe('forest');
    expect(backgroundFromSearch('?bg=moon')).toBe('forest');
    expect(backgroundFromSearch('?bg=')).toBe('forest');
  });
});

describe('config', () => {
  it('lists the three language modes', () => {
    expect(LANGUAGES).toEqual(['hi', 'en', 'both']);
  });
});
