import { bytesToHex, hexToBytes } from './hex';

const STORAGE_KEY = 'midnight-patient-ui::secret-key';

export const loadSecretKey = (): Uint8Array | undefined => {
  if (typeof window === 'undefined' || window.localStorage === undefined) {
    return undefined;
  }
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) {
      return undefined;
    }
    return hexToBytes(stored);
  } catch (error) {
    console.warn('Unable to load stored secret key', error);
    return undefined;
  }
};

export const persistSecretKey = (key: Uint8Array): void => {
  if (typeof window === 'undefined' || window.localStorage === undefined) {
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, bytesToHex(key));
  } catch (error) {
    const err = error as Error;
    if (err.name === 'QuotaExceededError' || err.message?.includes('quota')) {
      console.error('Browser storage quota exceeded. Please clear browser storage or use incognito mode.');
    } else {
      console.warn('Unable to persist secret key', error);
    }
  }
};

export const clearPersistedSecretKey = (): void => {
  if (typeof window === 'undefined' || window.localStorage === undefined) {
    return;
  }
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    console.warn('Unable to clear stored secret key', error);
  }
};
