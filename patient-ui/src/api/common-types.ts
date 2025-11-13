import { Counter, type CounterPrivateState } from '@midnight-ntwrk/h8s-contract';
import { type ContractProviders, type FoundContract } from '@midnight-ntwrk/midnight-js-contracts';

export const h8sPrivateStateKey = 'h8sPrivateState';
export type H8sPrivateStateId = typeof h8sPrivateStateKey;

export type PrivateStates = {
  readonly h8sPrivateState: CounterPrivateState;
};

export type H8sContract = Counter.Contract<CounterPrivateState>;

export type H8sCircuitKeys = Exclude<keyof H8sContract['impureCircuits'], number | symbol>;

export type H8sProviders = ContractProviders<H8sContract>;

export type DeployedH8sContract = FoundContract<H8sContract>;
