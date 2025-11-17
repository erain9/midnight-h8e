# Midnight Patient Medical Data DApp — Product Requirements Document (PRD)

## 1. Vision and goals
- **Vision:** Give patients fine-grained control over sharing verifiable medical data on the Midnight network without revealing plaintext to the chain or untrusted parties.
- **Goals**
  - Enable patients to anchor commitments for clinical records on-chain while keeping data private off-chain.
  - Provide auditable, consent-driven access for authorized clinicians and researchers via allowlists and zero-knowledge proofs.
  - Offer simple developer touchpoints (CLI, API, and UI) that showcase Midnight's privacy-by-default primitives.

## 2. Product principles
- **Privacy-first defaults:** Plaintext data never leaves trusted storage; only commitments reach the ledger.
- **Verifiable access:** All reads rely on witnesses/zk-proofs so authorization is provable without leaking secrets.
- **Interoperability:** Support both simplified JSON and FHIR payloads to fit clinical and demo use cases.
- **Operational clarity:** Environments must make it obvious when data is stored locally vs. in managed Firestore.

## 3. Target users and personas
- **Patients:** Create and update their own records, delegate access to clinicians, revoke access when needed.
- **Clinicians / caregivers:** View patient-approved records, request updates, and verify integrity against on-chain commitments.
- **Researchers / auditors:** Consume de-identified commitments to verify provenance and participation without plaintext data.
- **Developers / integrators:** Extend the flows, plug into other systems, or build custom UIs using the provided contract and CLI.

## 4. User journeys
1. **Register medical data**
   - Patient derives their identifier from a secret key and normalizes the record.
   - A nonce is generated; commitment = `hash(record || nonce)` is persisted on-chain, while `{record, nonce, commitment}` is stored off-chain.
   - Success criteria: Commitment is visible on Midnight; plaintext is only in trusted storage; the user sees confirmation in CLI/UI.
2. **Delegate access to a clinician**
   - Patient adds the clinician's identifier to their allowlist on-chain.
   - Clinician can now request the off-chain record and prove authorization when reading.
   - Success criteria: Delegated reads succeed; unauthorized reads fail with clear messaging.
3. **Read authorized data**
   - Authorized user fetches the commitment and off-chain payload, verifies the hash match, and views the record.
   - Success criteria: Integrity check passes; data is rendered without exposing secrets beyond allowed parties.
4. **Update or revoke**
   - Patient writes a new commitment with the updated record and nonce, optionally removes delegates from the allowlist.
   - Success criteria: New commitment replaces old; revoked delegates can no longer read.

## 5. Functional requirements
- **Contract behaviors**
  - Store a round counter to salt sequential writes and prevent linkability.
  - Maintain `patientMedicalCommitments` mapping of patient IDs to commitment bytes.
  - Maintain `patientAllowlists` mapping of patient IDs to delegate identifiers.
  - Expose entrypoints for writing commitments and updating allowlists; enforce witness checks for caller authorization.
- **Off-chain persistence**
  - Default to Firestore collection `patientRecords/{patientId}` with `{record, nonce, commitment, metadata}`.
  - Provide a JSON fallback (configurable path) when Firestore credentials are absent; warn users about local plaintext storage.
- **Client experiences**
  - **CLI**: Create or restore wallets, derive patient IDs, write commitments, manage allowlists, read authorized data, and display warnings when running in local-only mode.
  - **Web UI**: Mirror the CLI flows with Lace wallet connection and an Express proxy for proof requests.
- **Data formats**
  - Accept simplified JSON or full FHIR patient documents; normalize inputs before hashing to keep commitments deterministic.

## 6. Non-functional requirements
- **Privacy and security**
  - Never log secret keys or plaintext records.
  - Proof generation must occur against trusted endpoints; avoid sending sensitive inputs to unknown servers.
  - Make storage location explicit (Firestore vs. JSON) to avoid accidental leakage.
- **Reliability**
  - CLI and UI should detect missing credentials and fall back gracefully without crashing.
  - Contract operations must reject unauthenticated callers.
- **Performance**
  - Commitment writes and reads should complete within acceptable CLI/UI response times (<5s in typical testnet conditions) when proof services are reachable.
- **Compatibility**
  - Require Node.js ≥ 22.15 and Compact compiler 0.25.0 for build and contract workflows.

## 7. Data and privacy model
- **Public on Midnight:** Round counter, patient commitment map, and allowlists to enforce access rules—never plaintext.
- **Private off-chain:** Raw records, nonces, and metadata in Firestore or local JSON; integrity checked by recomputing commitments.
- **Key management:** Patient IDs derived from secret keys; witnesses inject secrets only during proof generation to avoid exposure.
- **Auditability:** On-chain allowlists provide transparent consent history; commitment changes show updates without revealing content.

## 8. Technical alignment with the codebase
- **Contract (`contract/`)** encodes commitment storage, round increments, patient ID derivation, and witness-based authorization.
- **CLI (`h8s-cli/`)** orchestrates wallet management, persistence (Firestore + JSON fallback), commitment hashing, and contract calls.
- **Web UI (`patient-ui/`)** offers a browser flow with Lace wallet and proof proxy, mirroring the CLI contract interactions.
- **Sample data (`sample/`)** supplies ready-to-hash FHIR examples for demos and testing.

## 9. Dependencies and environments
- Midnight network testnet access for deploying and calling the Compact contract.
- Midnight proof server (Docker) reachable by CLI and UI to generate zero-knowledge proofs.
- Firebase project credentials for managed persistence; otherwise local JSON storage for development.

## 10. Success metrics
- Time-to-first-commitment for new users (goal: <15 minutes with Quick start + CLI commands).
- Percentage of reads performed with explicit authorization (goal: 100% of successful reads use witnesses).
- Zero incidents of plaintext written to the ledger across environments.
- Developer satisfaction with integration touchpoints (qualitative feedback from adopters).

## 11. Release milestones
1. **MVP (current)**
   - Contract, CLI, and UI flows for writing commitments and delegated reads on Midnight testnet.
   - Firestore + JSON persistence with integrity verification.
2. **Pilot hardening**
   - Add revocation UX in CLI/UI, audit logging for delegate changes, and improved error handling around proof services.
3. **Production readiness**
   - Security reviews, monitoring around proof endpoints and persistence, and deployment guidance for managed Midnight nodes.

## 12. Risks and mitigations
- **Proof server unavailability**: Provide clear errors and retry guidance; allow offline-only operations that don't require proofs where safe.
- **Local plaintext leakage**: Keep warnings prominent when JSON fallback is active; encourage Firestore with restricted IAM.
- **Key loss by patients**: Encourage wallet backup/restore flows; document recovery expectations.
- **Schema drift**: Normalize records before hashing; version sample payloads to keep commitments stable.

## 13. Open questions
- Do we need multi-party signatures for clinical organizations rather than individual delegates?
- Should we add selective disclosure (e.g., field-level commitments) for granular sharing?
- How should we support data retention policies and deletion requests across off-chain stores?
