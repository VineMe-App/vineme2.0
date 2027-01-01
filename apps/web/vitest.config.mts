import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const webDir = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// Web unit and component tests. Put tests next to the code in __tests__/ as
// *.test.ts or *.test.tsx. Run with `npm run test:web` from the repo root.
export default defineConfig({
  resolve: {
    alias: [{ find: /^@\//, replacement: webDir('./') }],
    // Resolve react from apps/web, not from the importing package (see vitest.setup.ts).
    dedupe: ['react', 'react-dom'],
  },
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'jsdom',
    include: ['**/__tests__/**/*.test.{ts,tsx}'],
    exclude: ['node_modules/**', '.next/**'],
    setupFiles: ['./vitest.setup.ts'],
    // Bundle ESM UI libraries through Vite so their `react` imports are deduped.
    server: { deps: { inline: [/@tanstack\/react-query/, /@base-ui\//, /recharts/, /lucide-react/] } },
  },
});
