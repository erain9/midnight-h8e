// This file is part of midnightntwrk/example-counter.
// Copyright (C) 2025 Midnight Foundation
// SPDX-License-Identifier: Apache-2.0

import { createHash, randomBytes } from "node:crypto";

export type BirthdayInput = {
  year: bigint;
  month: bigint;
  day: bigint;
};

export type MedicalRecordInput = {
  name: string;
  birthday: BirthdayInput;
};

const encoder = new TextEncoder();

const normaliseRecord = (record: MedicalRecordInput) => ({
  name: record.name,
  birthday: {
    year: Number(record.birthday.year),
    month: Number(record.birthday.month),
    day: Number(record.birthday.day)
  }
});

const encodeRecord = (record: MedicalRecordInput): Uint8Array => {
  return encoder.encode(JSON.stringify(normaliseRecord(record)));
};

export const generateMedicalDataNonce = (): Uint8Array => randomBytes(32);

export const computeMedicalRecordCommitment = (
  record: MedicalRecordInput,
  nonce: Uint8Array
): Uint8Array => {
  if (nonce.length !== 32) {
    throw new Error("Medical data nonce must be 32 bytes long.");
  }
  const payload = encodeRecord(record);
  const hash = createHash("sha256");
  hash.update(payload);
  hash.update(nonce);
  return new Uint8Array(hash.digest());
};
