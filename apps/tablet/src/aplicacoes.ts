import {
  collection,
  doc,
  getDoc,
  getDocs,
  getDocFromServer,
  getDocsFromServer,
  getDocsFromCache,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  waitForPendingWrites,
  writeBatch,
} from '@react-native-firebase/firestore';
import { putFile, ref, writeToFile } from '@react-native-firebase/storage';
import {
  avaliacaoDadosSchema,
  caminhos,
  consentimentoDadosSchema,
  FORMATO_AUDIO,
  idadeEmMeses,
  itemTesteSchema,
  pacienteDadosSchema,
  respostaDadosSchema,
  type ComId,
  type Paciente,
} from '@fono/shared';
import { Directory, File, Paths } from 'expo-file-system';
import { createMMKV } from 'react-native-mmkv';
import { create } from 'zustand';
import { limiteBloco, montarAudio, validarWav } from './audio-spark';
import { ErroFonema } from './erros';
import { auth, converter, db, storage, emulador } from './firebase';
import { atrasoTentativa, sincronizarAplicacao, type Aplicacao, type Gravação } from './fila';

const arquivos = new Directory(Paths.document, 'fonema');
const figuras = new Directory(arquivos, 'figuras');
const gravacoes = new Directory(arquivos, 'gravacoes');
const operacoes = createMMKV({ id: 'fonema-fila' });
let executando = false;

export const useEnvio = create<{ fase: 'parado' | 'enviando' | 'pendente'; versao: number }>(
  () => ({ fase: 'parado', versao: 0 }),
);

function pasta(directory: Directory) {
  directory.create({ intermediates: true, idempotent: true });
}

function atualizarLista() {
  useEnvio.setState((s) => ({ versao: s.versao + 1 }));
}

export function listarAplicacoes(uid: string): Aplicacao[] {
  if (auth.currentUser?.uid !== uid) return [];
  return operacoes
    .getAllKeys()
    .filter((chave) => chave.startsWith(`${uid}:`))
    .flatMap((chave) => {
      const value = operacoes.getString(chave);
      if (!value) return [];
      try {
        const a = JSON.parse(value) as Aplicacao;
        return a.uid === uid && chave === `${a.uid}:${a.id}` ? [a] : [];
      } catch {
        return [];
      }
    });
}

export function salvarAplicacao(a: Aplicacao) {
  garantirSessao(a.uid);
  operacoes.set(`${a.uid}:${a.id}`, JSON.stringify(a));
  atualizarLista();
}

function descartarArquivo(uri: string) {
  const f = new File(uri);
  if (f.exists) f.delete();
}

function garantirSessao(uid: string) {
  if (auth.currentUser?.uid !== uid) throw new ErroFonema('erro.sessaoMudou');
}

/** Pasta das cópias de áudio já enviadas, separada por conta. */
export function pastaRevisao(uid: string) {
  return new Directory(arquivos, 'revisao', encodeURIComponent(uid));
}

function arquivoRevisao(uid: string, avaliacaoId: string, itemId: string) {
  return new File(
    pastaRevisao(uid),
    `${encodeURIComponent(avaliacaoId)}-${encodeURIComponent(itemId)}.wav`,
  );
}

/** Mantém a gravação enviada como cópia local, para ouvir no histórico sem conexão. */
async function guardarCopia(uid: string, avaliacaoId: string, gravacao: Gravação) {
  if (!gravacao.arquivo) return;
  try {
    const origem = new File(gravacao.arquivo);
    if (!origem.exists) return;
    pasta(pastaRevisao(uid));
    const destino = arquivoRevisao(uid, avaliacaoId, gravacao.itemId);
    if (destino.exists) destino.delete();
    await origem.move(destino);
    if (auth.currentUser?.uid !== uid) descartarArquivo(destino.uri);
  } catch {
    descartarArquivo(gravacao.arquivo);
  }
}

