import {
  assertFails,
  assertSucceeds,
  type RulesTestContext,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteObject, getBytes, ref, uploadBytes, type FirebaseStorage } from 'firebase/storage';
import { doc, setDoc, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

import { ADMIN, FONO1, FONO2, criarAmbiente } from './ambiente.js';

let ambiente: RulesTestEnvironment;

const st = (ctx: RulesTestContext) => ctx.storage() as unknown as FirebaseStorage;
const comoFono1 = () => st(ambiente.authenticatedContext(FONO1.uid, FONO1.claims));
const comoFono2 = () => st(ambiente.authenticatedContext(FONO2.uid, FONO2.claims));
const comoAdmin = () => st(ambiente.authenticatedContext(ADMIN.uid, ADMIN.claims));
const anonimo = () => st(ambiente.unauthenticatedContext());

/** WAV mínimo: cabeçalho de 44 bytes + algumas amostras. */
const WAV = new Uint8Array(1044);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const wav = { contentType: 'audio/wav' };
const png = { contentType: 'image/png' };

const AUDIO_FONO1 = `audios/${FONO1.uid}/a1/i1.wav`;

beforeAll(async () => {
  ambiente = await criarAmbiente();
});

afterAll(async () => {
  await ambiente.cleanup();
});

beforeEach(async () => {
  await ambiente.clearStorage();
  await ambiente.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore() as unknown as Firestore;
    await setDoc(doc(db, 'pacientes/p1'), { profissionalId: FONO1.uid });
    await setDoc(doc(db, 'avaliacoes/a1'), {
      profissionalId: FONO1.uid,
      pacienteId: 'p1',
      status: 'em_andamento',
    });
    await uploadBytes(ref(st(ctx), AUDIO_FONO1), WAV, wav);
    await uploadBytes(ref(st(ctx), 'testes/t1/i1.png'), PNG, png);
  });
});

describe('áudios', () => {
  it('dono envia e lê o próprio áudio', async () => {
    await assertSucceeds(uploadBytes(ref(comoFono1(), `audios/${FONO1.uid}/a1/i2.wav`), WAV, wav));
    await assertSucceeds(getBytes(ref(comoFono1(), AUDIO_FONO1)));
  });

  it('nega papel revogado e arquivo sem vínculo com o titular', async () => {
    const conta = st(ambiente.authenticatedContext(FONO1.uid, { role: 'revogado' }));
    await assertFails(getBytes(ref(conta, AUDIO_FONO1)));
    await ambiente.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, 'avaliacoes/a1'), {
        profissionalId: FONO2.uid,
        pacienteId: 'p2',
      });
    });
    await assertFails(getBytes(ref(comoFono1(), AUDIO_FONO1)));
  });

  it('regravar substitui o arquivo', async () => {
    await assertSucceeds(uploadBytes(ref(comoFono1(), AUDIO_FONO1), WAV, wav));
  });

  it('outro fono NÃO lê nem envia áudio no espaço de outro', async () => {
    await assertFails(getBytes(ref(comoFono2(), AUDIO_FONO1)));
    await assertFails(uploadBytes(ref(comoFono2(), `audios/${FONO1.uid}/a1/i3.wav`), WAV, wav));
    await assertFails(getBytes(ref(anonimo(), AUDIO_FONO1)));
  });

  it('admin também não lê áudio de outro profissional', async () => {
    await assertFails(getBytes(ref(comoAdmin(), AUDIO_FONO1)));
  });

  it('aceita só WAV', async () => {
    await assertFails(
      uploadBytes(ref(comoFono1(), `audios/${FONO1.uid}/a1/i2.mp3`), WAV, {
        contentType: 'audio/mpeg',
      }),
    );
    await assertFails(
      uploadBytes(ref(comoFono1(), `audios/${FONO1.uid}/a1/i2.wav`), WAV, {
        contentType: 'text/plain',
      }),
    );
    await assertFails(
      uploadBytes(ref(comoFono1(), `audios/${FONO1.uid}/a1/i2.wav`), new Uint8Array(10), wav),
    );
  });

  it('cliente não apaga áudio', async () => {
    await assertFails(deleteObject(ref(comoFono1(), AUDIO_FONO1)));
  });
});

describe('termos de consentimento', () => {
  const termo = `consentimentos/${FONO1.uid}/p1/c1.pdf`;
  const pdf = { contentType: 'application/pdf' };

  it('dono envia e lê; outro não', async () => {
    await assertSucceeds(uploadBytes(ref(comoFono1(), termo), PNG, pdf));
    await assertSucceeds(getBytes(ref(comoFono1(), termo)));
    await assertFails(getBytes(ref(comoFono2(), termo)));
    await assertFails(
      uploadBytes(ref(comoFono2(), `consentimentos/${FONO1.uid}/p1/c2.pdf`), PNG, pdf),
    );
  });
});

describe('imagens dos testes', () => {
  it('profissional lê, mas não envia', async () => {
    await assertSucceeds(getBytes(ref(comoFono1(), 'testes/t1/i1.png')));
    await assertFails(uploadBytes(ref(comoFono1(), 'testes/t1/i2.png'), PNG, png));
    await assertFails(getBytes(ref(anonimo(), 'testes/t1/i1.png')));
  });

  it('admin envia e remove imagens', async () => {
    await assertSucceeds(uploadBytes(ref(comoAdmin(), 'testes/t1/i2.png'), PNG, png));
    await assertSucceeds(deleteObject(ref(comoAdmin(), 'testes/t1/i2.png')));
  });

  it('caminhos fora da estrutura são negados', async () => {
    await assertFails(uploadBytes(ref(comoAdmin(), 'qualquer/coisa.png'), PNG, png));
  });
});
