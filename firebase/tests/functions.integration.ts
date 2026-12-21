import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { initializeApp, deleteApp, type FirebaseApp } from 'firebase/app';
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  connectFirestoreEmulator,
  doc,
  getDocFromServer,
  getFirestore as clienteFirestore,
} from 'firebase/firestore';
import { getAuth as adminAuth } from 'firebase-admin/auth';
import { initializeApp as adminApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { REGIAO } from '@fono/shared';

const projeto = 'demo-fono';
const admin = adminApp(
  { projectId: projeto, storageBucket: `${projeto}.appspot.com` },
  'functions-test',
);
const db = getFirestore(admin);
const bucket = getStorage(admin).bucket();
const apps: FirebaseApp[] = [];
let servidor: Server | undefined;

async function criarConta(metodo: 'email' | 'google' = 'email') {
  const id = randomUUID();
  const app = initializeApp({ projectId: projeto, apiKey: 'demo-fono' }, id);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099');
  const email = `${id}@exemplo.test`;
  const { user } =
    metodo === 'google'
      ? await signInWithCredential(
          auth,
          GoogleAuthProvider.credential(
            JSON.stringify({ sub: id, email, email_verified: true, name: 'Conta Google de teste' }),
          ),
        )
      : await createUserWithEmailAndPassword(auth, email, 'seis-123');
  const functions = getFunctions(app, REGIAO);
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
  return { user, functions, auth, email, app };
}

beforeAll(async () => {
  // Se a API real está ativa, o mesmo teste atravessa o motor de regras Python.
  try {
    if ((await fetch('http://127.0.0.1:8090/health')).ok) return;
  } catch {
    /* O CI das Functions usa uma resposta controlada. */
  }
  servidor = createServer((req, res) => {
    if (
      req.method !== 'POST' ||
      req.url !== '/analisar-transcricao' ||
      !req.headers.authorization?.startsWith('Bearer ')
    ) {
      res.writeHead(401).end();
      return;
    }
    req.resume();
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        produzida: {
          normalizada: 'ˈta.Ro',
          segmentos: [{ simbolo: 't', posicao: 'onset_inicial' }],
        },
        ocorrencias: [
          {
            processoCodigo: 'frontalizacao_velares',
            posicao: 'onset_inicial',
            fonemaEsperado: 'k',
            fonemaProduzido: 't',
            origem: 'sistema',
          },
        ],
        possibilidades: { frontalizacao_velares: 1 },
      }),
    );
  });
  await new Promise<void>((resolve, reject) => {
    servidor?.once('error', reject).listen(8090, '127.0.0.1', resolve);
  });
});

afterAll(async () => {
  await Promise.all(apps.map((app) => deleteApp(app)));
  if (servidor)
    await new Promise<void>((resolve) => {
      servidor?.close(() => {
        resolve();
      });
    });
});

