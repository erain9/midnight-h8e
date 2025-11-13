const HEX_REGEX = /^[0-9a-fA-F]+$/;

export const bytesToHex = (bytes: Uint8Array): string =>
  Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');

export const hexToBytes = (hex: string): Uint8Array => {
  const normalized = hex.trim().toLowerCase().replace(/^0x/, '');
  if (normalized.length % 2 !== 0) {
    throw new Error('Hex string must have an even number of characters.');
  }
  if (!HEX_REGEX.test(normalized)) {
    throw new Error('Hex string contains invalid characters.');
  }
  const bytes = new Uint8Array(normalized.length / 2);
  for (let i = 0; i < normalized.length; i += 2) {
    bytes[i / 2] = parseInt(normalized.slice(i, i + 2), 16);
  }
  return bytes;
};

export const validateHexLength = (hex: string, expectedBytes: number): void => {
  const normalized = hex.trim().toLowerCase().replace(/^0x/, '');
  if (normalized.length !== expectedBytes * 2) {
    throw new Error(`Expected ${expectedBytes * 2} hex characters, got ${normalized.length}.`);
  }
};
