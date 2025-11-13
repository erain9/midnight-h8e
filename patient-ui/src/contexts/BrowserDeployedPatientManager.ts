import {
  BehaviorSubject,
  type Observable,
  concatMap,
  filter,
  firstValueFrom,
  interval,
  map,
  of,
  take,
  tap,
  throwError,
  timeout,
  catchError,
} from 'rxjs';
import { pipe as fnPipe } from 'fp-ts/function';
import type {
  DAppConnectorAPI,
  DAppConnectorWalletAPI,
  ServiceUriConfig,
} from '@midnight-ntwrk/dapp-connector-api';
import { type ContractAddress } from '@midnight-ntwrk/compact-runtime';
import { levelPrivateStateProvider } from '@midnight-ntwrk/midnight-js-level-private-state-provider';
import { FetchZkConfigProvider } from '@midnight-ntwrk/midnight-js-fetch-zk-config-provider';
import { httpClientProofProvider } from '@midnight-ntwrk/midnight-js-http-client-proof-provider';
import { indexerPublicDataProvider } from '@midnight-ntwrk/midnight-js-indexer-public-data-provider';
import {
  type BalancedTransaction,
  type UnbalancedTransaction,
  createBalancedTx,
} from '@midnight-ntwrk/midnight-js-types';
import { type CoinInfo, Transaction, type TransactionId } from '@midnight-ntwrk/ledger';
import { Transaction as ZswapTransaction } from '@midnight-ntwrk/zswap';
import { getLedgerNetworkId, getZswapNetworkId, setNetworkId, type NetworkId } from '@midnight-ntwrk/midnight-js-network-id';
import semver from 'semver';
import { type CounterProviders, type CounterCircuitKeys } from '../api/common-types';
import { PatientDataAPI } from '../api';
import { type Logger } from 'pino';
import { configurePatientSecretKeyProvider, derivePatientId } from '@midnight-ntwrk/counter-contract';
import { bytesToHex } from '../utils/hex';
import {
  clearPersistedSecretKey,
  loadSecretKey,
  persistSecretKey,
} from '../utils/secret-key';
import { deriveShareablePatientId } from '../utils/patient-id-format';

export interface PatientIdentity {
  readonly secretKey: Uint8Array;
  readonly secretKeyHex: string;
  readonly patientId: Uint8Array;
  readonly patientIdHex: string;
  readonly patientIdShareable: string;
}

export interface WalletConnectionStateIdle {
  readonly status: 'idle';
}

export interface WalletConnectionStateConnecting {
  readonly status: 'connecting';
}

export interface WalletConnectionStateConnected {
  readonly status: 'connected';
  readonly coinPublicKey: string;
}

export interface WalletConnectionStateError {
  readonly status: 'error';
  readonly error: Error;
}

export type WalletConnectionState =
  | WalletConnectionStateIdle
  | WalletConnectionStateConnecting
  | WalletConnectionStateConnected
  | WalletConnectionStateError;

export interface InProgressPatientDeployment {
  readonly status: 'in-progress';
}

export interface DeployedPatientDeployment {
  readonly status: 'deployed';
  readonly api: PatientDataAPI;
}

export interface FailedPatientDeployment {
  readonly status: 'failed';
  readonly error: Error;
}

export type PatientDeployment =
  | InProgressPatientDeployment
  | DeployedPatientDeployment
  | FailedPatientDeployment;

export interface DeployedPatientAPIProvider {
  readonly deployments$: Observable<Array<Observable<PatientDeployment>>>;
  readonly secretIdentity$: Observable<PatientIdentity | undefined>;
  readonly walletConnectionState$: Observable<WalletConnectionState>;
  connectWallet(): Promise<void>;
  resolve(contractAddress?: ContractAddress): Observable<PatientDeployment>;
  setSecretKey(secretKey: Uint8Array): void;
  clearSecretKey(): void;
  generateSecretKey(): Uint8Array;
}

export class BrowserDeployedPatientManager implements DeployedPatientAPIProvider {
  readonly #deploymentsSubject: BehaviorSubject<Array<BehaviorSubject<PatientDeployment>>>;
  readonly #walletStateSubject: BehaviorSubject<WalletConnectionState>;
  readonly #secretIdentitySubject: BehaviorSubject<PatientIdentity | undefined>;
  #initializedProviders: Promise<CounterProviders> | undefined;

  constructor(private readonly logger: Logger, networkId: NetworkId) {
    this.#deploymentsSubject = new BehaviorSubject<Array<BehaviorSubject<PatientDeployment>>>([]);
    this.#walletStateSubject = new BehaviorSubject<WalletConnectionState>({ status: 'idle' });
    this.#secretIdentitySubject = new BehaviorSubject<PatientIdentity | undefined>(undefined);

    const storedSecretKey = loadSecretKey();
    if (storedSecretKey) {
      this.setSecretKey(storedSecretKey);
    } else {
      configurePatientSecretKeyProvider(() => {
        throw new Error('Patient secret key has not been configured.');
      });
    }

    this.deployments$ = this.#deploymentsSubject;
    this.walletConnectionState$ = this.#walletStateSubject;
    this.secretIdentity$ = this.#secretIdentitySubject;

    setNetworkId(networkId);
  }

