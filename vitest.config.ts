import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@agentgate/runtime': path.resolve(__dirname, 'packages/runtime/index.ts'),
    },
  },
  test: {
    environment: 'node',
    include: ['packages/runtime/__tests__/**/*.test.ts'],
  },
});
