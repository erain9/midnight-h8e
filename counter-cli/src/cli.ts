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
import { stdin as input, stdout as output } from 'node:process';
import { Buffer } from 'node:buffer';
import { createInterface, type Interface } from 'node:readline/promises';
import { type Logger } from 'pino';
import { type StartedDockerComposeEnvironment, type DockerComposeEnvironment } from 'testcontainers';
import { type CounterProviders, type DeployedCounterContract } from './common-types';
import { type Config, StandaloneConfig } from './config';
import * as api from './api';
import {
  computeMedicalRecordCommitment,
  generateMedicalDataNonce,
  type MedicalRecordInput,
  type BirthdayInput,
} from '@midnight-ntwrk/counter-contract';
import { savePatientRecord, loadPatientRecord } from './patient-data-store';
import { toHex } from '@midnight-ntwrk/midnight-js-utils';
import { deriveShareablePatientId, fromShareablePatientId, isShareablePatientId } from './patient-id-format';
import { parseFHIRPatient } from './fhir-parser';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';

let logger: Logger;
let patientSecretKey: Uint8Array | null = null;

const ensurePatientSecretKey = (): Uint8Array => {
  if (patientSecretKey === null) {
    throw new Error('Patient secret key has not been configured. Please build a wallet first.');
  }
  return patientSecretKey;
};

/**
 * This seed gives access to tokens minted in the genesis block of a local development node - only
 * used in standalone networks to build a wallet with initial funds.
 */
const GENESIS_MINT_WALLET_SEED = '0000000000000000000000000000000000000000000000000000000000000001';

const DEPLOY_OR_JOIN_QUESTION = `
You can do one of the following:
  1. Deploy a new patient-data contract
  2. Join an existing patient-data contract
  3. Exit
Which would you like to do? `;

const MAIN_LOOP_QUESTION = `
You can do one of the following:
  1. Register or update my medical data
  2. Allowlist a delegate
  3. Read medical data
  4. Display my patient ID
  5. Display contract summary
  6. Exit
Which would you like to do? `;

const promptHexBytes = async (
  rli: Interface,
  question: string,
  options: { expectedLength?: number; allowEmpty?: boolean } = {},
): Promise<Uint8Array | null> => {
  while (true) {
    const answer = await rli.question(question);
    if (options.allowEmpty === true && answer.trim() === '') {
      return null;
    }
    try {
      return api.hexToBytes(answer, options.expectedLength ?? 32);
    } catch (error) {
      if (error instanceof Error) {
        logger.error(error.message);
      } else {
        logger.error(`Invalid hex input: ${String(error)}`);
      }
    }
  }
};

const promptSecretKey = async (rli: Interface, label: string): Promise<Uint8Array> => {
  return (await promptHexBytes(rli, `${label} (64 hex chars, no 0x prefix): `, { expectedLength: 32 }))!;
};

const parsePatientIdInput = (input: string): Uint8Array => {
  const trimmed = input.trim();
  if (trimmed === '') {
    throw new Error('Patient ID cannot be empty.');
  }
  if (isShareablePatientId(trimmed)) {
    return fromShareablePatientId(trimmed);
  }
  return api.hexToBytes(trimmed, 32);
};

