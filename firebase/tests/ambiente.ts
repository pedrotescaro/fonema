import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';

/** Mesmo projeto dos emuladores iniciados por `firebase emulators:exec` (singleProjectMode). */
export const PROJETO = process.env.GCLOUD_PROJECT ?? 'demo-fono';

const ler = (arquivo: string) =>
  readFileSync(fileURLToPath(new URL(`../${arquivo}`, import.meta.url)), 'utf8');

export function criarAmbiente(): Promise<RulesTestEnvironment> {
  return initializeTestEnvironment({
    projectId: PROJETO,
    firestore: { rules: ler('firestore.rules') },
    storage: { rules: ler('storage.rules') },
  });
}

/** Usuários dos testes e seus custom claims. */
export const FONO1 = { uid: 'fono1', claims: { role: 'profissional' } } as const;
export const FONO2 = { uid: 'fono2', claims: { role: 'profissional' } } as const;
export const ADMIN = { uid: 'admin1', claims: { role: 'admin' } } as const;
/** Autenticado, mas a Cloud Function ainda não definiu o papel. */
export const SEM_PAPEL = { uid: 'novato', claims: {} } as const;
