import { getApp } from '@react-native-firebase/app';
import {
  initializeAppCheck,
  ReactNativeFirebaseAppCheckProvider,
} from '@react-native-firebase/app-check';
import { connectAuthEmulator, getAuth } from '@react-native-firebase/auth';
import { connectFirestoreEmulator, getFirestore } from '@react-native-firebase/firestore';
import { connectStorageEmulator, getStorage } from '@react-native-firebase/storage';
import { criarConversorBase, type ComId } from '@fono/shared';
import Constants from 'expo-constants';
import type { FirestoreDataConverter } from '@react-native-firebase/firestore';
import type { z } from 'zod';

const app = getApp();
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export const emulador = app.options.projectId === 'demo-fono';
const idClienteGoogle: unknown = Constants.expoConfig?.extra?.googleWebClientId;
export const googleWebClientId = typeof idClienteGoogle === 'string' ? idClienteGoogle : undefined;
const host = (process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST as string | undefined) || '10.0.2.2';

export const pronto = Promise.resolve().then(() => {
  if (emulador) {
    connectAuthEmulator(auth, `http://${host}:9099`);
    connectFirestoreEmulator(db, host, 8080);
    connectStorageEmulator(storage, host, 9199);
    return;
  }
  const provider = new ReactNativeFirebaseAppCheckProvider();
  provider.configure({ android: { provider: 'playIntegrity' } });
  initializeAppCheck(app, { provider, isTokenAutoRefreshEnabled: true });
});

export function converter<S extends z.ZodType<Record<string, unknown>>>(
  schema: S,
): FirestoreDataConverter<ComId<z.output<S>>> {
  const base = criarConversorBase(schema);
  return {
    toFirestore: (valor) => base.paraFirestore(valor),
    fromFirestore: (snap) =>
      base.deFirestore(snap.ref.path, snap.id, snap.data({ serverTimestamps: 'estimate' })),
  };
}
