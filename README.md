# Midnight Patient Medical Data DApp

[![Compact Compiler](https://img.shields.io/badge/Compact-0.25.0-1abc9c)](https://docs.midnight.network/develop/tutorial/compact)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue)](https://www.typescriptlang.org/)

A privacy-preserving decentralized application (DApp) that lets patients publish cryptographic commitments to their medical data on Midnight while keeping plaintext records off-chain. The project includes a Compact smart contract, a Node.js CLI, and an experimental React web UI.

## Quick start

1. **Prerequisites**
   - Node.js ≥ 22.15
   - Docker (for the proof server)
   - Compact compiler 0.25.0
2. **Install**
   ```bash
   npm install
   ```
3. **Build**
   ```bash
   cd contract && npm run compact && npm run build
   cd ../h8s-cli && npm run build
   cd ../patient-ui && npm run build   # optional
   ```
4. **Run the proof server**
   ```bash
   docker run -p 6300:6300 midnightnetwork/proof-server -- 'midnight-proof-server --network testnet'
   ```
5. **Launch the CLI**
   ```bash
   cd h8s-cli
   npm run start-testnet-remote    # or start-testnet-remote-ps / start-testnet-local / standalone
   ```

## Repository layout

| Path | Description |
| --- | --- |
| `contract/` | Compact smart contract, bindings, and tests |
| `h8s-cli/` | Node.js CLI with wallet management and persistence |
| `patient-ui/` | Experimental React/Vite web interface |
| `sample/` | Example FHIR patient data for testing |
| `docs/` | Design documentation and product requirements |

## Documentation

See [`docs/DESIGN.md`](docs/DESIGN.md) for the full architecture, data-privacy model, and operational details.

See [`docs/PRD.md`](docs/PRD.md) for the product requirements, user journeys, and success metrics tied to the Midnight network strengths.
