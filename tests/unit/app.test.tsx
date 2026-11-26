import { describe, expect, it } from 'vitest';
import { render } from 'preact';
import { App } from '../../src/ui/App';
import { APP_NAME, LANGUAGES } from '../../src/config';

describe('App', () => {
  it('renders the app name', () => {
    const container = document.createElement('div');
    render(<App />, container);
    expect(container.querySelector('h1')?.textContent).toBe(APP_NAME);
  });
});

describe('config', () => {
  it('lists the three language modes', () => {
    expect(LANGUAGES).toEqual(['hi', 'en', 'both']);
  });
});
