import { Counter, type CounterPrivateState } from '@midnight-ntwrk/counter-contract';
import { type ContractProviders, type FoundContract } from '@midnight-ntwrk/midnight-js-contracts';

export const counterPrivateStateKey = 'counterPrivateState';
export type CounterPrivateStateId = typeof counterPrivateStateKey;

export type PrivateStates = {
  readonly counterPrivateState: CounterPrivateState;
};

export type CounterContract = Counter.Contract<CounterPrivateState>;

export type CounterCircuitKeys = Exclude<keyof CounterContract['impureCircuits'], number | symbol>;

export type CounterProviders = ContractProviders<CounterContract>;

export type DeployedCounterContract = FoundContract<CounterContract>;