const promptPatientIdForRead = async (
  rli: Interface,
  viewerSecret: Uint8Array,
): Promise<{ patientId: Uint8Array; patientIdHex: string }> => {
  const defaultPatientId = api.derivePatientIdFromSecret(viewerSecret);
  const defaultPatientIdHex = api.derivePatientIdHexFromSecret(viewerSecret);
  const defaultShareable = deriveShareablePatientId(defaultPatientId);
  while (true) {
    const answer = await rli.question(
      'Enter the patient ID to read (hex or pt1-* format), press Enter to use your own ID, or type "secret" to derive from a shared secret key: ',
    );
    const trimmed = answer.trim();
    if (trimmed === '') {
      logger.info(`Using your own patient ID: ${defaultShareable.shareable}`);
      return { patientId: defaultPatientId, patientIdHex: defaultPatientIdHex };
    }
    if (trimmed.toLowerCase() === 'secret') {
      const sharedSecret = await promptSecretKey(rli, 'Enter the patient secret key you received');
      const patientId = api.derivePatientIdFromSecret(sharedSecret);
      const patientIdHex = api.derivePatientIdHexFromSecret(sharedSecret);
      const shareable = deriveShareablePatientId(patientId);
      logger.info(`Derived patient ID: ${shareable.shareable} (${patientIdHex})`);
      return { patientId, patientIdHex };
    }
    try {
      const patientId = parsePatientIdInput(trimmed);
      const shareable = deriveShareablePatientId(patientId);
      logger.info(`Using patient ID: ${shareable.shareable}`);
      return { patientId, patientIdHex: Buffer.from(patientId).toString('hex') };
    } catch (error) {
      if (error instanceof Error) {
        logger.error(error.message);
      } else {
        logger.error(`Invalid patient ID input: ${String(error)}`);
      }
    }
  }
};

const promptNonEmptyString = async (rli: Interface, question: string): Promise<string> => {
  while (true) {
    const answer = await rli.question(question);
    if (answer.trim() !== '') {
      return answer.trim();
    }
    logger.error('Value cannot be empty. Please try again.');
  }
};

const promptIntegerInRange = async (rli: Interface, question: string, min: number, max: number): Promise<bigint> => {
  while (true) {
    const answer = await rli.question(question);
    const value = Number(answer);
    if (!Number.isFinite(value) || !Number.isInteger(value)) {
      logger.error('Please enter a valid integer value.');
      continue;
    }
    if (value < min || value > max) {
      logger.error(`Value must be between ${min} and ${max}.`);
      continue;
    }
    return BigInt(value);
  }
};

const promptBirthday = async (rli: Interface): Promise<BirthdayInput> => {
  const year = await promptIntegerInRange(rli, 'Enter birth year (1900-2200): ', 1900, 2200);
  const month = await promptIntegerInRange(rli, 'Enter birth month (1-12): ', 1, 12);
  const day = await promptIntegerInRange(rli, 'Enter birth day (1-31): ', 1, 31);
  return { year, month, day };
};

const join = async (providers: CounterProviders, rli: Interface): Promise<DeployedCounterContract> => {
  const contractAddress = await rli.question('What is the contract address (in hex)? ');
  return await api.joinContract(providers, contractAddress);
};

const deployOrJoin = async (providers: CounterProviders, rli: Interface): Promise<DeployedCounterContract | null> => {
  while (true) {
    const choice = await rli.question(DEPLOY_OR_JOIN_QUESTION);
    switch (choice) {
      case '1':
        return await api.deploy(providers);
      case '2':
        return await join(providers, rli);
      case '3':
        logger.info('Exiting...');
        return null;
      default:
        logger.error(`Invalid choice: ${choice}`);
    }
  }
};

