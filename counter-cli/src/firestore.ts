// This file is part of midnightntwrk/example-counter.
// Copyright (C) 2025 Midnight Foundation
// SPDX-License-Identifier: Apache-2.0

import 'dotenv/config';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

let cachedFirestore: Firestore | null = null;

const buildCredentials = () => {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (!projectId || !clientEmail || !privateKey) {
    return null;
  }
  return { projectId, clientEmail, privateKey };
};

export const getPatientFirestore = (): Firestore | null => {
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
