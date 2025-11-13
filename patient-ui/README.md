# Midnight Patient Records UI

A React-based Single Page Application (SPA) for connecting to and managing deployed patient record contracts on the Midnight network. This UI allows users to connect their Midnight Lace wallet, configure patient identities, and interact with privacy-preserving patient record contracts.

## Features

- 🔐 **Wallet Connection** - Connect your Midnight Lace wallet
- 👤 **Identity Management** - Configure and manage patient identities
- 📋 **Contract Management** - Deploy and join patient record contracts
- 🏥 **Medical Data Panel** - Commit encrypted medical information, manage access control, and verify stored commitments

## Prerequisites

- **Node.js** (v18 or higher recommended)
- **npm** or **yarn** package manager
- **Midnight Lace Wallet** browser extension (for wallet connection)
- **Local Proof Server** running on port 6300 (or configure to use remote server)

### Starting the Local Proof Server

The application expects a proof server to be running. You can start it using Docker:

```bash
docker run -p 6300:6300 midnightnetwork/proof-server -- 'midnight-proof-server --network testnet'
```

Alternatively, if you want to use the remote proof server, set the environment variable in your `.env` file:
```bash
VITE_PROOF_SERVER_URL=https://lace-dev.proof-pub.stg.midnight.tools
```

## Installation

1. Navigate to the patient-ui directory:
   ```bash
   cd patient-ui
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

## Environment Configuration

The application requires environment variables to be set. Create a `.env` file in the `patient-ui` directory:

```bash
VITE_NETWORK_ID=TestNet
VITE_LOGGING_LEVEL=info
VITE_PROOF_SERVER_URL=http://localhost:6300
```

For production builds, also create a `.env.testnet` file with the same content:

```bash
VITE_NETWORK_ID=TestNet
VITE_LOGGING_LEVEL=info
VITE_PROOF_SERVER_URL=http://localhost:6300
```

### Available Network IDs

- `TestNet` - Midnight Testnet (default)
- `Undeployed` - Local undeployed network
- `DevNet` - Development network

### Proof Server Configuration

By default, the application proxies proof server requests to `http://localhost:6300` (local proof server).

To use a different proof server, set the `VITE_PROOF_SERVER_URL` environment variable:

**For remote proof server:**
```bash
VITE_PROOF_SERVER_URL=https://lace-dev.proof-pub.stg.midnight.tools
```

**For production server:**
```bash
PROOF_SERVER_URL=http://localhost:6300 npm start
```

## Development Mode

Start the development server with hot module replacement:

```bash
npm run dev
```

The development server will start on `http://localhost:5173` (or another port if 5173 is in use). The URL will be displayed in the terminal.

**Benefits of development mode:**
- Hot module replacement (instant updates on file changes)
- Better error messages and debugging
- Source maps for easier debugging

## Production Build

Build the application for production:

```bash
npm run build
```

This command will:
1. Remove the existing `dist` directory
2. Run TypeScript type checking
3. Build the application with Vite in testnet mode
4. Copy contract keys and zkir files to the dist directory

The built files will be in the `dist/` directory.

## Starting the Production Server

After building, start a production server:

```bash
npm run start
```

This uses a custom Express server with proxy support to serve the built files. The server will start on `http://localhost:8082` (or a port specified by the `PORT` environment variable).

**Features of the custom server:**
- CORS proxy for the proof server (solves CORS issues when running locally)
- Client-side routing support
- Serves all static assets from the `dist/` directory

### Alternative: Simple HTTP Server

If you want to use the simple HTTP server without proxy support:

```bash
npm run start:simple
```

**Note:** Using `start:simple` may result in CORS errors when submitting transactions locally.

### Build and Start in One Command

You can build and start the server in one command:

```bash
npm run build:start
```

## Preview Production Build

Preview the production build using Vite's preview server:

```bash
npm run preview
```

## Other Available Scripts

- **Type Checking**: `npm run typecheck` - Run TypeScript type checking without emitting files
- **Linting**: `npm run lint` - Run ESLint on the source code
- **CI**: `npm run ci` - Run both type checking and linting (useful for CI/CD)

## Troubleshooting

### Blank White Page

If you see a blank white page:

1. **Check browser console** (F12 → Console tab) for JavaScript errors
2. **Verify environment variables** are set correctly in `.env` and `.env.testnet`
3. **Clear browser cache** and hard refresh (Ctrl+Shift+R or Cmd+Shift+R)
4. **Rebuild the application**:
   ```bash
   npm run build
   ```

### Build Errors

If you encounter build errors:

1. **Clear node_modules and reinstall**:
   ```bash
   rm -rf node_modules package-lock.json
   npm install
   ```

2. **Check TypeScript errors**:
   ```bash
   npm run typecheck
   ```

3. **Verify all dependencies are installed**:
   ```bash
   npm install
   ```

### Module Resolution Issues

The build includes special handling for:
- `node:crypto` imports (replaced with browser-compatible alternatives)
- React deduplication (prevents multiple React instances)
- WebSocket polyfills for browser compatibility

If you encounter module resolution errors, ensure `vite.config.ts` is properly configured.

### CORS Errors When Writing Medical Records

If you see a CORS error like:
```
Access to fetch at 'https://lace-dev.proof-pub.stg.midnight.tools/prove-tx' 
from origin 'http://127.0.0.1:8082' has been blocked by CORS policy
```

**Solution:**
1. Make sure you're using the custom server:
   ```bash
   npm run start
   ```
   (NOT `npm run start:simple`)

2. The application automatically detects when running on localhost and routes proof server requests through the proxy at `/api/proof-server`

3. If still having issues, try the development server which also has proxy support:
   ```bash
   npm run dev
   ```

## Project Structure

```
patient-ui/
├── src/
│   ├── api/              # API interfaces and types
│   ├── components/       # Reusable React components
│   ├── config/           # Configuration (theme, etc.)
│   ├── contexts/         # React contexts for state management
│   ├── features/         # Feature-specific components
│   │   ├── contracts/    # Contract management
│   │   ├── identity/     # Identity management
│   │   ├── medical/      # Medical data panel
│   │   └── wallet/       # Wallet connection
│   ├── hooks/            # Custom React hooks
│   ├── shims/            # Browser compatibility shims
│   ├── types/            # TypeScript type definitions
│   ├── utils/            # Utility functions
│   ├── App.tsx           # Main application component
│   ├── main.tsx          # Application entry point
│   └── globals.ts        # Global polyfills and setup
├── public/               # Static assets
├── dist/                 # Production build output (generated)
├── vite.config.ts        # Vite configuration
├── tsconfig.json         # TypeScript configuration
└── package.json          # Dependencies and scripts
```

## License

MIT

## Author

IOG