const handleWriteMedicalData = async (counterContract: DeployedCounterContract, rli: Interface) => {
  const secretKey = ensurePatientSecretKey();
  const patientIdBytes = api.derivePatientIdFromSecret(secretKey);
  const patientIdHex = api.derivePatientIdHexFromSecret(secretKey);
  const shareable = deriveShareablePatientId(patientIdBytes);

  let record: MedicalRecordInput;

  // Ask user if they want to upload a JSON file or enter manually
  while (true) {
    const choice = await rli.question(
      'How would you like to provide patient data?\n  1. Upload FHIR Patient JSON file\n  2. Enter manually\nChoice (1 or 2): ',
    );
    const trimmed = choice.trim();
    if (trimmed === '1') {
      // Upload JSON file
      try {
        const filePath = await promptNonEmptyString(rli, 'Enter the path to the FHIR Patient JSON file: ');
        const resolvedPath = path.resolve(filePath);
        logger.info(`Reading FHIR Patient data from: ${resolvedPath}`);
        const fileContent = await fs.readFile(resolvedPath, 'utf8');
        record = parseFHIRPatient(fileContent);
        logger.info(`Successfully parsed FHIR Patient data:`);
        logger.info(`  Name: ${record.name}`);
        logger.info(
          `  Birthday: ${record.birthday.year.toString()}-${record.birthday.month
            .toString()
            .padStart(2, '0')}-${record.birthday.day.toString().padStart(2, '0')}`,
        );
        break;
      } catch (error) {
        if (error instanceof Error) {
          logger.error(`Failed to parse FHIR Patient JSON: ${error.message}`);
        } else {
          logger.error(`Failed to parse FHIR Patient JSON: ${String(error)}`);
        }
        logger.error('Please try again or choose manual entry.');
      }
    } else if (trimmed === '2') {
      // Manual entry
      const name = await promptNonEmptyString(rli, 'Enter the patient name to store (kept locally): ');
      const birthday = await promptBirthday(rli);
      record = { name, birthday };
      break;
    } else {
      logger.error(`Invalid choice: ${trimmed}. Please enter 1 or 2.`);
    }
  }

  const nonce = generateMedicalDataNonce();
  const commitment = computeMedicalRecordCommitment(record, nonce);
  const { txData } = await api.writeMedicalCommitment(counterContract, secretKey, commitment);
  await savePatientRecord(patientIdHex, {
    record,
    commitmentHex: toHex(commitment),
    nonceHex: toHex(nonce),
  });
  logger.info(`Medical record commitment stored in tx ${txData.txHash} for patient ID: ${shareable.shareable}`);
  logger.info(`Share this patient ID with delegates: ${shareable.shareable}`);
  logger.info('Full record saved locally for future verification.');
};

const handleAllowlistDelegate = async (counterContract: DeployedCounterContract, rli: Interface) => {
  const ownerSecret = ensurePatientSecretKey();
  let delegateId: Uint8Array | null = null;
  let delegateShareable: ReturnType<typeof deriveShareablePatientId> | null = null;
  while (delegateId === null) {
    const delegateAnswer = await rli.question(
      'Enter the delegate patient ID (hex or pt1-* format), or type "secret" to derive it from their secret key: ',
    );
    const trimmed = delegateAnswer.trim();
    if (trimmed === '' || trimmed.toLowerCase() === 'secret') {
      const delegateSecret = await promptSecretKey(rli, 'Enter the delegate secret key');
      delegateId = api.derivePatientIdFromSecret(delegateSecret);
      delegateShareable = deriveShareablePatientId(delegateId);
      logger.info(
        `Derived delegate patient ID: ${delegateShareable.shareable} (${api.derivePatientIdHexFromSecret(delegateSecret)})`,
      );
      break;
    }
    try {
      delegateId = parsePatientIdInput(trimmed);
      delegateShareable = deriveShareablePatientId(delegateId);
      logger.info(`Using delegate patient ID: ${delegateShareable.shareable}`);
    } catch (error) {
      if (error instanceof Error) {
        logger.error(error.message);
      } else {
        logger.error(`Invalid delegate patient ID input: ${String(error)}`);
      }
    }
  }
  await api.allowlistDelegate(counterContract, ownerSecret, delegateId);
  const shareable = delegateShareable ?? deriveShareablePatientId(delegateId);
  logger.info(`Delegate ${Buffer.from(delegateId).toString('hex')} successfully added.`);
  logger.info(`Delegate shareable ID: ${shareable.shareable}`);
};

const bufferEquals = (a: Uint8Array, b: Uint8Array): boolean => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
};

const isUnauthorizedReadError = (error: unknown): boolean => {
  if (!(error instanceof Error) || error.message === undefined) {
    return false;
  }
  return error.message.includes('Caller is not authorized to read medical data');
};

