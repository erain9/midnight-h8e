# Product Requirements Document — Midnight Patient Medical Data DApp

## 1. Summary
A privacy-preserving healthcare data DApp that lets patients anchor cryptographic commitments to their medical records on the Midnight blockchain while keeping plaintext data off-chain. The product leverages Midnight's zero-knowledge proof tooling and private smart contracts to enable selective sharing: patients control access to their records via allowlists while providers and auditors can verify integrity without learning sensitive details.

## 2. Goals and non-goals
### Goals
- Deliver an end-to-end experience for patients to register, update, and selectively share medical record commitments on Midnight.
- Provide verifiable integrity of off-chain records through commitment matching and zero-knowledge proofs.
- Support clinical and research workflows via explicit delegation (allowlists) without revealing plaintext to the chain.
- Offer both CLI and web UI entrypoints so the system is usable by developers, clinical administrators, and auditors.
- Demonstrate Midnight as a reference use case for privacy-first healthcare data exchange.

### Non-goals
- Acting as a complete electronic health record (EHR) system or long-term medical archive.
- Implementing cross-chain interoperability beyond Midnight testnet/mainnet.
- Providing generalized analytics on plaintext medical data.

## 3. Personas and use cases
- **Patient (owner):** anchors their record commitment, updates records over time, and delegates viewing rights to specific providers or researchers.
- **Clinician / Provider:** requests delegated access to validate a patient's record integrity and retrieve off-chain plaintext through approved channels.
- **Researcher / Auditor:** verifies that a dataset matches on-chain commitments without accessing patient-identifying plaintext.
- **Developer / Integrator:** extends the CLI/UI, integrates institutional identity providers, or builds downstream applications on the commitment model.

Example use cases
- Patient publishes a new lab report while preserving privacy; clinician verifies commitment integrity before importing to an internal system.
- Researcher receives a dataset plus nonces and commitments and can prove authenticity against the chain without seeing other patient data.
- Healthcare network integrates Midnight proof server and Compact contract to pilot privacy-preserving data exchange between clinics.

## 4. Scope and deliverables
- **On-chain contract (Compact)** that stores a round counter, patient commitments, and patient allowlists with witness-enforced authorization.
- **Off-chain persistence** in Firestore with a JSON fallback to store plaintext `{record, nonce, commitment, metadata}` tuples.
- **Proof infrastructure** using the Midnight proof server for zero-knowledge witness generation.
- **CLI experience** for wallet management, publishing commitments, delegating access, and retrieving authorized records.
- **Web UI** mirroring the CLI flows with Lace wallet integration and an Express proxy for proof calls.
- **Sample data and documentation** including FHIR examples, architecture overview, and this PRD.

Out of scope
- Production-grade operational playbooks (SRE runbooks, HIPAA attestations) beyond basic runtime expectations.

## 5. Success metrics
- Patients can publish and verify commitments end-to-end within a defined latency (e.g., <30s including proof generation on testnet).
- Delegation flows succeed with zero-knowledge witness validation and enforce allowlists correctly.
- CLI and UI builds pass in CI; proof server connectivity validated in sample scenarios.
- External adopters can follow documentation to deploy on Midnight testnet without code changes.

## 6. Functional requirements
1. Patients can derive stable IDs from secret keys and use them across CLI and UI.
2. Commitments must be computed as SHA-256(normalized record || nonce) and written on-chain without exposing plaintext.
3. Off-chain stores must keep `{record, nonce, commitment}` and allow recomputation for verification.
4. Delegated users must appear in the patient allowlist to read records; unauthorized reads fail at witness verification.
5. Users can rotate or update records by incrementing the round counter to avoid linkage between updates.
6. Proof server endpoints must be configurable to support local, testnet, or remote deployments.
7. CLI commands cover: wallet bootstrap/restore, commitment write, delegation, and authorized read with verification.
8. Web UI must provide equivalent flows with Lace wallet connectivity and explicit proof server configuration.
9. Sample data and warnings must accompany the JSON fallback to discourage unintended plaintext leakage.

## 7. Non-functional requirements
- **Privacy:** Plaintext medical data never hits the ledger; witnesses avoid exposing patient secret keys.
- **Security:** Proof server endpoints and Firestore credentials are treated as secrets; local JSON storage is clearly labeled sensitive.
- **Availability:** Core flows should operate with local proof server and JSON fallback for offline demos; Firestore path supports multi-user.
- **Performance:** Commitment verification and proof generation should complete fast enough for interactive use (<30s target on testnet).
- **Usability:** Clear CLI messaging and UI affordances for delegation status, proof server health, and storage mode.
- **Compliance readiness:** Architecture facilitates HIPAA-aligned deployments by keeping PHI off-chain and scoped to controlled stores.

## 8. User flows
### Publish record commitment (patient)
1. Bootstrap wallet (create/restore) and derive patient ID.
2. Normalize medical record (FHIR or simplified JSON) and generate random nonce.
3. Compute commitment = SHA-256(record || nonce).
4. Persist `{record, nonce, commitment}` to Firestore or JSON fallback with metadata.
5. Submit `write` transaction with commitment and witness proving ownership; contract increments round.
6. Receive confirmation and optional verification link for auditors.

### Delegate access (patient → clinician/researcher)
1. Collect delegate ID from the requester.
2. Submit allowlist update with witness authorization.
3. Confirm delegate appears in on-chain allowlist; notify delegate of access.

### Read authorized record (delegate)
1. Connect wallet and set witness provider.
2. Fetch on-chain commitment and off-chain record (if permitted).
3. Recompute commitment with stored nonce and verify match.
4. Surface success/failure to user; reject if allowlist authorization or verification fails.

## 9. Dependencies and integrations
- Midnight blockchain (testnet/mainnet) and Compact compiler for smart contract circuits and bindings.
- Midnight proof server for zero-knowledge proof generation; Docker for local runs.
- Firestore for managed persistence with secure credentials; JSON fallback for local development.
- Lace wallet integration for the web UI; `@midnight-ntwrk/wallet` for the CLI.
- Node.js 22.15+ across workspaces; Yarn/NPM for builds.

## 10. Risks and mitigations
- **Proof server unavailability** → Provide local Docker runnable image and health checks; fallback messaging in CLI/UI.
- **Misconfigured storage leading to PHI leakage** → Prominent warnings for JSON fallback; documentation for Firestore security rules.
- **Key loss by patients** → Encourage secure backup during wallet bootstrap; restoration workflow documented.
- **Performance variability on testnet** → Cache proof parameters where possible; document expected latency windows.
- **Regulatory uncertainty** → Keep design modular so operators can replace persistence or identity layers to meet local compliance.

## 11. Milestones
- **M1: Prototype** — Contract deployed to testnet; CLI flow publishes and reads commitments using JSON fallback.
- **M2: Proof integration** — Proof server wired into CLI and UI; delegated read succeeds with witnesses.
- **M3: Managed storage** — Firestore persistence enabled with access controls; documentation updated.
- **M4: UX polish** — UI parity with CLI, Lace wallet tested; clear statuses for delegation and proof health.
- **M5: Adoption readiness** — End-to-end guide for testnet deployment; sample data vetted; security posture reviewed.

## 12. Open questions
- Should we support institution-level delegation (group allowlists) in addition to individual IDs?
- What retention/rotation policies should be enforced for nonces and metadata in managed storage?
- Do we need formal attestations (e.g., SOC 2) before mainnet launch, and how would that affect hosting choices?

