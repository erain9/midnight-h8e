// This file is part of midnightntwrk/example-counter.
// Copyright (C) 2025 Midnight Foundation
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// You may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
// http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import { CounterSimulator } from "./counter-simulator.js";
import {
  NetworkId,
  setNetworkId
} from "@midnight-ntwrk/midnight-js-network-id";
import { describe, it, expect } from "vitest";
import { derivePatientId } from "../patient-id.js";
import {
  computeMedicalRecordCommitment,
  generateMedicalDataNonce
} from "../commitments.js";

setNetworkId(NetworkId.Undeployed);

const hexToBytes = (hex: string): Uint8Array => {
  if (hex.length % 2 !== 0) {
    throw new Error("Hex string must have an even number of characters.");
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
};

const aliceSecret = hexToBytes("11".repeat(32));
const doctorSecret = hexToBytes("22".repeat(32));
const mallorySecret = hexToBytes("33".repeat(32));

const aliceBirthday = {
  year: 1990n,
  month: 5n,
  day: 20n
};

const aliceRecord = {
  name: "Alice A.",
  birthday: aliceBirthday
};

const aliceNonce = generateMedicalDataNonce();
const aliceCommitment = computeMedicalRecordCommitment(aliceRecord, aliceNonce);

describe("Patient data smart contract", () => {
  it("generates initial ledger state deterministically", () => {
    const simulator0 = new CounterSimulator();
    const simulator1 = new CounterSimulator();
    const ledger0 = simulator0.getLedger();
    const ledger1 = simulator1.getLedger();
    expect(ledger0.round).toEqual(ledger1.round);
    expect(ledger0.patientMedicalCommitments.isEmpty()).toEqual(
      ledger1.patientMedicalCommitments.isEmpty()
    );
    expect(ledger0.patientAllowlists.isEmpty()).toEqual(
      ledger1.patientAllowlists.isEmpty()
    );
  });

  it("starts with empty patient datasets", () => {
    const simulator = new CounterSimulator();
    const initialLedgerState = simulator.getLedger();
    expect(initialLedgerState.round).toEqual(0n);
    expect(initialLedgerState.patientMedicalCommitments.isEmpty()).toBe(true);
    expect(initialLedgerState.patientAllowlists.isEmpty()).toBe(true);
    expect(simulator.getPrivateState()).toEqual({});
  });

  it("allows a patient to write and read their medical commitment", () => {
    const simulator = new CounterSimulator();
    const ledgerAfterWrite = simulator.write(aliceSecret, aliceCommitment);
    expect(ledgerAfterWrite.round).toEqual(1n);
    expect(ledgerAfterWrite.patientMedicalCommitments.size()).toEqual(1n);
    const aliceId = derivePatientId(aliceSecret);
    const storedCommitment = simulator.read(aliceSecret, aliceId);
    expect(Array.from(storedCommitment)).toEqual(Array.from(aliceCommitment));
  });

  it("enforces allowlist based sharing for commitments", () => {
    const simulator = new CounterSimulator();
    simulator.write(aliceSecret, aliceCommitment);
    const aliceId = derivePatientId(aliceSecret);
    const doctorId = derivePatientId(doctorSecret);

    const ledgerAfterAllowlist = simulator.allowlist(aliceSecret, doctorId);
    expect(ledgerAfterAllowlist.round).toEqual(2n);
    expect(
      ledgerAfterAllowlist.patientAllowlists.lookup(aliceId).member(doctorId)
    ).toBe(true);

    const commitment = simulator.read(doctorSecret, aliceId);
    expect(Array.from(commitment)).toEqual(Array.from(aliceCommitment));

    expect(() => simulator.read(mallorySecret, aliceId)).toThrow();
  });
});