  readonly deployments$: Observable<Array<Observable<PatientDeployment>>>;

  readonly secretIdentity$: Observable<PatientIdentity | undefined>;

  readonly walletConnectionState$: Observable<WalletConnectionState>;

  connectWallet(): Promise<void> {
    this.#walletStateSubject.next({ status: 'connecting' });
    return this.getProviders()
      .then(() => {
        const current = this.#walletStateSubject.value;
        if (current.status !== 'connected') {
          this.#walletStateSubject.next({ status: 'connected', coinPublicKey: '' });
        }
      })
      .catch((error: unknown) => {
        const err = error instanceof Error ? error : new Error(String(error));
        this.#walletStateSubject.next({ status: 'error', error: err });
        throw err;
      });
  }

  resolve(contractAddress?: ContractAddress): Observable<PatientDeployment> {
    const deployments = this.#deploymentsSubject.value;
    let deployment = deployments.find(
      (candidate) =>
        candidate.value.status === 'deployed' &&
        candidate.value.api.deployedContractAddress === contractAddress,
    );

    if (deployment) {
      return deployment;
    }

    deployment = new BehaviorSubject<PatientDeployment>({ status: 'in-progress' });
    this.#deploymentsSubject.next([...deployments, deployment]);

    if (contractAddress) {
      void this.joinDeployment(deployment, contractAddress);
    } else {
      void this.deployDeployment(deployment);
    }

    return deployment;
  }

  setSecretKey(secretKey: Uint8Array): void {
    if (secretKey.length !== 32) {
      throw new Error('Secret key must be exactly 32 bytes.');
    }

    const patientId = derivePatientId(secretKey);
    const identity = deriveShareablePatientId(patientId);

    const newIdentity: PatientIdentity = {
      secretKey,
      secretKeyHex: bytesToHex(secretKey),
      patientId,
      patientIdHex: identity.hex,
      patientIdShareable: identity.shareable,
    };

    this.#secretIdentitySubject.next(newIdentity);
    persistSecretKey(secretKey);
    configurePatientSecretKeyProvider(() => secretKey);
  }

  clearSecretKey(): void {
    this.#secretIdentitySubject.next(undefined);
    clearPersistedSecretKey();
    configurePatientSecretKeyProvider(() => {
      throw new Error('Patient secret key has not been configured.');
    });
  }

  generateSecretKey(): Uint8Array {
    const secretKey = new Uint8Array(32);
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      window.crypto.getRandomValues(secretKey);
    } else {
      for (let i = 0; i < secretKey.length; i += 1) {
        secretKey[i] = Math.floor(Math.random() * 256);
      }
    }
    this.setSecretKey(secretKey);
    return secretKey;
  }

  private async deployDeployment(deployment: BehaviorSubject<PatientDeployment>): Promise<void> {
    try {
      const providers = await this.getProviders();
      const api = await PatientDataAPI.deploy(providers, () => this.#secretIdentitySubject.value?.secretKey, this.logger);
      deployment.next({ status: 'deployed', api });
    } catch (error: unknown) {
      deployment.next({
        status: 'failed',
        error: error instanceof Error ? error : new Error(String(error)),
      });
    }
  }

  private async joinDeployment(
    deployment: BehaviorSubject<PatientDeployment>,
    contractAddress: ContractAddress,
  ): Promise<void> {
    try {
      const providers = await this.getProviders();
      const api = await PatientDataAPI.join(
        providers,
        contractAddress,
        () => this.#secretIdentitySubject.value?.secretKey,
        this.logger,
      );
      deployment.next({ status: 'deployed', api });
    } catch (error: unknown) {
      deployment.next({
        status: 'failed',
        error: error instanceof Error ? error : new Error(String(error)),
      });
    }
  }

  private getProviders(): Promise<CounterProviders> {
    return (
      this.#initializedProviders ??
      (this.#initializedProviders = initializeProviders(
        this.logger,
        (walletInfo) => {
          this.#walletStateSubject.next({ status: 'connected', coinPublicKey: walletInfo.coinPublicKey });
        },
      ))
    );
  }
}

interface WalletInfo {
  readonly wallet: DAppConnectorWalletAPI;
  readonly uris: ServiceUriConfig;
  readonly coinPublicKey: string;
  readonly encryptionPublicKey: string;
}

