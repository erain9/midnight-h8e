import type { MedicalRecordInput } from '@midnight-ntwrk/counter-contract';

export interface PatientRecordEntry {
  readonly commitmentHex: string;
  readonly nonceHex: string;
  readonly record: MedicalRecordInput;
  readonly updatedAt: string;
}

interface StoredRecordEntry {
  readonly commitmentHex: string;
  readonly nonceHex: string;
  readonly record: {
    readonly name: string;
    readonly birthday: {
      readonly year: string;
      readonly month: string;
      readonly day: string;
    };
  };
  readonly updatedAt: string;
}

const STORAGE_KEY = 'midnight-patient-ui::records';

const readStore = (): Record<string, StoredRecordEntry> => {
  if (typeof window === 'undefined' || window.localStorage === undefined) {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {};
    }
    return JSON.parse(raw) as Record<string, StoredRecordEntry>;
  } catch (error) {
    console.warn('Unable to read patient record store', error);
    return {};
  }
};

const writeStore = (store: Record<string, StoredRecordEntry>): void => {
  if (typeof window === 'undefined' || window.localStorage === undefined) {
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch (error) {
    console.warn('Unable to persist patient record store', error);
  }
};

const toStoredRecord = (entry: PatientRecordEntry): StoredRecordEntry => ({
  commitmentHex: entry.commitmentHex,
  nonceHex: entry.nonceHex,
  updatedAt: entry.updatedAt,
  record: {
    name: entry.record.name,
    birthday: {
      year: entry.record.birthday.year.toString(),
      month: entry.record.birthday.month.toString(),
      day: entry.record.birthday.day.toString(),
    },
  },
});

const fromStoredRecord = (entry: StoredRecordEntry): PatientRecordEntry => ({
  commitmentHex: entry.commitmentHex,
  nonceHex: entry.nonceHex,
  updatedAt: entry.updatedAt,
  record: {
    name: entry.record.name,
    birthday: {
      year: BigInt(entry.record.birthday.year),
      month: BigInt(entry.record.birthday.month),
      day: BigInt(entry.record.birthday.day),
    },
  },
});

export const savePatientRecord = (patientIdHex: string, entry: Omit<PatientRecordEntry, 'updatedAt'>): void => {
  const store = readStore();
  const updatedEntry: PatientRecordEntry = {
    ...entry,
    updatedAt: new Date().toISOString(),
  };
  store[patientIdHex] = toStoredRecord(updatedEntry);
  writeStore(store);
};

export const loadPatientRecord = (patientIdHex: string): PatientRecordEntry | undefined => {
  const store = readStore();
  const stored = store[patientIdHex];
  return stored ? fromStoredRecord(stored) : undefined;
};

export const listPatientRecords = (): Array<{ patientIdHex: string; entry: PatientRecordEntry }> => {
  const store = readStore();
  return Object.entries(store).map(([patientIdHex, stored]) => ({
    patientIdHex,
    entry: fromStoredRecord(stored),
  }));
};
