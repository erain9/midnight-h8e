import { sha256 } from '@noble/hashes/sha256';
import type { MedicalRecordInput } from '@midnight-ntwrk/counter-contract';

const encoder = new TextEncoder();

const normaliseRecord = (record: MedicalRecordInput) => ({
  name: record.name,
  birthday: {
    year: Number(record.birthday.year),
    month: Number(record.birthday.month),
    day: Number(record.birthday.day),
  },
});

export const generateMedicalDataNonce = (): Uint8Array => {
  const nonce = new Uint8Array(32);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(nonce);
  } else {
    for (let index = 0; index < nonce.length; index += 1) {
      nonce[index] = Math.floor(Math.random() * 256);
    }
  }
  return nonce;
};

export const computeMedicalRecordCommitment = (record: MedicalRecordInput, nonce: Uint8Array): Uint8Array => {
  if (nonce.length !== 32) {
    throw new Error('Medical data nonce must be 32 bytes long.');
  }

  const payload = encoder.encode(JSON.stringify(normaliseRecord(record)));
  const combined = new Uint8Array(payload.length + nonce.length);
  combined.set(payload);
  combined.set(nonce, payload.length);

  return Uint8Array.from(sha256(combined));
};


