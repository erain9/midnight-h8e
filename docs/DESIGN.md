# Midnight Patient Medical Data DApp — Design Overview

## Purpose and scope
This document summarizes the design of the Midnight Patient Medical Data DApp, covering its contract, CLI, and experimental web UI. It focuses on how public ledger commitments pair with confidential off-chain storage to keep patient data private while remaining verifiable.

## High-level architecture
The project is organized into three cooperating parts:
- **Contract (`contract/`)** – A Compact smart contract that stores a round counter, patient commitment map, and patient allowlists on the ledger. Only cryptographic commitments and allowlist metadata are public; plaintext data never touches the chain.
- **CLI (`h8s-cli/`)** – A Node.js toolchain that manages wallets, generates zero-knowledge proofs, submits transactions, and handles off-chain persistence of plaintext records.
- **Web UI (`patient-ui/`)** – An experimental React/Vite SPA that connects to the same contract and proof server flow as the CLI.

The repository root `README.md` introduces these components and their responsibilities in the public/private split. 【F:README.md†L6-L67】

## Public vs. private data boundaries
- **Ledger state (public):**
  - `round` counter prevents linkage between successive writes.
  - `patientMedicalCommitments` maps patient IDs to SHA-256 commitments of medical data.
  - `patientAllowlists` maps patient IDs to authorized delegate IDs.
- **Off-chain stores (private):**
  - Primary: Firestore collection `patientRecords/{patientId}` containing plaintext medical records plus the nonce and commitment.
  - Fallback: Local JSON file `h8s-cli/patient-data-store.json` (or `PATIENT_DATA_STORE` override) when Firestore credentials are absent.

These roles and storage locations are documented in the repository overview and enforced by the CLI persistence layer. 【F:README.md†L56-L67】【F:h8s-cli/src/patient-data-store.ts†L60-L129】

## Smart contract design
- **Commitment construction:** Commitments are computed off-chain by hashing normalized medical records with a 32-byte nonce. The contract never sees plaintext. 【F:contract/src/commitments.ts†L7-L47】
- **Patient identity:** A deterministic patient ID is derived from a 32-byte secret key and a fixed domain tag using `persistentHash`, ensuring namespace separation and shareable identifiers without exposing the secret. 【F:contract/src/patient-id.ts†L9-L27】
- **Witness handling:** The contract’s witnesses expect the patient secret key at call time. The CLI sets a provider for each transaction so zero-knowledge proofs attest to caller authorization without revealing the key. 【F:contract/src/witnesses.ts†L15-L43】

## CLI design
- **Persistence flow:** When saving or loading patient records, the CLI prefers Firestore (if `FIREBASE_*` variables are set) and otherwise writes to a local JSON store, warning the user that plaintext is stored locally. Both formats persist the record, nonce, and commitment for verification. 【F:h8s-cli/src/patient-data-store.ts†L60-L129】
- **Firestore bootstrap:** Credentials are sourced from environment variables, with newlines normalized for PEM keys; initialization is skipped when variables are missing to avoid accidental remote writes. 【F:h8s-cli/src/firestore.ts†L5-L37】
- **Contract interaction:** The CLI deploys or joins contracts, writes commitments, manages allowlists, and reads commitments via generated bindings and zero-knowledge proof providers. Wallets and network endpoints are configured per environment (local, standalone, remote testnet). 【F:h8s-cli/src/api.ts†L18-L121】【F:h8s-cli/src/config.ts†L13-L49】

## Web UI design
The `patient-ui/` package mirrors the CLI workflow with a browser-based interface, expecting a running proof server and configured network/proof URLs via environment variables. It connects to user wallets (Midnight Lace) and proxies proof server calls when run through the custom Express server. 【F:patient-ui/README.md†L1-L73】【F:patient-ui/README.md†L90-L139】

## Data privacy handling
1. **Segregation:** Only hashed commitments and allowlist metadata are written to the ledger; plaintext lives exclusively in Firestore or the local JSON store.
2. **Access control:** Authorization is enforced in zero-knowledge by supplying the patient secret key as a witness during contract calls; delegates must appear in the on-chain allowlist to read commitments.
3. **Auditable linkage:** Off-chain records store both the nonce and commitment, enabling users to recompute and verify the on-chain value without revealing data to others.
4. **Credential hygiene:** Absence of Firestore credentials causes an explicit warning and local-only storage to prevent unintended plaintext uploads. 【F:h8s-cli/src/patient-data-store.ts†L60-L129】【F:h8s-cli/src/firestore.ts†L11-L37】

## Operational flow
1. User generates or restores a wallet and derives a patient ID from their secret key.
2. For registration/update:
   - Compute commitment = SHA-256(plaintext record || nonce).
   - Save `{record, nonce, commitment}` to Firestore or JSON store.
   - Submit on-chain `write` transaction carrying only the commitment; witness proves ownership.
3. To delegate access, submit `allowlist` transaction with delegate ID.
4. To read, authorized parties fetch on-chain commitment, retrieve matching off-chain record (if permitted), and compare values.
5. Round counter increments to break linkage between sequential writes.

## Security and privacy considerations
- Keep patient secret keys out of logs; they are only injected via witness providers during transaction creation.
- Treat local JSON store as sensitive; prefer Firestore in production environments with restricted access controls.
- Ensure proof server endpoints are trusted, as proof generation involves secret material.
- When distributing patient IDs, use the shareable derived ID rather than raw secret keys.

