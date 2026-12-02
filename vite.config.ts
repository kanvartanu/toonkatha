import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';

export default defineConfig({
  plugins: [preact()],
  // The GitHub Pages build sets BASE_PATH to /toonkatha/. Locally it stays /.
  base: process.env.BASE_PATH ?? '/',
  // Everything in assets/ is served as-is and copied into the build, so real
  // art can replace the placeholders by changing files and the manifest only.
  publicDir: 'assets',
  // 3D TEST (spike): 3d.html is a second page, separate from the app.
  build: {
    rollupOptions: {
      input: { main: 'index.html', spike3d: '3d.html' },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  test: {
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
  },
});