async function preparar(a: Aplicacao) {
  garantirSessao(a.uid);
  await waitForPendingWrites(db);
  const documento = doc(db, 'avaliacoes', a.id);
  const existente = await getDocFromServer(documento).catch((erro: unknown) => {
    if (
      typeof erro === 'object' &&
      erro &&
      'code' in erro &&
      String(erro.code).endsWith('permission-denied')
    )
      return undefined;
    throw erro;
  });
  if (existente?.exists()) {
    const status: unknown = existente.get('status');
    if (status === 'em_revisao' || status === 'concluida') return 'sincronizada' as const;
    if (status === 'aguardando_analise') return 'enviar' as const;
  } else {
    const dados = avaliacaoDadosSchema.parse({
      pacienteId: a.pacienteId,
      profissionalId: a.uid,
      testeId: a.testeId,
      itensSelecionados: a.itens.map((item) => item.id),
      consentimentoId: a.consentimentoId,
      idadeNaAvaliacaoMeses: a.idade,
      status: 'em_andamento',
      aplicadaEm: Timestamp.fromMillis(a.iniciada),
    });
    await setDoc(documento, { ...dados, resumo: null });
  }
  await updateDoc(documento, { status: 'aguardando_analise' });
  return 'enviar' as const;
}

async function enviar(a: Aplicacao, gravacao: Gravação) {
  garantirSessao(a.uid);
  const lote = writeBatch(db);
  const audioPath = gravacao.arquivo ? caminhos.audio(a.uid, a.id, gravacao.itemId) : null;
  if (audioPath && gravacao.arquivo) {
    if (emulador) {
      await putFile(ref(storage, audioPath), gravacao.arquivo.replace(/^file:\/\//u, ''), {
        contentType: FORMATO_AUDIO.contentType,
      });
    } else {
      const arquivo = new File(gravacao.arquivo);
      validarWav(await arquivo.bytes());
      const dados = await arquivo.base64();
      const total = Math.ceil(dados.length / limiteBloco);
      if (total > 3) throw new ErroFonema('erro.audioLimite');
      for (let i = 0; i < total; i++)
        lote.set(doc(db, 'avaliacoes', a.id, 'audios', gravacao.itemId, 'blocos', String(i)), {
          dados: dados.slice(i * limiteBloco, (i + 1) * limiteBloco),
          total,
        });
    }
  }
  garantirSessao(a.uid);
  const dados = respostaDadosSchema.parse({
    profissionalId: a.uid,
    audioPath,
    pulado: gravacao.pulado,
    anotacaoFono: gravacao.anotacao,
    transcricaoSugerida: null,
    confianca: null,
    transcricaoFinal: null,
    revisado: false,
    analiseStatus: 'pendente',
    ocorrencias: [],
  });
  lote.set(doc(db, 'avaliacoes', a.id, 'respostas', gravacao.itemId), {
    ...dados,
    atualizadoEm: serverTimestamp(),
  });
  await lote.commit();
}

export function observarEnvio(uid: string, conectado: boolean) {
  if (!conectado) return () => undefined;
  let ativo = true;
  let tentativa = 0;
  let timeout: ReturnType<typeof setTimeout> | undefined;

  async function sincronizar() {
    if (!ativo) return;
    const a = listarAplicacoes(uid).find((item) => item.finalizada);
    if (a && !executando) {
      executando = true;
      useEnvio.setState({ fase: 'enviando' });
      try {
        await sincronizarAplicacao(a, {
          preparar,
          enviar,
          marcar: salvarAplicacao,
          concluir: async (job) => {
            garantirSessao(job.uid);
            await updateDoc(doc(db, 'avaliacoes', job.id), { status: 'em_revisao' });
          },
        });
        for (const r of Object.values(a.respostas)) {
          garantirSessao(uid);
          await guardarCopia(uid, a.id, r);
        }
        operacoes.remove(`${uid}:${a.id}`);
        atualizarLista();
        tentativa = 0;
        useEnvio.setState({ fase: 'parado' });
      } catch {
        tentativa++;
        useEnvio.setState({ fase: 'pendente' });
      } finally {
        executando = false;
      }
    }
    if (continuaAtivo())
      timeout = setTimeout(() => {
        void sincronizar();
      }, atrasoTentativa(tentativa));
  }
  function continuaAtivo() {
    return ativo;
  }
  void sincronizar();
  return () => {
    ativo = false;
    if (timeout) clearTimeout(timeout);
  };
}

