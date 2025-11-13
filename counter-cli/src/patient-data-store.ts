import path from 'node:path';
import { promises as fs } from 'node:fs';
import type { MedicalRecordInput } from '@midnight-ntwrk/counter-contract';
import { currentDir } from './config';
import { getPatientFirestore } from './firestore';

export type PatientRecordEntry = {
  patientId: string;
  commitmentHex: string;
  nonceHex: string;
  record: MedicalRecordInput;
  updatedAt: string;
};

type PersistedPatientRecordEntry = {
  patientId: string;
  commitmentHex: string;
  nonceHex: string;
  record: {
    name: string;
    birthday: {
      year: string;
      month: string;
      day: string;
    };
  };
  updatedAt: string;
};

const toPersistedEntry = (entry: PatientRecordEntry): PersistedPatientRecordEntry => ({
  patientId: entry.patientId,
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

const fromPersistedEntry = (entry: PersistedPatientRecordEntry): PatientRecordEntry => ({
  patientId: entry.patientId,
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

const COLLECTION = 'patientRecords';
const firestore = getPatientFirestore();

const defaultStorePath = process.env.PATIENT_DATA_STORE ?? path.resolve(currentDir, '..', 'patient-data-store.json');

if (!firestore && process.env.COUNTER_CLI_SUPPRESS_STORE_WARNING !== 'true') {
  console.warn(
    `[patient-data-store] FIREBASE_* env vars not set; storing plaintext data locally at ${defaultStorePath}`,
  );
}

const readStore = async (storePath: string): Promise<Record<string, PersistedPatientRecordEntry>> => {
  try {
    const raw = await fs.readFile(storePath, 'utf8');
    if (raw.trim() === '') {
      return {};
    }
    return JSON.parse(raw) as Record<string, PersistedPatientRecordEntry>;
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as NodeJS.ErrnoException).code === 'ENOENT'
    ) {
      return {};
    }
    throw error;
  }
};

const writeStore = async (storePath: string, store: Record<string, PersistedPatientRecordEntry>) => {
  await fs.mkdir(path.dirname(storePath), { recursive: true });
  await fs.writeFile(storePath, JSON.stringify(store, null, 2), 'utf8');
};

export const savePatientRecord = async (
  patientIdHex: string,
  entry: Omit<PatientRecordEntry, 'patientId' | 'updatedAt'>,
  storePath: string = defaultStorePath,
) => {
  const persisted = toPersistedEntry({
    patientId: patientIdHex,
    updatedAt: new Date().toISOString(),
    ...entry,
  });
  if (firestore) {
    await firestore.collection(COLLECTION).doc(patientIdHex).set(persisted, { merge: true });
    return;
  }
  const store = await readStore(storePath);
  store[patientIdHex] = persisted;
  await writeStore(storePath, store);
};

export const loadPatientRecord = async (
  patientIdHex: string,
  storePath: string = defaultStorePath,
): Promise<PatientRecordEntry | undefined> => {
  if (firestore) {
    const snapshot = await firestore.collection(COLLECTION).doc(patientIdHex).get();
    if (!snapshot.exists) {
      return undefined;
    }
    return fromPersistedEntry(snapshot.data() as PersistedPatientRecordEntry);
  }
  const store = await readStore(storePath);
  const persisted = store[patientIdHex];
  return persisted === undefined ? undefined : fromPersistedEntry(persisted);
};
