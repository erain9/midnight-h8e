import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const COLLECTION_NAME = 'patientRecords';

const loadedEnvFiles = new Set();

const envSearchPaths = [
  path.resolve(process.cwd(), '.env.local'),
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../.env.local'),
  path.resolve(process.cwd(), '../.env'),
  path.resolve(process.cwd(), '../h8s-cli/.env'),
];

const ensureEnvLoaded = () => {
  for (const envPath of envSearchPaths) {
    if (!loadedEnvFiles.has(envPath) && fs.existsSync(envPath)) {
      dotenv.config({ path: envPath, override: false });
      loadedEnvFiles.add(envPath);
    }
  }
};

ensureEnvLoaded();

let cachedFirestore = null;

const buildCredentials = () => {
  ensureEnvLoaded();
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (!projectId || !clientEmail || !privateKey) {
    return null;
  }
  return { projectId, clientEmail, privateKey };
};

export const hasFirebasePatientStore = () => buildCredentials() !== null;

export const getPatientFirestore = () => {
  if (cachedFirestore) {
    return cachedFirestore;
  }
  const credentials = buildCredentials();
  if (!credentials) {
    return null;
  }
  const app =
    getApps().length > 0
      ? getApps()[0]
      : initializeApp({
          credential: cert(credentials),
        });
  cachedFirestore = getFirestore(app);
  return cachedFirestore;
};

/**
 * Returns:
 *   - Persisted entry object when a record exists
 *   - undefined when the record was not found
 *   - null when Firebase credentials are missing
 */
export const fetchPersistedPatientRecord = async (patientIdHex) => {
  const firestore = getPatientFirestore();
  if (!firestore) {
    return null;
  }
  const docRef = firestore.collection(COLLECTION_NAME).doc(patientIdHex);
  const snapshot = await docRef.get();
  if (!snapshot.exists) {
    return undefined;
  }
  return snapshot.data();
};

export const savePersistedPatientRecord = async (patientIdHex, entry) => {
  const firestore = getPatientFirestore();
  if (!firestore) {
    return null;
  }
  await firestore.collection(COLLECTION_NAME).doc(patientIdHex).set(entry, { merge: true });
  return entry;
};

