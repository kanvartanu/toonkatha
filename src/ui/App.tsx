import { APP_NAME } from '../config';

export function App() {
  return (
    <main class="app" data-testid="app-root">
      <h1 class="app-title">{APP_NAME}</h1>
    </main>
  );
}
