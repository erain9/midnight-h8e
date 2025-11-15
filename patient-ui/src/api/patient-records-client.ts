import type { MedicalRecordInput } from '@midnight-ntwrk/h8s-contract';
import type { PatientRecordEntry } from '../state/patient-record-store';

const API_BASE = import.meta.env.VITE_PATIENT_RECORDS_API_BASE ?? '/api/patient-records';

type RemotePatientRecordPayload = {
  readonly patientId: string;
  readonly commitmentHex: string;
  readonly nonceHex: string;
  readonly updatedAt: string;
  readonly record: {
    readonly name: string;
    readonly birthday: {
      readonly year: string;
      readonly month: string;
      readonly day: string;
    };
  };
};

export type RemotePatientRecordResult =
  | { status: 'ok'; record: PatientRecordEntry }
  | { status: 'not_found' }
  | { status: 'unavailable'; message?: string };

type PersistPatientRecordPayload = {
  readonly patientIdHex: string;
  readonly commitmentHex: string;
  readonly nonceHex: string;
  readonly record: MedicalRecordInput;
};

const fromRemotePayload = (payload: RemotePatientRecordPayload): PatientRecordEntry => ({
  commitmentHex: payload.commitmentHex,
  nonceHex: payload.nonceHex,
  updatedAt: payload.updatedAt,
  record: {
    name: payload.record.name,
    birthday: {
      year: BigInt(payload.record.birthday.year),
      month: BigInt(payload.record.birthday.month),
      day: BigInt(payload.record.birthday.day),
    },
  },
});

const parseErrorBody = async (response: Response): Promise<{ error?: string } | undefined> => {
  try {
    return (await response.clone().json()) as { error?: string };
  } catch {
    return undefined;
  }
};

export const fetchRemotePatientRecord = async (patientIdHex: string): Promise<RemotePatientRecordResult> => {
  const sanitizedId = patientIdHex.toLowerCase();
  try {
    const response = await fetch(`${API_BASE}/${sanitizedId}`);
    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (response.status === 503) {
      const body = await parseErrorBody(response);
      return {
        status: 'unavailable',
        message: body?.error ?? 'Firebase patient record store is not configured.',
      };
    }
    if (!response.ok) {
      const body = await parseErrorBody(response);
      return {
        status: 'unavailable',
        message: body?.error ?? 'Unable to fetch patient record from Firebase.',
      };
    }
    const payload = (await response.json()) as RemotePatientRecordPayload;
    return { status: 'ok', record: fromRemotePayload(payload) };
  } catch (error) {
    return {
      status: 'unavailable',
      message: error instanceof Error ? error.message : String(error),
    };
  }
};

const toPersistedPayload = (input: PersistPatientRecordPayload) => ({
  patientId: input.patientIdHex.toLowerCase(),
  commitmentHex: input.commitmentHex.toLowerCase(),
  nonceHex: input.nonceHex.toLowerCase(),
  record: {
    name: input.record.name,
    birthday: {
      year: input.record.birthday.year.toString(),
      month: input.record.birthday.month.toString(),
      day: input.record.birthday.day.toString(),
    },
  },
});

export const persistRemotePatientRecord = async (
  payload: PersistPatientRecordPayload,
): Promise<RemotePatientRecordResult> => {
  try {
    const response = await fetch(API_BASE, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(toPersistedPayload(payload)),
    });
    if (response.status === 503) {
      const body = await parseErrorBody(response);
      return {
        status: 'unavailable',
        message: body?.error ?? 'Firebase patient record store is not configured.',
      };
    }
    if (!response.ok) {
      const body = await parseErrorBody(response);
      return {
        status: 'unavailable',
        message: body?.error ?? 'Unable to store patient record in Firebase.',
      };
    }
    const persisted = (await response.json()) as RemotePatientRecordPayload;
    return { status: 'ok', record: fromRemotePayload(persisted) };
  } catch (error) {
    return {
      status: 'unavailable',
      message: error instanceof Error ? error.message : String(error),
    };
  }
};

