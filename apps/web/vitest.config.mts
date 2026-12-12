import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Web unit and component tests. Put tests next to the code in __tests__/ as
// *.test.ts or *.test.tsx. Run with `npm run test:web` from the repo root.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./', import.meta.url)) },
  },
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'jsdom',
    include: ['**/__tests__/**/*.test.{ts,tsx}'],
    exclude: ['node_modules/**', '.next/**'],
  },
});
