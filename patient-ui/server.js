import express from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  fetchPersistedPatientRecord,
  hasFirebasePatientStore,
  savePersistedPatientRecord,
} from './server/patient-record-service.js';
import { sanitizePersistedRecordInput } from './server/patient-record-validation.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 8082;

const PATIENT_RECORDS_PATH = '/api/patient-records';

app.use(express.json({ limit: '1mb' }));

// Proxy for proof server to avoid CORS issues
// Use local proof server at port 6300 by default, or override with PROOF_SERVER_URL env var
const proofServerTarget = process.env.PROOF_SERVER_URL || 'http://localhost:6300';
app.use('/api/proof-server', createProxyMiddleware({
  target: proofServerTarget,
  changeOrigin: true,
  pathRewrite: {
    '^/api/proof-server': '',
  },
  secure: false,
  logLevel: 'info',
  onProxyReq: (proxyReq, req, res) => {
    console.log(`[Proxy] ${req.method} ${req.url} → ${proofServerTarget}${req.url.replace('/api/proof-server', '')}`);
  },
}));

app.get(`${PATIENT_RECORDS_PATH}/:patientIdHex`, async (req, res) => {
  const patientIdHex = req.params.patientIdHex?.toLowerCase();

  if (!patientIdHex || !/^[0-9a-f]+$/.test(patientIdHex)) {
    res.status(400).json({ error: 'patientIdHex must be a lowercase hex string.' });
    return;
  }

  if (!hasFirebasePatientStore()) {
    res.status(503).json({ error: 'Firebase patient record store is not configured. Copy the @h8s-cli .env file or set FIREBASE_* variables.' });
    return;
  }

  try {
    const record = await fetchPersistedPatientRecord(patientIdHex);
    if (record === null) {
      res.status(503).json({ error: 'Firebase patient record store is not configured. Copy the @h8s-cli .env file or set FIREBASE_* variables.' });
      return;
    }
    if (record === undefined) {
      res.status(404).json({ error: 'Patient record not found.' });
      return;
    }
    res.json({ patientId: patientIdHex, ...record });
  } catch (error) {
    console.error('[patient-records] Failed to read patient record from Firestore', error);
    res.status(500).json({ error: 'Unable to fetch patient record from Firestore.' });
  }
});

app.post(PATIENT_RECORDS_PATH, async (req, res) => {
  if (!hasFirebasePatientStore()) {
    res
      .status(503)
      .json({ error: 'Firebase patient record store is not configured. Copy the @h8s-cli .env file or set FIREBASE_* variables.' });
    return;
  }

  try {
    const { patientIdHex, entry } = sanitizePersistedRecordInput(req.body);
    const persisted = await savePersistedPatientRecord(patientIdHex, entry);
    if (!persisted) {
      res
        .status(503)
        .json({ error: 'Firebase patient record store is not configured. Copy the @h8s-cli .env file or set FIREBASE_* variables.' });
      return;
    }
    res.status(201).json({ patientId: patientIdHex, ...persisted });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid payload.';
    res.status(400).json({ error: message });
  }
});

// Serve static files from dist directory
app.use(express.static(path.join(__dirname, 'dist')));

// Handle client-side routing - send all requests to index.html
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n🚀 Patient UI Server is running!`);
  console.log(`\n  ➜  Local:   http://localhost:${PORT}/`);
  console.log(`  ➜  Network: http://127.0.0.1:${PORT}/\n`);
  console.log(`📡 Proof server proxy: /api/proof-server → ${proofServerTarget}`);
  console.log(`   (Set PROOF_SERVER_URL env var to change target)\n`);
});

