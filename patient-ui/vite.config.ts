import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import wasm from 'vite-plugin-wasm';
import topLevelAwait from 'vite-plugin-top-level-await';
import path from 'node:path';
import {
  fetchPersistedPatientRecord,
  hasFirebasePatientStore,
  savePersistedPatientRecord,
} from './server/patient-record-service.js';
import { sanitizePersistedRecordInput } from './server/patient-record-validation.js';

const PATIENT_RECORDS_PATH = '/api/patient-records';

const sendJsonResponse = (res, statusCode, payload) => {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
};

const parseJsonBody = async (req) => {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  if (!chunks.length) {
    return {};
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return JSON.parse(raw);
};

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
          return path.resolve(__dirname, 'src/shims/h8s-commitments.ts');
        }
        // Handle direct imports to the commitments file
        if (source.endsWith('contract/dist/commitments.js') || 
            source.endsWith('contract/dist/commitments')) {
          return path.resolve(__dirname, 'src/shims/h8s-commitments.ts');
        }
        return null;
      },
      load(id) {
        // Replace the commitments module content with our shim
        if (id.includes('contract/dist/commitments.js') && !id.includes('shims')) {
          const shimPath = path.resolve(__dirname, 'src/shims/h8s-commitments.ts');
          return {
            code: `export { generateMedicalDataNonce, computeMedicalRecordCommitment } from '${shimPath}';`,
            map: null,
          };
        }
        return null;
      },
    },
    {
      name: 'patient-records-api',
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          if (!req.url?.startsWith(PATIENT_RECORDS_PATH)) {
            next();
            return;
          }

          if (!hasFirebasePatientStore()) {
            sendJsonResponse(res, 503, {
              error: 'Firebase patient record store is not configured. Copy the @h8s-cli .env file or set FIREBASE_* variables.',
            });
            return;
          }

          try {
            if (req.method === 'GET') {
              const url = new URL(req.url, 'http://localhost');
              const patientIdHex = url.pathname.replace(`${PATIENT_RECORDS_PATH}/`, '').toLowerCase();
              if (!patientIdHex || !/^[0-9a-f]+$/.test(patientIdHex)) {
                sendJsonResponse(res, 400, { error: 'patientIdHex must be a lowercase hex string.' });
                return;
              }
              const record = await fetchPersistedPatientRecord(patientIdHex);
              if (record === null) {
                sendJsonResponse(res, 503, {
                  error:
                    'Firebase patient record store is not configured. Copy the @h8s-cli .env file or set FIREBASE_* variables.',
                });
                return;
              }
              if (record === undefined) {
                sendJsonResponse(res, 404, { error: 'Patient record not found.' });
                return;
              }
              sendJsonResponse(res, 200, { patientId: patientIdHex, ...record });
              return;
            }
            if (req.method === 'POST') {
              const body = await parseJsonBody(req);
              const { patientIdHex, entry } = sanitizePersistedRecordInput(body);
              const persisted = await savePersistedPatientRecord(patientIdHex, entry);
              if (!persisted) {
                sendJsonResponse(res, 503, {
                  error:
                    'Firebase patient record store is not configured. Copy the @h8s-cli .env file or set FIREBASE_* variables.',
                });
                return;
              }
              sendJsonResponse(res, 201, { patientId: patientIdHex, ...persisted });
              return;
            }
            sendJsonResponse(res, 405, { error: 'Method not allowed' });
          } catch (error) {
            console.error('[patient-records] Failed to handle request', error);
            const status = req.method === 'GET' ? 500 : 400;
            const defaultMessage =
              req.method === 'GET' ? 'Unable to fetch patient record from Firestore.' : 'Invalid payload.';
            sendJsonResponse(res, status, { error: error instanceof Error ? error.message : defaultMessage });
          }
        });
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
      '@midnight-ntwrk/h8s-contract/commitments': path.resolve(
        __dirname,
        'src/shims/h8s-commitments.ts',
      ),
      '@midnight-ntwrk/h8s-contract/dist/commitments.js': path.resolve(
        __dirname,
        'src/shims/h8s-commitments.ts',
      ),
      '@midnight-ntwrk/h8s-contract/dist/commitments': path.resolve(
        __dirname,
        'src/shims/h8s-commitments.ts',
      ),
      [path.resolve(__dirname, '../contract/dist/commitments.js')]: path.resolve(
        __dirname,
        'src/shims/h8s-commitments.ts',
      ),
      [path.resolve(__dirname, '../contract/dist/commitments')]: path.resolve(
        __dirname,
        'src/shims/h8s-commitments.ts',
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
