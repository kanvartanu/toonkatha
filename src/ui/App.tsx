import { APP_NAME } from '../config';
import { isPlaceholderBackground, type PlaceholderBackground } from '../engine/backgrounds';
import { StageView, type DebugMode } from './StageView';

// The two placeholder characters, until episodes choose who is on stage.
export const DEMO_CHARACTERS = ['char-gajju', 'char-mishti'] as const;

export function backgroundFromSearch(search: string): PlaceholderBackground {
  const value = new URLSearchParams(search).get('bg');
  return value !== null && isPlaceholderBackground(value) ? value : 'forest';
}

export function debugFromSearch(search: string): DebugMode {
  return new URLSearchParams(search).get('debug') === 'mesh' ? 'mesh' : null;
}

export function App() {
  const search = window.location.search;
  return (
    <main class="app" data-testid="app-root">
      <h1 class="visually-hidden">{APP_NAME}</h1>
      <StageView
        background={backgroundFromSearch(search)}
        characters={DEMO_CHARACTERS}
        debug={debugFromSearch(search)}
      />
    </main>
  );
}
