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

import type { MedicalRecordInput, BirthdayInput } from '@midnight-ntwrk/counter-contract';

type FHIRName = {
  use?: string;
  family?: string;
  given?: string[];
  text?: string;
};

type FHIRPatient = {
  resourceType: string;
  name?: FHIRName[];
  birthDate?: string;
};

/**
 * Extracts the patient name from FHIR Patient resource.
 * Prefers "official" name, falls back to first available name.
 */
const extractName = (fhirPatient: FHIRPatient): string => {
  if (!fhirPatient.name || fhirPatient.name.length === 0) {
    throw new Error('FHIR Patient resource must contain at least one name entry.');
  }

  // Prefer official name
  const officialName = fhirPatient.name.find((n) => n.use === 'official');
  const nameToUse = officialName ?? fhirPatient.name[0];

  // Try to construct name from family and given
  const parts: string[] = [];
  if (nameToUse.given && nameToUse.given.length > 0) {
    parts.push(...nameToUse.given);
  }
  if (nameToUse.family) {
    parts.push(nameToUse.family);
  }

  if (parts.length > 0) {
    return parts.join(' ');
  }

  // Fall back to text field if available
  if (nameToUse.text) {
    return nameToUse.text;
  }

  throw new Error('Could not extract patient name from FHIR resource. Name must have family, given, or text field.');
};

/**
 * Parses FHIR birthDate string (YYYY-MM-DD format) into BirthdayInput.
 * Handles partial dates (YYYY-MM or YYYY) by using defaults.
 */
const parseBirthDate = (birthDate: string): BirthdayInput => {
  if (!birthDate || birthDate.trim() === '') {
    throw new Error('FHIR Patient resource must contain a birthDate field.');
  }

  // Remove time component if present (e.g., "1974-12-25T14:35:45-05:00" -> "1974-12-25")
  const dateOnly = birthDate.split('T')[0].trim();
  const parts = dateOnly.split('-');

  if (parts.length < 1 || parts[0].length !== 4) {
    throw new Error(`Invalid birthDate format: ${birthDate}. Expected YYYY-MM-DD format.`);
  }

  const year = BigInt(parseInt(parts[0], 10));
  if (year < 1900n || year > 2200n) {
    throw new Error(`Birth year ${year.toString()} is out of valid range (1900-2200).`);
  }

  // Default to January 1st if month/day not provided
  const month = parts.length >= 2 ? BigInt(parseInt(parts[1], 10)) : 1n;
  const day = parts.length >= 3 ? BigInt(parseInt(parts[2], 10)) : 1n;

  if (month < 1n || month > 12n) {
    throw new Error(`Birth month ${month.toString()} is out of valid range (1-12).`);
  }
  if (day < 1n || day > 31n) {
    throw new Error(`Birth day ${day.toString()} is out of valid range (1-31).`);
  }

  return { year, month, day };
};

/**
 * Parses a FHIR Patient JSON resource and extracts name and birthDate
 * to create a MedicalRecordInput.
 */
export const parseFHIRPatient = (jsonContent: string): MedicalRecordInput => {
  let fhirPatient: FHIRPatient;
  try {
    fhirPatient = JSON.parse(jsonContent) as FHIRPatient;
  } catch (error) {
    throw new Error(`Invalid JSON format: ${error instanceof Error ? error.message : String(error)}`);
  }

  if (fhirPatient.resourceType !== 'Patient') {
    throw new Error(`Expected resourceType to be "Patient", but got "${fhirPatient.resourceType}".`);
  }

  const name = extractName(fhirPatient);
  const birthday = fhirPatient.birthDate ? parseBirthDate(fhirPatient.birthDate) : null;

  if (!birthday) {
    throw new Error('FHIR Patient resource must contain a birthDate field.');
  }

  return { name, birthday };
};