export async function criarPaciente(dados: unknown) {
  const paciente = pacienteDadosSchema.parse(dados);
  if (new Date(`${paciente.dataNascimento}T00:00:00`).getTime() > Date.now())
    throw new ErroFonema('val.dataFutura');
  const docRef = doc(collection(db, 'pacientes'));
  await setDoc(docRef, { ...paciente, criadoEm: serverTimestamp() });
  return docRef.id;
}

export async function registrarConsentimento(pacienteId: string, uid: string, aceitoPor: string) {
  const dados = consentimentoDadosSchema.parse({
    profissionalId: uid,
    versaoTermo: 'registro-v1',
    aceitoPor,
    arquivoPath: null,
  });
  const refDoc = doc(collection(db, 'pacientes', pacienteId, 'consentimentos'));
  await setDoc(refDoc, { ...dados, aceitoEm: serverTimestamp() });
  return refDoc.id;
}

function figuraLocal(testeId: string, itemId: string) {
  return new File(figuras, `${encodeURIComponent(testeId)}-${encodeURIComponent(itemId)}.png`);
}

function figuraPronta(arquivo: File) {
  return arquivo.exists && arquivo.size > 0;
}

const baixando = new Map<string, Promise<void>>();

/** Baixa uma figura; pedidos simultâneos do mesmo arquivo compartilham o download. */
function baixarFigura(arquivo: File, item: { id: string; imagemPath: string }) {
  const atual = baixando.get(arquivo.uri);
  if (atual) return atual;
  const promessa = gravarFigura(arquivo, item).finally(() => {
    baixando.delete(arquivo.uri);
  });
  baixando.set(arquivo.uri, promessa);
  return promessa;
}