const initializeProviders = async (
  logger: Logger,
  onWalletConnected: (walletInfo: { coinPublicKey: string; encryptionPublicKey: string }) => void,
): Promise<CounterProviders> => {
  const { wallet, uris, coinPublicKey, encryptionPublicKey } = await connectToWallet(logger);
  onWalletConnected({ coinPublicKey, encryptionPublicKey });

  // Use proxy URL when running locally to avoid CORS issues
  // Always use proxy for localhost to avoid CORS issues with the proof server
  const hostname = window.location.hostname;
  const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0';
  
  // Force proxy URL for localhost, otherwise use wallet's prover server URI
  let proofServerUri: string;
  if (isLocalhost) {
    proofServerUri = `${window.location.origin}/api/proof-server`;
  } else {
    proofServerUri = uris.proverServerUri;
  }

  logger.info({
    hostname,
    isLocalhost,
    originalUri: uris.proverServerUri,
    proofServerUri,
    origin: window.location.origin,
    locationHref: window.location.href,
  }, 'Proof server configuration');
  
  console.log('🔧 Proof Server Config:', {
    hostname,
    isLocalhost,
    'Using Proxy': isLocalhost,
    'Original URI': uris.proverServerUri,
    'Final URI': proofServerUri,
  });

  return {
    privateStateProvider: levelPrivateStateProvider({
      privateStateStoreName: 'patient-private-state',
    }),
    zkConfigProvider: new FetchZkConfigProvider<CounterCircuitKeys>(window.location.origin, fetch.bind(window)),
    proofProvider: httpClientProofProvider(proofServerUri),
    publicDataProvider: indexerPublicDataProvider(uris.indexerUri, uris.indexerWsUri),
    walletProvider: {
      coinPublicKey,
      encryptionPublicKey,
      balanceTx(tx: UnbalancedTransaction, newCoins: CoinInfo[]): Promise<BalancedTransaction> {
        return wallet
          .balanceAndProveTransaction(
            ZswapTransaction.deserialize(tx.serialize(getLedgerNetworkId()), getZswapNetworkId()),
            newCoins,
          )
          .then((zswapTx) => Transaction.deserialize(zswapTx.serialize(getZswapNetworkId()), getLedgerNetworkId()))
          .then(createBalancedTx);
      },
    },
    midnightProvider: {
      submitTx(tx: BalancedTransaction): Promise<TransactionId> {
        return wallet.submitTransaction(tx);
      },
    },
  };
};

const connectToWallet = async (logger: Logger): Promise<WalletInfo> => {
  const COMPATIBLE_CONNECTOR_API_VERSION = '1.x';
  const WALLET_API_TIMEOUT = 10_000; // 10 seconds timeout for wallet API calls

  // Helper to add timeout to promises
  const withTimeout = <T>(promise: Promise<T>, timeoutMs: number, errorMessage: string): Promise<T> => {
    return Promise.race([
      promise,
      new Promise<T>((_, reject) =>
        setTimeout(() => reject(new Error(errorMessage)), timeoutMs),
      ),
    ]);
  };

  const { walletConnectorAPI, connectorAPI } = await firstValueFrom(
    fnPipe(
      interval(100),
      map(() => window.midnight?.mnLace),
      tap((connectorAPI) => {
        logger.info(connectorAPI, 'Checking for wallet connector API');
      }),
      filter((connectorAPI): connectorAPI is DAppConnectorAPI => !!connectorAPI),
      concatMap((connectorAPI) =>
        semver.satisfies(connectorAPI.apiVersion, COMPATIBLE_CONNECTOR_API_VERSION)
          ? of(connectorAPI)
          : throwError(() =>
              new Error(
                `Incompatible version of Midnight Lace wallet. Require '${COMPATIBLE_CONNECTOR_API_VERSION}', got '${connectorAPI.apiVersion}'.`,
              ),
            ),
      ),
      take(1),
      timeout({
        first: 1_000,
        with: () => throwError(() => new Error('Could not find Midnight Lace wallet. Extension installed?')),
      }),
      concatMap(async (connectorAPI) => ({
        connectorAPI,
        isEnabled: await withTimeout(
          connectorAPI.isEnabled(),
          WALLET_API_TIMEOUT,
          'Wallet isEnabled() call timed out. Check your wallet server implementation.',
        ),
      })),
      tap(({ isEnabled }) => {
        logger.info({ isEnabled }, 'Wallet connector API enabled status');
      }),
      concatMap(async ({ connectorAPI }) => ({
        connectorAPI,
        walletConnectorAPI: await withTimeout(
          connectorAPI.enable(),
          WALLET_API_TIMEOUT,
          'Wallet enable() call timed out. Check your wallet server implementation.',
        ),
      })),
      catchError((error) => throwError(() => (error instanceof Error ? error : new Error(String(error))))),
    ),
  );

  const walletState = await withTimeout(
    walletConnectorAPI.state(),
    WALLET_API_TIMEOUT,
    'Wallet state() call timed out. Check your wallet server implementation.',
  );
  
  const uris = await withTimeout(
    connectorAPI.serviceUriConfig(),
    WALLET_API_TIMEOUT,
    'Wallet serviceUriConfig() call timed out. Check your wallet server implementation.',
  );

  logger.info('Connected to wallet connector API and retrieved configuration');

  return {
    wallet: walletConnectorAPI,
    uris,
    coinPublicKey: walletState.coinPublicKey,
    encryptionPublicKey: walletState.encryptionPublicKey,
  };
};
