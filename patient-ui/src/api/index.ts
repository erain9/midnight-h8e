import { type ContractAddress } from '@midnight-ntwrk/compact-runtime';
import {
  Counter,
  witnesses,
} from '@midnight-ntwrk/counter-contract';
import { type CounterProviders, counterPrivateStateKey, type DeployedCounterContract, type CounterContract } from './common-types';
import { deployContract, findDeployedContract, type ContractProviders } from '@midnight-ntwrk/midnight-js-contracts';
import { type FinalizedTxData } from '@midnight-ntwrk/midnight-js-types';
import { type Logger } from 'pino';
import { type Observable, map } from 'rxjs';

export interface PatientLedgerState {
  readonly round: bigint;
  readonly patientCount: bigint;
  readonly allowlistCount: bigint;
}

const counterContractInstance = new Counter.Contract(witnesses) as CounterContract;

export class PatientDataAPI {
  readonly deployedContractAddress: ContractAddress;

  readonly state$: Observable<PatientLedgerState>;

  constructor(
    private readonly deployedContract: DeployedCounterContract,
    private readonly providers: CounterProviders,
    private readonly getSecretKey: () => Uint8Array | undefined,
    private readonly logger?: Logger,
  ) {
    this.deployedContractAddress = deployedContract.deployTxData.public.contractAddress;
    this.state$ = this.providers.publicDataProvider
      .contractStateObservable(this.deployedContractAddress, { type: 'latest' })
      .pipe(
        map((contractState) => Counter.ledger(contractState.data)),
        map((ledgerState) => ({
          round: ledgerState.round,
          patientCount: ledgerState.patientMedicalCommitments.size(),
          allowlistCount: ledgerState.patientAllowlists.size(),
        })),
      );
  }

  async writeMedicalCommitment(commitment: Uint8Array): Promise<FinalizedTxData> {
    const _secretKey = this.requireSecretKey();
    this.logger?.info('Submitting write transaction');
    const result = await this.deployedContract.callTx.write(commitment);
    return result.public;
  }

  async allowlistDelegate(delegateId: Uint8Array): Promise<FinalizedTxData> {
    const _secretKey = this.requireSecretKey();
    this.logger?.info({ delegateId }, 'Submitting allowlist transaction');
    const result = await this.deployedContract.callTx.allowlist(delegateId);
    return result.public;
  }

  async readMedicalCommitment(patientId: Uint8Array): Promise<{ txData: FinalizedTxData; commitment: Uint8Array }>
  {
    const _secretKey = this.requireSecretKey();
    this.logger?.info({ patientId }, 'Submitting read transaction');
    const result = await this.deployedContract.callTx.read(patientId);
    return { txData: result.public, commitment: result.private.result };
  }

  private requireSecretKey(): Uint8Array {
    const secretKey = this.getSecretKey();
    if (!secretKey) {
      throw new Error('A patient secret key must be configured before interacting with the contract.');
    }
    return secretKey;
  }

  static async deploy(
    providers: CounterProviders,
    getSecretKey: () => Uint8Array | undefined,
    logger?: Logger,
  ): Promise<PatientDataAPI> {
    logger?.info('Deploying patient data contract');
    const deployedContract = (await deployContract<CounterContract>(providers as unknown as ContractProviders<CounterContract>, {
      contract: counterContractInstance,
      privateStateId: counterPrivateStateKey,
      initialPrivateState: {},
    })) as DeployedCounterContract;

    logger?.info({ contractAddress: deployedContract.deployTxData.public.contractAddress }, 'Contract deployed');

    return new PatientDataAPI(deployedContract, providers, getSecretKey, logger);
  }

  static async join(
    providers: CounterProviders,
    contractAddress: ContractAddress,
    getSecretKey: () => Uint8Array | undefined,
    logger?: Logger,
  ): Promise<PatientDataAPI> {
    logger?.info({ contractAddress }, 'Joining existing patient data contract');
    const deployedContract = (await findDeployedContract<CounterContract>(providers as unknown as ContractProviders<CounterContract>, {
      contract: counterContractInstance,
      contractAddress,
      privateStateId: counterPrivateStateKey,
      initialPrivateState: {},
    })) as DeployedCounterContract;

    logger?.info({ contractAddress: deployedContract.deployTxData.public.contractAddress }, 'Joined contract');

    return new PatientDataAPI(deployedContract, providers, getSecretKey, logger);
  }
}
