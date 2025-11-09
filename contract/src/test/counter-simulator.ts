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

import {
  type CircuitContext,
  QueryContext,
  sampleContractAddress,
  constructorContext
} from "@midnight-ntwrk/compact-runtime";
import {
  Contract,
  type Ledger,
  ledger
} from "../managed/counter/contract/index.cjs";
import {
  type CounterPrivateState,
  setStaticPatientSecretKey,
  witnesses
} from "../witnesses.js";

export type BirthdayInput = {
  year: bigint;
  month: bigint;
  day: bigint;
};

export type MedicalData = {
  name: string;
  birthday: BirthdayInput;
};

// This is over-kill for such a simple contract, but the same pattern can be used to test more
// complex contracts.
export class CounterSimulator {
  readonly contract: Contract<CounterPrivateState>;
  circuitContext: CircuitContext<CounterPrivateState>;

  constructor() {
    this.contract = new Contract<CounterPrivateState>(witnesses);
    const {
      currentPrivateState,
      currentContractState,
      currentZswapLocalState
    } = this.contract.initialState(constructorContext({}, "0".repeat(64)));
    this.circuitContext = {
      currentPrivateState,
      currentZswapLocalState,
      originalState: currentContractState,
      transactionContext: new QueryContext(
        currentContractState.data,
        sampleContractAddress()
      )
    };
  }

  public getLedger(): Ledger {
    return ledger(this.circuitContext.transactionContext.state);
  }

  public getPrivateState(): CounterPrivateState {
    return this.circuitContext.currentPrivateState;
  }

  public write(
    secretKey: Uint8Array,
    name: string,
    birthday: BirthdayInput
  ): Ledger {
    setStaticPatientSecretKey(secretKey);
    const result = this.contract.impureCircuits.write(
      this.circuitContext,
      name,
      birthday
    );
    this.circuitContext = result.context;
    return ledger(this.circuitContext.transactionContext.state);
  }

  public allowlist(
    ownerSecretKey: Uint8Array,
    delegateId: Uint8Array
  ): Ledger {
    setStaticPatientSecretKey(ownerSecretKey);
    const result = this.contract.impureCircuits.allowlist(
      this.circuitContext,
      delegateId
    );
    this.circuitContext = result.context;
    return ledger(this.circuitContext.transactionContext.state);
  }

  public read(
    secretKey: Uint8Array,
    patientId: Uint8Array
  ): MedicalData {
    setStaticPatientSecretKey(secretKey);
    const result = this.contract.impureCircuits.read(
      this.circuitContext,
      patientId
    );
    this.circuitContext = result.context;
    return result.result;
  }
}