async function gravarFigura(arquivo: File, item: { id: string; imagemPath: string }) {
  pasta(figuras);
  const parcial = new File(figuras, `${arquivo.name}.download`);
  descartarArquivo(parcial.uri);
  if (emulador) {
    await writeToFile(ref(storage, item.imagemPath), parcial.uri.replace(/^file:\/\//u, ''));
  } else {
    const figura = await getDoc(doc(db, 'figuras', item.id));
    const base64: unknown = figura.get('dados');
    if (typeof base64 !== 'string') throw new ErroFonema('erro.figuraIndisponivel');
    parcial.create();
    parcial.write(base64, { encoding: 'base64' });
  }
  await parcial.move(arquivo);
}

/** Quantas figuras, na ordem do teste, já podem ser usadas sem conexão. */
export function figurasProntas(testeId: string, itemIds: string[]) {
  const faltando = itemIds.findIndex((id) => !figuraPronta(figuraLocal(testeId, id)));
  return faltando === -1 ? itemIds.length : faltando;
}

const catalogosBaixados = new Set<string>();

/**
 * Com conexão, deixa as primeiras figuras de cada teste salvas no aparelho para que
 * a aplicação funcione depois sem internet. Baixa só o que falta, uma vez por sessão.
 */
export async function baixarCatalogo(testeId: string, limite: number) {
  if (catalogosBaixados.has(testeId)) return;
  catalogosBaixados.add(testeId);
  try {
    const { docs } = await getDocsFromServer(
      query(
        collection(db, 'testes', testeId, 'itens').withConverter(converter(itemTesteSchema)),
        orderBy('ordem'),
      ),
    );
    for (const item of docs.slice(0, limite).map((d) => d.data())) {
      const arquivo = figuraLocal(testeId, item.id);
      if (!figuraPronta(arquivo)) await baixarFigura(arquivo, item);
    }
  } catch (e) {
    catalogosBaixados.delete(testeId);
    throw e;
  }
}

export async function prepararAplicacao(
  testeId: string,
  paciente: ComId<Paciente>,
  consentimentoId: string,
  conectado: boolean,
  quantidade: number,
) {
  const consulta = query(
    collection(db, 'testes', testeId, 'itens').withConverter(converter(itemTesteSchema)),
    orderBy('ordem'),
  );
  const { docs } = await (conectado ? getDocsFromServer(consulta) : getDocsFromCache(consulta));
  if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > docs.length)
    throw new ErroFonema('erro.quantidade');
  const idade = idadeEmMeses(paciente.dataNascimento);
  if (idade > 216) throw new ErroFonema('val.idadeLimite');
  const itens: Aplicacao['itens'] = [];
  for (const item of docs.slice(0, quantidade).map((d) => d.data())) {
    const arquivo = figuraLocal(testeId, item.id);
    if (!figuraPronta(arquivo)) {
      if (!conectado) throw new ErroFonema('erro.figurasOffline');
      await baixarFigura(arquivo, item);
    }
    itens.push({ id: item.id, imagem: arquivo.uri });
  }
  const aplicacao: Aplicacao = {
    id: doc(collection(db, 'avaliacoes')).id,
    uid: paciente.profissionalId,
    testeId,
    consentimentoId,
    pacienteId: paciente.id,
    idade,
    iniciada: Date.now(),
    itens,
    respostas: {},
    enviados: [],
    finalizada: false,
  };
  salvarAplicacao(aplicacao);
  return aplicacao;
}

export async function prepararPerfil() {
  const user = auth.currentUser;
  if (!user) throw new ErroFonema('erro.sessaoMudou');
  const perfil = doc(db, 'profissionais', user.uid);
  if (!(await getDoc(perfil)).exists())
    await setDoc(perfil, {
      nome: user.displayName?.trim().slice(0, 120) || 'Profissional',
      registroCrfa: '',
      criadoEm: serverTimestamp(),
    });
}

/** Áudio de uma resposta já enviada: usa a cópia local ou baixa uma vez. */
export async function baixarAudio(uid: string, avaliacaoId: string, itemId: string) {
  garantirSessao(uid);
  pasta(pastaRevisao(uid));
  const arquivo = arquivoRevisao(uid, avaliacaoId, itemId);
  if (arquivo.exists) {
    if (!emulador) {
      const bytes = await arquivo.bytes();
      try {
        validarWav(bytes);
      } catch {
        descartarArquivo(arquivo.uri);
      }
    }
    garantirSessao(uid);
    if (arquivo.size > 44) return arquivo.uri;
  }
  const parcial = new File(pastaRevisao(uid), `${arquivo.name}.download`);
  descartarArquivo(parcial.uri);
  if (emulador) {
    await writeToFile(
      ref(storage, caminhos.audio(uid, avaliacaoId, itemId)),
      parcial.uri.replace(/^file:\/\//u, ''),
    );
    garantirSessao(uid);
    await parcial.move(arquivo);
    garantirSessao(uid);
    return arquivo.uri;
  }
  const blocos = await getDocs(
    collection(db, 'avaliacoes', avaliacaoId, 'audios', itemId, 'blocos'),
  );
  garantirSessao(uid);
  const dados = montarAudio(
    blocos.docs.map((b) => ({
      id: b.id,
      dados: b.get('dados') as unknown,
      total: b.get('total') as unknown,
    })),
  );
  try {
    parcial.create();
    parcial.write(dados, { encoding: 'base64' });
    validarWav(await parcial.bytes());
    garantirSessao(uid);
    await parcial.move(arquivo);
    garantirSessao(uid);
    return arquivo.uri;
  } catch (erro) {
    descartarArquivo(parcial.uri);
    throw erro;
  }
}

export function gravarResposta(
  a: Aplicacao,
  itemId: string,
  anotacao: string,
  bytes: Uint8Array | null,
) {
  garantirSessao(a.uid);
  const anterior = a.respostas[itemId]?.arquivo;
  let novo: File | undefined;
  if (bytes) {
    const diretorio = new Directory(gravacoes, encodeURIComponent(a.uid));
    pasta(diretorio);
    novo = new File(diretorio, `${a.id}-${itemId}-${Date.now()}.wav`);
    try {
      novo.create();
      novo.write(bytes);
    } catch (erro) {
      if (novo.uri !== anterior) descartarArquivo(novo.uri);
      throw erro;
    }
  }
  const resposta = {
    itemId,
    anotacao: anotacao.trim() || null,
    arquivo: novo?.uri ?? null,
    pulado: !novo,
  };
  const atual = { ...a, respostas: { ...a.respostas, [itemId]: resposta } };
  try {
    salvarAplicacao(atual);
  } catch (erro) {
    if (novo && novo.uri !== anterior) descartarArquivo(novo.uri);
    throw erro;
  }
  if (anterior && anterior !== novo?.uri) descartarArquivo(anterior);
  return atual;
}
