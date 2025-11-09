import {
  CompactTypeBytes,
  CompactTypeVector,
  persistentHash
} from "@midnight-ntwrk/compact-runtime";

const encoder = new TextEncoder();

const identityDomain: Uint8Array = (() => {
  const encoded = encoder.encode("midnight:playground:patient:v1");
  const padded = new Uint8Array(32);
  padded.set(encoded.subarray(0, 32));
  return padded;
})();

const bytes32Descriptor = new CompactTypeBytes(32);
const identityDescriptor = new CompactTypeVector<Uint8Array>(
  2,
  bytes32Descriptor
);

export const derivePatientId = (secretKey: Uint8Array): Uint8Array => {
  if (secretKey.length !== 32) {
    throw new Error("Secret key must contain exactly 32 bytes.");
  }
  return persistentHash(identityDescriptor, [identityDomain, secretKey]);
};