const isPatientRecordNotFoundError = (error: unknown): boolean => {
  if (!(error instanceof Error) || error.message === undefined) {
    return false;
  }
  return error.message.includes('Patient record not found');
};

const handleReadMedicalData = async (counterContract: DeployedCounterContract, rli: Interface) => {
  const viewerSecret = ensurePatientSecretKey();
  const { patientId, patientIdHex } = await promptPatientIdForRead(rli, viewerSecret);
  const shareable = deriveShareablePatientId(patientId);
  let commitmentResult;
  try {
    commitmentResult = await api.readMedicalCommitment(counterContract, viewerSecret, patientId);
  } catch (error) {
    if (isPatientRecordNotFoundError(error)) {
      logger.error(`Patient record not found for patient ID: ${shareable.shareable} (${patientIdHex})`);
      logger.warn('This could mean:');
      logger.warn('  1. The patient has not written any medical data to this contract yet');
      logger.warn('  2. The patient ID you provided is incorrect');
      logger.warn('  3. The patient wrote data to a different contract address');
      logger.warn('');
      logger.warn('Please verify:');
      logger.warn(`  - The patient ID is correct: ${shareable.shareable}`);
      logger.warn(`  - You are connected to the correct contract: ${counterContract.deployTxData.public.contractAddress}`);
      logger.warn('  - The patient has successfully written their medical data');
      return;
    }
    if (isUnauthorizedReadError(error)) {
      logger.warn(`You are not authorized to read patient data for: ${shareable.shareable}`);
      logger.warn('Ask the patient owner to allowlist your patient ID.');
      const viewerPatientId = api.derivePatientIdFromSecret(viewerSecret);
      const viewerShareable = deriveShareablePatientId(viewerPatientId);
      logger.warn(`Your patient ID to share: ${viewerShareable.shareable}`);
      return;
    }
    throw error;
  }

  const { commitment } = commitmentResult;
  const commitmentHex = toHex(commitment);
  logger.info(`Ledger commitment for patient ${shareable.shareable} (${patientIdHex}): ${commitmentHex}`);

  const localRecord = await loadPatientRecord(patientIdHex);
  if (localRecord === undefined) {
    logger.warn('No local record found for this patient. Request the encrypted data from the owner.');
    return;
  }

  const storedCommitment = api.hexToBytes(localRecord.commitmentHex, 32);
  if (!bufferEquals(storedCommitment, commitment)) {
    logger.error('Local record does not match the on-chain commitment! Refuse to trust this data.');
    return;
  }

  logger.info('Local record matches the on-chain commitment. Displaying decrypted data:');
  logger.info(`  Name     : ${localRecord.record.name}`);
  logger.info(
    `  Birthday : ${localRecord.record.birthday.year.toString()}-${localRecord.record.birthday.month
      .toString()
      .padStart(2, '0')}-${localRecord.record.birthday.day.toString().padStart(2, '0')}`,
  );
  logger.info(`  Stored nonce: ${localRecord.nonceHex}`);
};

const handleDisplayMyPatientId = () => {
  const secretKey = ensurePatientSecretKey();
  const patientId = api.derivePatientIdFromSecret(secretKey);
  const shareable = deriveShareablePatientId(patientId);
  logger.info('Your patient identifiers:');
  logger.info(`  Shareable : ${shareable.shareable}`);
  logger.info(`  Hex       : ${shareable.hex}`);
};

