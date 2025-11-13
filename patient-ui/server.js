import express from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 8082;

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

