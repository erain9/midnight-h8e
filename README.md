# Patient Medical Data DApp

[![Compact Compiler](https://img.shields.io/badge/Compact-0.25.0-1abc9c)](https://docs.midnight.network/develop/tutorial/compact)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue)](https://www.typescriptlang.org/)

A privacy-preserving Midnight DApp that lets patients publish commitments to their medical data, share access with an allowlist, and keep plaintext data safely off-chain (Firestore or local fallback). The repository contains both the Compact smart contract and a CLI for daily operations.

---

## 1. Goals

1. **Demonstrate public/private data separation** on Midnight. Commitments go on the ledger, plaintext records stay in Firestore.
2. **Provide an end-to-end developer loop** (Compact contract ➜ proofs ➜ CLI UX).
3. **Showcase a reusable pattern** for off-chain storage: managed Firestore for production, JSON fallback for local prototyping.

---

## 2. Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│                         Patient Medical DApp                         │
├───────────────┬───────────────────────────┬───────────────────────────┤
│ Contract      │ CLI / Wallet              │ Private Data Store        │
│ (Compact)     │ (Node.js)                 │ (Firestore or JSON)       │
├───────────────┼───────────────────────────┼───────────────────────────┤
│ • Ledger:     │ • Headless wallet +       │ • Stores plaintext record │
│   - Counter   │   proof generation        │   `{name,birthday,nonce}` │
│   - Map of    │ • Deploy/join contracts   │ • Indexed by patient ID & │
│     commitments│ • Register commitments   │   commitment hash         │
│ • Allowlists  │ • Manage delegates, reads │ • Optional JSON fallback  │
└───────────────┴───────────────────────────┴───────────────────────────┘
```

Key services:
- **Compact compiler** → generates circuits + TypeScript bindings.
- **Midnight proof server (Docker)** → zero-knowledge proofs for CLI interactions.
- **Firestore (Firebase Admin SDK)** → confidential data storage (service account required).

> The optional Next.js prototype (`patient-ui/`) is experimental. The supported workflow today is the CLI.

---

## 3. Repository layout

| Path                 | Description                                                        |
| -------------------- | ------------------------------------------------------------------ |
| `contract/`          | Compact source, managed output, Vitest simulator                   |
| `counter-cli/`       | Wallet orchestration, Firestore integration, TUI UX                |
| `contract/src/test/` | contract-level unit tests                                           |

---

## 4. Public vs. private data

| Layer / Field                        | Contents                                   | Visibility        |
| ------------------------------------ | ------------------------------------------ | ----------------- |
| `patientMedicalCommitments` (Ledger) | Map `<patientIdBytes, commitmentBytes>`    | Public            |
| `patientAllowlists` (Ledger)         | Map `<patientIdBytes, Set<delegateId>>`    | Public            |
| Firestore `patientRecords/{id}`      | `{name,birthday,nonce,commitment}`         | Private (you)     |
| JSON fallback                        | Same as Firestore; lives in repo root      | Local-only backup |

Commitments are SHA-256 hashes computed off-chain from `(plaintext, nonce)`. Circuits only read commitments and verify that callers are owners or allowlisted delegates.

---

## 5. Prerequisites

1. **Node.js ≥ 22.15**
   ```bash
   node --version
   ```
2. **Docker Desktop** (for the proof server):
   ```bash
   docker --version
   ```
3. **Compact compiler 0.25.0**
   ```bash
   curl --proto '=https' --tlsv1.2 -LsSf https://github.com/midnightntwrk/compact/releases/latest/download/compact-installer.sh | sh
   source $HOME/.local/bin/env
   compact update 0.25.0
   compact compile --version
   ```

---

## 6. Firestore credentials (recommended)

Create a Firebase service account with Firestore read/write access and export the values **before** launching the CLI:

```bash
export FIREBASE_PROJECT_ID=your-project-id
export FIREBASE_CLIENT_EMAIL=firebase-adminsdk@example.iam.gserviceaccount.com
export FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...key...\n-----END PRIVATE KEY-----\n"
```

- Keep the private key quoted and encode newlines as `\n`.
- For quick experiments you can omit these variables; the CLI falls back to `counter-cli/patient-data-store.json` and logs a warning.

---

## 7. Build & test

```bash
# from repo root
npm install

cd contract
npm run compact
npm run build && npm run test      # optional contract tests

cd ../counter-cli
npm run build
```

### Proof server

```bash
docker pull midnightnetwork/proof-server:latest
docker run -p 6300:6300 midnightnetwork/proof-server -- 'midnight-proof-server --network testnet'
```
Keep this container running for the CLI session.

---

## 8. CLI usage

```bash
cd counter-cli
npm run start-testnet-remote     # or start-testnet-local / standalone
```

### Step-by-step

1. **Wallet setup**
   - Option `1`: generate seed + wallet (standalone gives preloaded funds).
   - Option `2`: restore from seed for future sessions.
   - The CLI logs the wallet address and waits for sync.

2. **Fund the wallet**
   - Use the [Midnight faucet](https://midnight.network/test-faucet) with the logged address.
   - Wait until the CLI reports a positive balance.

3. **Contract lifecycle**
   - Deploy a new contract or join an existing address.
   - Save the contract address for reuse.

4. **Patient operations**
   - **Register/Update**: provide plaintext data. CLI computes nonce + commitment, writes to Firestore (or JSON), and submits the commitment on-chain.
   - **Allowlist**: share your patient ID (shareable `pt1-…` format) with a delegate and register them.
   - **Read**: authorized users fetch the commitment, compare it to Firestore (if they have access), and see whether it matches their copy.
   - **Display ID / Summary**: helper commands for sharing IDs and checking ledger stats.

5. **Next session**
   - Restore wallet (option `2`), join contract, continue operations. All Firestore entries remain available.

---

## 9. Design highlights

- **Compact contract**: stores only commitments + allowlists; circuits enforce caller authorization, and the `round` counter prevents linkage between writes.
- **Witness**: patient proves they own the secret key; zero-knowledge constraints ensure only valid owners/delegates can read.
- **CLI**:
  - builds wallets using `@midnight-ntwrk/wallet` APIs,
  - calls contract bindings generated by the Compact compiler,
  - manages Firestore persistence (via `firebase-admin`) with auto-fallback to JSON.
- **Firestore schema**:
  ```json
  {
    "patientIdHex": "beef...",
    "shareableId": "pt1-....",
    "commitmentHex": "abcd...",
    "nonceHex": "1234...",
    "record": {
      "name": "Alice A.",
      "birthday": { "year": "1990", "month": "05", "day": "20" }
    },
    "updatedAt": "2025-11-10T12:00:00.000Z"
  }
  ```

---

## 10. Troubleshooting

| Issue                                              | Fix                                                                                                                     |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `compact: command not found`                       | `source $HOME/.local/bin/env && compact compile --version`                                                              |
| Proof server refuses connections                   | Ensure Docker container is running (see section 7).                                                                     |
| Wallet stuck “Waiting for funds”                   | Confirm faucet tx; wait for sync logs; check network endpoints.                                                         |
| Firestore errors                                    | Verify `FIREBASE_*` env vars; ensure `FIREBASE_PRIVATE_KEY` contains literal `\n`.                                      |
| CLI storing data locally unexpectedly              | Provide the env vars; otherwise it falls back to `counter-cli/patient-data-store.json` (warning printed at startup).    |
| Tests missing modules                              | Re-run `cd contract && npm run compact && npm run build && npm run test` before building the CLI.                       |

---

## 11. Useful links

- [Midnight documentation](https://docs.midnight.network/develop/tutorial/building)
- [Compact language reference](https://docs.midnight.network/develop/reference/compact/lang-ref)
- [Proof server guide](https://docs.midnight.network/develop/tutorial/using/proof-server)
- [Midnight testnet faucet](https://midnight.network/test-faucet)