describe('etapa 3 no Emulator Suite', () => {
  it('troca A → B → A no mesmo cliente sem transferir o acesso ao paciente', async () => {
    const a = await criarConta();
    const b = await criarConta();
    const cliente = clienteFirestore(a.app);
    connectFirestoreEmulator(cliente, '127.0.0.1', 8080);
    const paciente = db.collection('pacientes').doc();
    await paciente.set({
      profissionalId: a.user.uid,
      apelido: 'Sintético',
      criadoEm: Timestamp.now(),
    });
    const ler = () => getDocFromServer(doc(cliente, paciente.path));
    expect((await ler()).exists()).toBe(true);
    await signOut(a.auth);
    await expect(ler()).rejects.toMatchObject({ code: 'permission-denied' });
    await signInWithEmailAndPassword(a.auth, b.email, 'seis-123');
    await expect(ler()).rejects.toMatchObject({ code: 'permission-denied' });
    await signOut(a.auth);
    await signInWithEmailAndPassword(a.auth, a.email, 'seis-123');
    expect((await ler()).exists()).toBe(true);
  });

  it('nega exportação e exclusão com sessão de uma conta desativada', async () => {
    const { user, functions } = await criarConta();
    const paciente = db.collection('pacientes').doc();
    await paciente.set({ profissionalId: user.uid, apelido: 'Teste', criadoEm: Timestamp.now() });
    await adminAuth(admin).updateUser(user.uid, { disabled: true });
    for (const nome of ['exportarPaciente', 'excluirPaciente']) {
      await expect(
        httpsCallable(functions, nome)({ pacienteId: paciente.id }),
      ).rejects.toMatchObject({
        code: 'functions/permission-denied',
      });
    }
    expect((await paciente.get()).exists).toBe(true);
  });

  it('provisiona a conta, valida o dono, consolida a revisão e exclui os dados com mídias', async () => {
    const { user, functions } = await criarConta();
    expect((await user.getIdTokenResult()).claims.role).toBe('profissional');
    expect((await db.doc(`profissionais/${user.uid}`).get()).exists).toBe(true);
    const outro = await criarConta('google');
    const tokenGoogle = await outro.user.getIdTokenResult();
    expect(tokenGoogle.signInProvider).toBe('google.com');
    expect(tokenGoogle.claims.role).toBe('profissional');
    expect((await db.doc(`profissionais/${outro.user.uid}`).get()).get('nome')).toBe(
      'Conta Google de teste',
    );
    const uid = user.uid;
    const paciente = db.collection('pacientes').doc();
    const avaliacao = db.collection('avaliacoes').doc();
    const teste = db.collection('testes').doc();
    const termo = paciente.collection('consentimentos').doc('termo');
    const resposta = avaliacao.collection('respostas').doc('carro');
    const path = `audios/${uid}/${avaliacao.id}/carro.wav`;
    const termoPath = `consentimentos/${uid}/${paciente.id}/termo.pdf`;
    const t = Timestamp.now();
    await Promise.all([
      paciente.set({ profissionalId: uid, apelido: 'Exemplo', criadoEm: t }),
      termo.set({ profissionalId: uid, aceitoEm: t, arquivoPath: termoPath }),
      teste.collection('itens').doc('carro').set({
        ordem: 1,
        palavra: 'carro',
        transcricaoEsperada: 'ˈka.Ro',
        imagemPath: 'teste.png',
        estruturasAvaliadas: [],
      }),
      teste.collection('itens').doc('sapo').set({
        ordem: 2,
        palavra: 'sapo',
        transcricaoEsperada: 'ˈsa.po',
        imagemPath: 'teste.png',
        estruturasAvaliadas: [],
      }),
      avaliacao.set({
        profissionalId: uid,
        pacienteId: paciente.id,
        testeId: teste.id,
        consentimentoId: termo.id,
        idadeNaAvaliacaoMeses: 73,
        status: 'em_revisao',
        aplicadaEm: t,
        resumo: null,
      }),
      resposta.set({
        profissionalId: uid,
        audioPath: path,
        pulado: false,
        anotacaoFono: null,
        transcricaoSugerida: null,
        confianca: null,
        transcricaoFinal: null,
        revisado: false,
        analiseStatus: 'pendente',
        ocorrencias: [],
        atualizadoEm: t,
      }),
      avaliacao.collection('respostas').doc('sapo').set({
        profissionalId: uid,
        audioPath: null,
        pulado: true,
        anotacaoFono: null,
        transcricaoSugerida: null,
        confianca: null,
        transcricaoFinal: null,
        revisado: false,
        analiseStatus: 'pendente',
        ocorrencias: [],
        atualizadoEm: t,
      }),
      bucket.file(path).save(Buffer.alloc(80), { resumable: false }),
      bucket.file(termoPath).save(Buffer.from('%PDF'), { resumable: false }),
    ]);
    const payload = { pacienteId: paciente.id };
    await expect(httpsCallable(outro.functions, 'exportarPaciente')(payload)).rejects.toMatchObject(
      { code: 'functions/permission-denied' },
    );
    await expect(httpsCallable(outro.functions, 'excluirPaciente')(payload)).rejects.toMatchObject({
      code: 'functions/permission-denied',
    });
    await expect(
      httpsCallable(functions, 'concluirAvaliacao')({ avaliacaoId: avaliacao.id }),
    ).rejects.toMatchObject({ code: 'functions/failed-precondition' });
    const revisao = {
      avaliacaoId: avaliacao.id,
      itemId: 'carro',
      transcricao: 'ˈta.Ro',
      confirmar: false,
    };
    await httpsCallable(functions, 'revisarResposta')(revisao);
    expect((await resposta.get()).get('revisado')).toBe(false);
    await httpsCallable(functions, 'revisarResposta')({ ...revisao, confirmar: true });
    await expect
      .poll(
        async (): Promise<unknown> => (await avaliacao.get()).get('resumo.itensPulados') as unknown,
        { timeout: 16_000 },
      )
      .toBe(1);
    await httpsCallable(functions, 'concluirAvaliacao')({ avaliacaoId: avaliacao.id });
    const final = await avaliacao.get();
    expect(final.get('status')).toBe('concluida');
    expect(final.get('resumo')).toMatchObject({
      totalItens: 2,
      itensRespondidos: 1,
      itensPulados: 1,
      processos: expect.arrayContaining([
        expect.objectContaining({
          processoCodigo: 'frontalizacao_velares',
          ocorrencias: 1,
          possibilidades: 1,
          produtividade: 100,
        }),
      ]) as unknown,
      inventario: { onset_inicial: ['t'] },
    });
    await expect(httpsCallable(functions, 'exportarPaciente')(payload)).resolves.toMatchObject({
      data: { paciente: { id: paciente.id } },
    });
    const bloco = avaliacao.collection('audios').doc('carro').collection('blocos').doc('0');
    await bloco.set({ dados: 'UklGRg==', total: 1 });
    await httpsCallable(functions, 'excluirPaciente')(payload);
    expect((await bloco.get()).exists).toBe(false);
    expect((await paciente.get()).exists).toBe(false);
    expect((await avaliacao.get()).exists).toBe(false);
    expect((await termo.get()).exists).toBe(false);
    expect((await resposta.get()).exists).toBe(false);
    expect((await avaliacao.collection('resultados').get()).empty).toBe(true);
    expect(await bucket.file(path).exists()).toEqual([false]);
    expect(await bucket.file(termoPath).exists()).toEqual([false]);
  });
});
