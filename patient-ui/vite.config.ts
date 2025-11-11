import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import wasm from 'vite-plugin-wasm';
import topLevelAwait from 'vite-plugin-top-level-await';
import path from 'node:path';

export default defineConfig({
  cacheDir: './.vite',
  server: {
    proxy: {
      '/api/proof-server': {
        target: process.env.VITE_PROOF_SERVER_URL || 'http://localhost:6300',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/proof-server/, ''),
        secure: false,
      },
    },
  },
  build: {
    target: 'esnext',
    minify: false,
    rollupOptions: {
      output: {
        manualChunks: {
          wasm: ['@midnight-ntwrk/onchain-runtime'],
        },
      },
    },
    commonjsOptions: {
      transformMixedEsModules: true,
      extensions: ['.js', '.cjs'],
      ignoreDynamicRequires: true,
    },
  },
  plugins: [
    react(),
    wasm(),
    topLevelAwait({
      promiseExportName: '__tla',
      promiseImportName: (i) => `__tla_${i}`,
    }),
    {
      name: 'wasm-module-resolver',
      resolveId(source, importer) {
        if (
          source === '@midnight-ntwrk/onchain-runtime' &&
          importer &&
          importer.includes('@midnight-ntwrk/compact-runtime')
        ) {
          return {
            id: source,
            external: false,
            moduleSideEffects: true,
          };
        }
        return null;
      },
    },
    {
      name: 'commitments-resolver',
      resolveId(source, importer) {
        // Handle commitments imports from the contract package
        if ((source === './commitments' || source === './commitments.js') && 
            importer && importer.includes('contract/dist/index.js')) {
          return path.resolve(__dirname, 'src/shims/counter-commitments.ts');
        }
        // Handle direct imports to the commitments file
        if (source.endsWith('contract/dist/commitments.js') || 
            source.endsWith('contract/dist/commitments')) {
          return path.resolve(__dirname, 'src/shims/counter-commitments.ts');
        }
        return null;
      },
      load(id) {
        // Replace the commitments module content with our shim
        if (id.includes('contract/dist/commitments.js') && !id.includes('shims')) {
          const shimPath = path.resolve(__dirname, 'src/shims/counter-commitments.ts');
          return {
            code: `export { generateMedicalDataNonce, computeMedicalRecordCommitment } from '${shimPath}';`,
            map: null,
          };
        }
        return null;
      },
    },
  ],
  optimizeDeps: {
    esbuildOptions: {
      target: 'esnext',
      supported: { 'top-level-await': true },
      platform: 'browser',
      format: 'esm',
      loader: {
        '.wasm': 'binary',
      },
      define: {
        global: 'globalThis',
      },
    },
    include: ['@midnight-ntwrk/compact-runtime'],
    exclude: [
      '@midnight-ntwrk/onchain-runtime',
      '@midnight-ntwrk/onchain-runtime/midnight_onchain_runtime_wasm_bg.wasm',
      '@midnight-ntwrk/onchain-runtime/midnight_onchain_runtime_wasm.js',
    ],
  },
  resolve: {
    alias: {
      'isomorphic-ws$': path.resolve(__dirname, 'src/shims/isomorphic-ws.ts'),
      'isomorphic-ws/browser.js': path.resolve(__dirname, 'src/shims/isomorphic-ws-browser.ts'),
      '@midnight-ntwrk/counter-contract/commitments': path.resolve(
        __dirname,
        'src/shims/counter-commitments.ts',
      ),
      '@midnight-ntwrk/counter-contract/dist/commitments.js': path.resolve(
        __dirname,
        'src/shims/counter-commitments.ts',
      ),
      '@midnight-ntwrk/counter-contract/dist/commitments': path.resolve(
        __dirname,
        'src/shims/counter-commitments.ts',
      ),
      [path.resolve(__dirname, '../contract/dist/commitments.js')]: path.resolve(
        __dirname,
        'src/shims/counter-commitments.ts',
      ),
      [path.resolve(__dirname, '../contract/dist/commitments')]: path.resolve(
        __dirname,
        'src/shims/counter-commitments.ts',
      ),
    },
    extensions: ['.mjs', '.js', '.ts', '.jsx', '.tsx', '.json', '.wasm'],
    mainFields: ['browser', 'module', 'main'],
    dedupe: ['react', 'react-dom'],
  },
  define: {
    global: 'globalThis',
  },
});
