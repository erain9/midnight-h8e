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

import { Buffer } from 'node:buffer';

const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const PATIENT_ID_PREFIX = 'pt1';
const GROUP_SIZE = 4;

const sanitizeInput = (input: string): string => input.replace(/[-\s]/g, '').toUpperCase();

const encodeCrockfordBase32 = (bytes: Uint8Array): string => {
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;

    while (bits >= 5) {
      bits -= 5;
      const index = (value >> bits) & 0b11111;
      output += CROCKFORD_ALPHABET[index];
    }
  }

  if (bits > 0) {
    const index = (value << (5 - bits)) & 0b11111;
    output += CROCKFORD_ALPHABET[index];
  }

  return output;
};

const decodeCrockfordBase32 = (input: string): Uint8Array => {
  let bits = 0;
  let value = 0;
  const output: number[] = [];

  for (const char of input) {
    const index = CROCKFORD_ALPHABET.indexOf(char);
    if (index === -1) {
      throw new Error(`Invalid character '${char}' in patient ID.`);
    }

    value = (value << 5) | index;
    bits += 5;

    if (bits >= 8) {
      bits -= 8;
      output.push((value >> bits) & 0xff);
    }
  }

  if (bits > 0 && (value & ((1 << bits) - 1)) !== 0) {
    throw new Error('Invalid remaining bits in patient ID.');
  }

  return Uint8Array.from(output);
};

const groupShareableId = (input: string): string =>
  input
    .match(new RegExp(`.{1,${GROUP_SIZE}}`, 'g'))
    ?.join('-') ?? input;

export const toShareablePatientId = (patientId: Uint8Array): string => {
  const encoded = encodeCrockfordBase32(patientId);
  const grouped = groupShareableId(encoded);
  return `${PATIENT_ID_PREFIX}-${grouped}`;
};

export const isShareablePatientId = (value: string): boolean =>
  value.trim().toLowerCase().startsWith(`${PATIENT_ID_PREFIX}-`);

export const fromShareablePatientId = (value: string): Uint8Array => {
  const trimmed = value.trim().toLowerCase();
  if (!trimmed.startsWith(`${PATIENT_ID_PREFIX}-`)) {
    throw new Error('Patient ID must start with "pt1-".');
  }
  const withoutPrefix = trimmed.slice(`${PATIENT_ID_PREFIX}-`.length).toUpperCase();
  const sanitized = sanitizeInput(withoutPrefix);
  const decoded = decodeCrockfordBase32(sanitized);
  if (decoded.length !== 32) {
    throw new Error(`Patient ID must decode to 32 bytes but decoded to ${decoded.length}.`);
  }
  return decoded;
};

export const deriveShareablePatientId = (patientId: Uint8Array): { shareable: string; hex: string } => {
  return {
    shareable: toShareablePatientId(patientId),
    hex: Buffer.from(patientId).toString('hex'),
  };
};
