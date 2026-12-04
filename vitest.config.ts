import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __BUILD_ID__: '"test"', __HAND_URL__: '"hand.webp"' },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