const mainLoop = async (providers: CounterProviders, rli: Interface): Promise<void> => {
  const counterContract = await deployOrJoin(providers, rli);
  if (counterContract === null) {
    return;
  }
  while (true) {
    const choice = await rli.question(MAIN_LOOP_QUESTION);
    switch (choice) {
      case '1':
        await handleWriteMedicalData(counterContract, rli);
        break;
      case '2':
        await handleAllowlistDelegate(counterContract, rli);
        break;
      case '3':
        await handleReadMedicalData(counterContract, rli);
        break;
      case '4':
        handleDisplayMyPatientId();
        break;
      case '5':
        await api.displayLedgerSummary(providers, counterContract);
        break;
      case '6':
        logger.info('Exiting...');
        return;
      default:
        logger.error(`Invalid choice: ${choice}`);
    }
  }
};

const buildWalletFromSeed = async (config: Config, rli: Interface): Promise<Wallet & Resource> => {
  const seedBytes = await promptSecretKey(rli, 'Enter your wallet seed');
  patientSecretKey = seedBytes;
  const seedHex = Buffer.from(seedBytes).toString('hex');
  return await api.buildWalletAndWaitForFunds(config, seedHex, '');
};

const WALLET_LOOP_QUESTION = `
You can do one of the following:
  1. Build a fresh wallet
  2. Build wallet from a seed
  3. Exit
Which would you like to do? `;

const buildWallet = async (config: Config, rli: Interface): Promise<(Wallet & Resource) | null> => {
  if (config instanceof StandaloneConfig) {
    patientSecretKey = api.hexToBytes(GENESIS_MINT_WALLET_SEED);
    return await api.buildWalletAndWaitForFunds(config, GENESIS_MINT_WALLET_SEED, '');
  }
  while (true) {
    const choice = await rli.question(WALLET_LOOP_QUESTION);
    switch (choice) {
      case '1':
        patientSecretKey = api.randomBytes(32);
        return await api.buildWalletAndWaitForFunds(config, Buffer.from(patientSecretKey).toString('hex'), '');
      case '2':
        return await buildWalletFromSeed(config, rli);
      case '3':
        patientSecretKey = null;
        logger.info('Exiting...');
        return null;
      default:
        logger.error(`Invalid choice: ${choice}`);
    }
  }
};

const mapContainerPort = (env: StartedDockerComposeEnvironment, url: string, containerName: string) => {
  const mappedUrl = new URL(url);
  const container = env.getContainer(containerName);

  mappedUrl.port = String(container.getFirstMappedPort());

  return mappedUrl.toString().replace(/\/+$/, '');
};

export const run = async (config: Config, _logger: Logger, dockerEnv?: DockerComposeEnvironment): Promise<void> => {
  logger = _logger;
  api.setLogger(_logger);
  const rli = createInterface({ input, output, terminal: true });
  let env;
  if (dockerEnv !== undefined) {
    env = await dockerEnv.up();

    if (config instanceof StandaloneConfig) {
      config.indexer = mapContainerPort(env, config.indexer, 'counter-indexer');
      config.indexerWS = mapContainerPort(env, config.indexerWS, 'counter-indexer');
      config.node = mapContainerPort(env, config.node, 'counter-node');
      config.proofServer = mapContainerPort(env, config.proofServer, 'counter-proof-server');
    }
  }
  const wallet = await buildWallet(config, rli);
  try {
    if (wallet !== null) {
      const providers = await api.configureProviders(wallet, config);
      await mainLoop(providers, rli);
    }
  } catch (e) {
    if (e instanceof Error) {
      logger.error(`Found error '${e.message}'`);
      logger.info('Exiting...');
      logger.debug(`${e.stack}`);
    } else {
      throw e;
    }
  } finally {
    try {
      rli.close();
      rli.removeAllListeners();
    } catch (e) {
      logger.error(`Error closing readline interface: ${e}`);
    } finally {
      try {
        if (wallet !== null) {
          await wallet.close();
        }
      } catch (e) {
        logger.error(`Error closing wallet: ${e}`);
      } finally {
        try {
          if (env !== undefined) {
            await env.down();
            logger.info('Goodbye');
          }
        } catch (e) {
          logger.error(`Error shutting down docker environment: ${e}`);
        }
      }
    }
  }
};
