import {
  REGIAO,
  avaliacaoSchema,
  configNormasIdadeSchema,
  idSchema,
  itemTesteSchema,
  respostaSchema,
  roleSchema,
  transcricaoSchema,
} from '@fono/shared';
import { getAuth } from 'firebase-admin/auth';
import { initializeApp } from 'firebase-admin/app';
import {
  getFirestore,
  Timestamp,
  FieldValue,
  type DocumentReference,
  type Transaction,
} from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { defineString } from 'firebase-functions/params';
import { setGlobalOptions } from 'firebase-functions/v2';
import { onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { beforeUserCreated } from 'firebase-functions/v2/identity';
import { z } from 'zod';
import { analiseSchema, calcularResumo } from './resumo.js';

initializeApp();
setGlobalOptions({ region: REGIAO, maxInstances: 10 });
const db = getFirestore();
const local = process.env.FUNCTIONS_EMULATOR === 'true';
const callOptions = { enforceAppCheck: !local };
const analiseUrl = defineString('ANALISE_URL', { default: 'http://127.0.0.1:8090' });

const pacienteIdSchema = z.object({ pacienteId: idSchema });
const avaliacaoIdSchema = z.object({ avaliacaoId: idSchema });
const revisaoSchema = avaliacaoIdSchema.extend({
  itemId: idSchema,
  transcricao: transcricaoSchema,
  confirmar: z.boolean(),
});

function validar<S extends z.ZodType>(schema: S, dados: unknown): z.output<S> {
  const resultado = schema.safeParse(dados);
  if (!resultado.success) throw new HttpsError('invalid-argument', 'Confira os dados informados.');
  return resultado.data;
}

async function profissional(request: CallableRequest<unknown>) {
  const auth = request.auth;
  if (!auth) throw new HttpsError('unauthenticated', 'Entre para continuar.');
  if (!roleSchema.safeParse(auth.token.role).success)
    throw new HttpsError('permission-denied', 'A conta precisa de acesso profissional.');
  const token = request.rawRequest.get('authorization')?.match(/^Bearer (\S+)$/iu)?.[1];
  if (!token) negar();
  try {
    const atual = await getAuth().verifyIdToken(token, true);
    if (atual.uid !== auth.uid) negar();
  } catch {
    negar();
  }
  return auth.uid;
}

function negar(): never {
  throw new HttpsError('permission-denied', 'Registro indisponível para esta conta.');
}

function bucket() {
  return getStorage().bucket();
}

export const criarProfissional = beforeUserCreated(async ({ data }) => {
  if (!data?.email || !data.uid)
    throw new HttpsError('invalid-argument', 'Use uma conta com endereço de e-mail.');
  const ref = db.collection('profissionais').doc(data.uid);
  await db.runTransaction(async (tx) => {
    if ((await tx.get(ref)).exists) return;
    tx.create(ref, {
      nome: data.displayName?.trim().slice(0, 120) || 'Profissional',
      registroCrfa: '',
      criadoEm: FieldValue.serverTimestamp(),
    });
  });
  return { customClaims: { role: 'profissional' } };
});

async function dadosResumo(tx: Transaction, ref: DocumentReference, dono?: string) {
  const snap = await tx.get(ref);
  if (!snap.exists) {
    if (dono) negar();
    return;
  }
  const avaliacao = avaliacaoSchema.parse(snap.data());
  if (dono && avaliacao.profissionalId !== dono) negar();
  const [paciente, exclusao] = await Promise.all([
    tx.get(db.collection('pacientes').doc(avaliacao.pacienteId)),
    tx.get(db.collection('exclusoesPacientes').doc(avaliacao.pacienteId)),
  ]);
  if (!paciente.exists || exclusao.exists) {
    if (dono) negar();
    return;
  }
  const [itens, respostas, resultados, config] = await Promise.all([
    tx.get(db.collection('testes').doc(avaliacao.testeId).collection('itens')),
    tx.get(ref.collection('respostas')),
    tx.get(ref.collection('resultados')),
    tx.get(db.doc('config/normasIdade')),
  ]);
  const ids = avaliacao.itensSelecionados ?? itens.docs.map((item) => item.id);
  const respostasPorId = new Map(respostas.docs.map((r) => [r.id, respostaSchema.parse(r.data())]));
  const analisesPorId = new Map(resultados.docs.map((r) => [r.id, analiseSchema.parse(r.data())]));
  const normas = configNormasIdadeSchema.safeParse(config.data());
  return {
    avaliacao,
    ids,
    respostas: respostasPorId,
    analises: analisesPorId,
    resumo: calcularResumo(
      avaliacao,
      ids,
      respostasPorId,
      analisesPorId,
      normas.data,
      Timestamp.now(),
    ),
  };
}

export const recalcularAoRevisar = onDocumentUpdated(
  { document: 'avaliacoes/{avaliacaoId}/respostas/{itemId}', retry: true },
  async ({ data }) => {
    if (!data || (!data.before.get('revisado') && !data.after.get('revisado'))) return;
    const ref = data.after.ref.parent.parent;
    if (!ref) return;
    await db.runTransaction(async (tx) => {
      const dados = await dadosResumo(tx, ref);
      if (dados && dados.avaliacao.status !== 'concluida') tx.update(ref, { resumo: dados.resumo });
    });
  },
);

export const recalcularAoReceberAplicacao = onDocumentUpdated(
  { document: 'avaliacoes/{avaliacaoId}', retry: true },
  async ({ data }) => {
    if (
      !data ||
      data.before.get('status') === data.after.get('status') ||
      data.after.get('status') !== 'em_revisao'
    )
      return;
    const ref = data.after.ref;
    await db.runTransaction(async (tx) => {
      const dados = await dadosResumo(tx, ref);
      if (dados?.avaliacao.status === 'em_revisao') tx.update(ref, { resumo: dados.resumo });
    });
  },
);

export const revisarResposta = onCall(callOptions, async (request) => {
  const uid = await profissional(request);
  const { avaliacaoId, itemId, transcricao, confirmar } = validar(revisaoSchema, request.data);
  const ref = db.collection('avaliacoes').doc(avaliacaoId);
  const snap = await ref.get();
  if (!snap.exists || snap.get('profissionalId') !== uid) negar();
  const avaliacao = avaliacaoSchema.parse(snap.data());
  if (avaliacao.status !== 'em_revisao')
    throw new HttpsError('failed-precondition', 'A aplicação precisa estar pronta para revisão.');
  const resposta = ref.collection('respostas').doc(itemId);
  const item = db.collection('testes').doc(avaliacao.testeId).collection('itens').doc(itemId);
  const [itemSnap, respostaSnap] = await Promise.all([item.get(), resposta.get()]);
  const versaoResposta = respostaSnap.updateTime;
  if (
    !itemSnap.exists ||
    !versaoResposta ||
    respostaSnap.get('pulado') !== false ||
    !respostaSnap.get('audioPath')
  ) {
    throw new HttpsError('failed-precondition', 'O áudio da figura ainda não está disponível.');
  }
  const { transcricaoEsperada } = itemTesteSchema.parse(itemSnap.data());
  const authorization = request.rawRequest.get('authorization');
  if (!authorization) throw new HttpsError('unauthenticated', 'Entre para analisar a transcrição.');
  let api: Response;
  try {
    api = await fetch(new URL('/analisar-transcricao', analiseUrl.value()), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: authorization },
      body: JSON.stringify({ esperada: transcricaoEsperada, produzida: transcricao }),
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new HttpsError('unavailable', 'Serviço de análise indisponível. Tente novamente.');
  }
  if (api.status === 422)
    throw new HttpsError(
      'invalid-argument',
      'Confira os símbolos e a sequência da transcrição IPA.',
    );
  if (!api.ok)
    throw new HttpsError('unavailable', 'Serviço de análise indisponível. Tente novamente.');
  const analise = analiseSchema.parse(await api.json());
  if (confirmar) {
    await db.runTransaction(async (tx) => {
      const [atual, atualResposta, paciente, exclusao] = await Promise.all([
        tx.get(ref),
        tx.get(resposta),
        tx.get(db.collection('pacientes').doc(avaliacao.pacienteId)),
        tx.get(db.collection('exclusoesPacientes').doc(avaliacao.pacienteId)),
      ]);
      if (
        !paciente.exists ||
        exclusao.exists ||
        !atual.exists ||
        atual.get('profissionalId') !== uid
      )
        negar();
      if (
        atual.get('status') !== 'em_revisao' ||
        !atualResposta.exists ||
        !atualResposta.updateTime?.isEqual(versaoResposta)
      ) {
        throw new HttpsError('aborted', 'A avaliação mudou. Atualize a tela antes de salvar.');
      }
      tx.set(ref.collection('resultados').doc(itemId), analise);
      tx.update(resposta, {
        transcricaoFinal: analise.produzida.normalizada,
        ocorrencias: analise.ocorrencias,
        revisado: true,
        analiseStatus: 'concluida',
        atualizadoEm: FieldValue.serverTimestamp(),
      });
    });
  }
  return analise;
});

export const concluirAvaliacao = onCall(callOptions, async (request) => {
  const uid = await profissional(request);
  const { avaliacaoId } = validar(avaliacaoIdSchema, request.data);
  const ref = db.collection('avaliacoes').doc(avaliacaoId);
  await db.runTransaction(async (tx) => {
    const dados = await dadosResumo(tx, ref, uid);
    if (!dados) negar();
    if (dados.avaliacao.status === 'concluida') return;
    const completa =
      dados.ids.length > 0 &&
      dados.ids.every((id) => {
        const r = dados.respostas.get(id);
        return (
          r?.pulado || (r?.audioPath && r.revisado && r.transcricaoFinal && dados.analises.has(id))
        );
      });
    if (dados.avaliacao.status !== 'em_revisao' || !completa) {
      throw new HttpsError(
        'failed-precondition',
        'Sincronize a aplicação e revise todos os áudios antes de concluir.',
      );
    }
    tx.update(ref, { status: 'concluida', resumo: dados.resumo });
  });
  return { concluida: true };
});

export const exportarPaciente = onCall({ ...callOptions, timeoutSeconds: 120 }, async (request) => {
  const uid = await profissional(request);
  const { pacienteId } = validar(pacienteIdSchema, request.data);
  return db.runTransaction(async (tx) => {
    const ref = db.collection('pacientes').doc(pacienteId);
    const [paciente, exclusao] = await Promise.all([
      tx.get(ref),
      tx.get(db.collection('exclusoesPacientes').doc(pacienteId)),
    ]);
    if (paciente.get('profissionalId') !== uid || exclusao.exists) negar();
    const [termos, avaliacoes] = await Promise.all([
      tx.get(ref.collection('consentimentos')),
      tx.get(
        db
          .collection('avaliacoes')
          .where('profissionalId', '==', uid)
          .where('pacienteId', '==', pacienteId),
      ),
    ]);
    const registros = await Promise.all(
      avaliacoes.docs.map(async (a) => {
        const respostas = await tx.get(a.ref.collection('respostas'));
        return {
          ...a.data(),
          id: a.id,
          respostas: respostas.docs.map((r) => ({ ...r.data(), id: r.id })),
        };
      }),
    );
    return {
      paciente: { ...paciente.data(), id: pacienteId },
      consentimentos: termos.docs.map((c) => ({ ...c.data(), id: c.id })),
      avaliacoes: registros,
    };
  });
});

export const excluirPaciente = onCall({ ...callOptions, timeoutSeconds: 300 }, async (request) => {
  const uid = await profissional(request);
  const { pacienteId } = validar(pacienteIdSchema, request.data);
  const ref = db.collection('pacientes').doc(pacienteId);
  const exclusao = db.collection('exclusoesPacientes').doc(pacienteId);
  // Reserva a exclusão sem alterar o schema do paciente e permite concluir após falha parcial.
  await db.runTransaction(async (tx) => {
    const [paciente, operacao] = await Promise.all([tx.get(ref), tx.get(exclusao)]);
    if ((operacao.exists ? operacao : paciente).get('profissionalId') !== uid) negar();
    if (!operacao.exists) tx.create(exclusao, { profissionalId: uid });
  });
  const avaliacoes = await db
    .collection('avaliacoes')
    .where('profissionalId', '==', uid)
    .where('pacienteId', '==', pacienteId)
    .get();
  for (const avaliacao of avaliacoes.docs) {
    await bucket().deleteFiles({ prefix: `audios/${uid}/${avaliacao.id}/`, force: true });
    await db.recursiveDelete(avaliacao.ref);
  }
  await bucket().deleteFiles({ prefix: `consentimentos/${uid}/${pacienteId}/`, force: true });
  await db.recursiveDelete(ref);
  await exclusao.delete();
  return { excluido: true };
});
