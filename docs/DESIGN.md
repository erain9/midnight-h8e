# Midnight Patient Medical Data DApp — Design Overview

## Purpose and scope
This document captures the technical design of the Midnight Patient Medical Data DApp, including contract logic, proof and wallet flows, persistence layers, and runtime expectations. It explains how the system keeps plaintext medical data off-chain while still allowing verifiable, authorized access through zero-knowledge proofs.

## System architecture
```
┌──────────────────────────────────────────────────────────────────────┐
│                    Midnight Patient Medical DApp                     │
├───────────────┬───────────────────────────┬───────────────────────────┤
│ Contract      │ CLI / Wallet              │ Private Data Store        │
│ (Compact)     │ (Node.js/React)           │ (Firestore or JSON)       │
├───────────────┼───────────────────────────┼───────────────────────────┤
│ • Ledger:     │ • Headless wallet +       │ • Stores plaintext records│
│   - Round     │   proof generation        │   (FHIR or simplified)    │
│     counter   │ • Deploy/join contracts   │ • Indexed by patient ID & │
│   - Patient   │ • Register commitments    │   commitment hash         │
│     commitments│ • Manage allowlists      │ • Optional JSON fallback  │
│   - Allowlists│ • Read authorized data    │                           │
└───────────────┴───────────────────────────┴───────────────────────────┘
```
- **Contract (`contract/`)** – Compact smart contract storing a round counter, patient commitments, and patient allowlists. It exposes entrypoints for writing commitments, delegating access, and reading authorized data, with witnesses enforcing caller authorization.
- **CLI (`h8s-cli/`)** – Node.js toolchain that manages wallets, configures proof providers, orchestrates contract calls, and persists plaintext medical records off-chain.
- **Web UI (`patient-ui/`)** – Experimental React/Vite SPA that mirrors the CLI workflow against the same contract and proof server endpoints.
- **Sample data (`sample/`)** – FHIR examples for local testing and demo flows.

## Repository layout
| Path | Technical contents |
| --- | --- |
| `contract/` | Compact circuits, TypeScript bindings, and Vitest tests for on-chain state and authorization logic. |
| `h8s-cli/` | CLI entrypoints, persistence layer (Firestore + JSON fallback), proof configuration, and network settings. |
| `patient-ui/` | Browser UI, Express proxy for proof calls, and Lace wallet integration. |
| `docs/` | Design and operational documentation (this file). |
| `sample/` | Example patient payloads for commitment creation and validation. |

## Public vs. private data boundaries
| Layer / field | Contents | Visibility | Notes |
| --- | --- | --- | --- |
| `round` (ledger) | Counter preventing linkage between sequential writes. | Public | Increments on every write to salt commitments. |
| `patientMedicalCommitments` (ledger) | Map `<patientIdBytes, commitmentBytes>`. | Public | Commitment = SHA-256(normalized record || nonce). |
| `patientAllowlists` (ledger) | Map `<patientIdBytes, Set<delegateId>>`. | Public | Delegates must be present to read. |
| Firestore `patientRecords/{patientId}` | `{record, nonce, commitment, metadata}`. | Private to project | Primary persistence for plaintext. |
| JSON fallback (`h8s-cli/patient-data-store.json` or `PATIENT_DATA_STORE`) | Same shape as Firestore. | Local-only | Used when Firestore credentials are absent. |

Plaintext medical data never reaches the ledger. Off-chain stores capture both the nonce and commitment so users can recompute and verify the on-chain value without disclosure.

## Identity and commitment construction
- **Patient ID derivation:** Deterministic ID derived from a 32-byte secret key and domain tag using `persistentHash`, producing a shareable identifier without revealing the key. The same derivation feeds CLI and UI flows. 【F:contract/src/patient-id.ts†L9-L27】
- **Commitment formation:** Normalized records (simplified JSON or full FHIR) are concatenated with a 32-byte nonce and hashed with SHA-256. The nonce and commitment are stored off-chain; only the commitment is written to the contract. 【F:contract/src/commitments.ts†L7-L47】
- **Witness injection:** Contract witnesses expect the patient secret key. The CLI sets a provider per transaction so zero-knowledge proofs attest to caller authorization without exposing secrets. 【F:contract/src/witnesses.ts†L15-L43】

## Application flows
1. **Register or update medical data**
   - User generates or restores a wallet; derive patient ID from the secret key.
   - Compute commitment = SHA-256(normalized record || nonce).
   - Persist `{record, nonce, commitment}` to Firestore (preferred) or JSON (fallback) via the persistence layer. 【F:h8s-cli/src/patient-data-store.ts†L60-L129】
   - Submit on-chain `write` transaction carrying only the commitment; witness proves ownership.
2. **Delegate access**
   - Add delegate ID to `patientAllowlists` through the contract entrypoint.
   - Delegates present their own witness when reading to satisfy authorization constraints.
3. **Read authorized data**
   - Authorized caller fetches the on-chain commitment and the off-chain record (if allowed) and verifies the commitment match.
   - CLI warns when running with local JSON to reinforce confidentiality expectations. 【F:h8s-cli/src/patient-data-store.ts†L93-L129】

## Persistence and configuration
- **Firestore bootstrap:** Environment variables `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` (with `\n`-escaped newlines) initialize the Firebase Admin SDK. Missing variables skip initialization to avoid unintended remote writes. 【F:h8s-cli/src/firestore.ts†L5-L37】
- **JSON fallback:** When Firestore is unavailable, the CLI writes to `patient-data-store.json` (or a custom path) and logs an explicit warning about local plaintext storage. 【F:h8s-cli/src/patient-data-store.ts†L60-L129】

## Runtime requirements
- **Node.js ≥ 22.15** – Supported by all workspaces.
- **Compact compiler 0.25.0** – Generates circuits and TypeScript bindings for contract interactions.
- **Docker** – Runs the Midnight proof server used by CLI and UI to produce zero-knowledge proofs.
- **Wallets** – CLI creates or restores wallets via `@midnight-ntwrk/wallet`; the UI connects through Lace.

## Build, test, and execution
```bash
# install workspaces
yarn install   # or npm install

# contract
cd contract
npm run compact
npm run build
npm run test    # optional

# CLI
cd ../h8s-cli
npm run build

# web UI (optional)
cd ../patient-ui
npm run build
```

### Proof server
```bash
docker run -p 6300:6300 midnightnetwork/proof-server -- 'midnight-proof-server --network testnet'
```
Keep this container running during CLI/UI sessions.

### CLI entrypoints
```bash
cd h8s-cli
npm run start-testnet-remote      # connect to Midnight testnet
npm run start-testnet-remote-ps   # testnet + proof server startup
npm run start-testnet-local       # local Midnight node
npm run standalone                # local node + proof server
```

## Web UI design
The `patient-ui` package mirrors the CLI workflow with a browser-based interface. An Express proxy forwards proof server requests, and environment variables configure network and proof endpoints. Users connect wallets through Lace; authorized reads rely on the same on-chain allowlist model. 【F:patient-ui/README.md†L1-L139】

## Security and privacy considerations
- Keep patient secret keys out of logs; they are only injected via witness providers during transaction creation.
- Prefer Firestore with restricted access controls in production; treat the JSON fallback as sensitive local data.
- Ensure proof server endpoints are trusted, since proof generation handles secret material.
- Share patient IDs using the derived, human-friendly format rather than raw secret keys.
