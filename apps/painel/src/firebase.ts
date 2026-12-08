import { criarConversorBase, REGIAO, type ComId } from '@fono/shared';
import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  getFirestore,
  type FirestoreDataConverter,
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions } from 'firebase/functions';
import { connectStorageEmulator, getStorage } from 'firebase/storage';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import type { z } from 'zod';

const env = import.meta.env;
const useEmulator = env.VITE_FIREBASE_EMULATOR !== 'false';
const app = initializeApp(
  useEmulator
    ? {
        projectId: 'demo-fono',
        apiKey: 'demo-fono',
        authDomain: 'demo-fono.firebaseapp.com',
        storageBucket: 'demo-fono.appspot.com',
        appId: 'demo-fono-web',
      }
    : {
        apiKey: env.VITE_FIREBASE_API_KEY,
        projectId: env.VITE_FIREBASE_PROJECT_ID,
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
        appId: env.VITE_FIREBASE_APP_ID,
        storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
      },
);
if (!useEmulator) {
  if (!env.VITE_APP_CHECK_SITE_KEY) throw new Error('Configure a chave pública do App Check.');
  initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(env.VITE_APP_CHECK_SITE_KEY),
    isTokenAutoRefreshEnabled: true,
  });
}

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export const functions = getFunctions(app, REGIAO);
if (useEmulator) {
  const host = env.VITE_FIREBASE_EMULATOR_HOST || '127.0.0.1';
  connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, host, 8080);
  connectStorageEmulator(storage, host, 9199);
  connectFunctionsEmulator(functions, host, 5001);
}

export function converter<S extends z.ZodType<Record<string, unknown>>>(
  schema: S,
): FirestoreDataConverter<ComId<z.output<S>>> {
  const base = criarConversorBase(schema);
  return {
    toFirestore: (valor) => base.paraFirestore(valor),
    fromFirestore: (snapshot) =>
      base.deFirestore(
        snapshot.ref.path,
        snapshot.id,
        snapshot.data({ serverTimestamps: 'estimate' }),
      ),
  };
}
