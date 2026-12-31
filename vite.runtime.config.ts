import { defineConfig } from 'vite';
import path from 'node:path';

/**
 * Builds the zero-dependency browser-native AgentGate runtime
 * directly into public/runtime.js so it can be imported from any
 * Open Agentic Website or distributed as @agentgate/runtime.
 */
export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'public',
    emptyOutDir: false,
    minify: 'esbuild',
    sourcemap: false,
    lib: {
      entry: path.resolve(__dirname, 'packages/runtime/index.ts'),
      name: 'AgentGate',
      formats: ['es'],
      fileName: () => 'runtime.js',
    },
    rollupOptions: {
      // Zero external dependencies by design
      external: [],
    },
  },
});
