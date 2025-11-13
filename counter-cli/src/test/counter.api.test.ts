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

import { type Resource } from '@midnight-ntwrk/wallet';
import { type Wallet } from '@midnight-ntwrk/wallet-api';
import path from 'path';
import * as api from '../api';
import { type CounterProviders } from '../common-types';
import { currentDir } from '../config';
import { createLogger } from '../logger-utils';
import { TestEnvironment } from './commons';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import {
  computeMedicalRecordCommitment,
  generateMedicalDataNonce,
  type MedicalRecordInput,
} from '@midnight-ntwrk/counter-contract';

const logDir = path.resolve(currentDir, '..', 'logs', 'tests', `${new Date().toISOString()}.log`);
const logger = await createLogger(logDir);

describe('API', () => {
  let testEnvironment: TestEnvironment;
  let wallet: Wallet & Resource;
  let providers: CounterProviders;

  beforeAll(
    async () => {
      api.setLogger(logger);
      testEnvironment = new TestEnvironment(logger);
      const testConfiguration = await testEnvironment.start();
      wallet = await testEnvironment.getWallet();
      providers = await api.configureProviders(wallet, testConfiguration.dappConfig);
    },
    1000 * 60 * 45,
  );

  afterAll(async () => {
    await testEnvironment.saveWalletCache();
    await testEnvironment.shutdown();
  });

  it('should deploy the contract and manage patient data [@slow]', async () => {
    const counterContract = await api.deploy(providers);
    expect(counterContract).not.toBeNull();

    const initialSummary = await api.displayLedgerSummary(providers, counterContract);
    expect(initialSummary.summary?.patientCount ?? 0n).toEqual(0n);

    const aliceSecret = api.hexToBytes('11'.repeat(32));
    const doctorSecret = api.hexToBytes('22'.repeat(32));
    const aliceId = api.derivePatientIdFromSecret(aliceSecret);
    const doctorId = api.derivePatientIdFromSecret(doctorSecret);

    const record: MedicalRecordInput = {
      name: 'Alice A.',
      birthday: { year: 1990n, month: 5n, day: 20n },
    };
    const nonce = generateMedicalDataNonce();
    const commitment = computeMedicalRecordCommitment(record, nonce);

    await new Promise((resolve) => setTimeout(resolve, 2000));
    const writeResponse = await api.writeMedicalCommitment(counterContract, aliceSecret, commitment);
    expect(writeResponse.txData.txHash).toMatch(/[0-9a-f]{64}/);

    await new Promise((resolve) => setTimeout(resolve, 2000));
    const allowlistResponse = await api.allowlistDelegate(counterContract, aliceSecret, doctorId);
    expect(allowlistResponse.txHash).toMatch(/[0-9a-f]{64}/);

    await new Promise((resolve) => setTimeout(resolve, 2000));
    const readResponse = await api.readMedicalCommitment(counterContract, doctorSecret, aliceId);
    expect(Array.from(readResponse.commitment)).toEqual(Array.from(commitment));

    const summaryAfter = await api.displayLedgerSummary(providers, counterContract);
    expect(summaryAfter.summary?.patientCount).toBeGreaterThanOrEqual(1n);
    expect(summaryAfter.summary?.allowlistCount).toBeGreaterThanOrEqual(1n);
  });
});
