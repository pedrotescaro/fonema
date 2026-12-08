/**
 * Popula o Emulator Suite com dados de desenvolvimento.
 * Uso (com os emuladores rodando): pnpm seed
 *
 * Só roda contra os emuladores: define as variáveis *_EMULATOR_HOST antes de iniciar
 * o Admin SDK e recusa projetos que não comecem com "demo-".
 */
import {
  COLECOES,
  DOCS_CONFIG,
  PROCESSOS_FONOLOGICOS,
  caminhos,
  configNormasIdadeSchema,
  configProcessosSchema,
  itemTesteSchema,
  testeSchema,
  type ConfigNormasIdade,
  type ConfigProcessos,
} from '@fono/shared';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { readFile } from 'node:fs/promises';
import {
  FIGURAS_OPENMOJI,
  FONTE_PROVISORIA,
  ITENS_EXEMPLO,
  NORMAS_PROVISORIAS,
  PACIENTE_EXEMPLO,
  TESTE_EXEMPLO,
  USUARIOS,
} from './seed-dados.js';

const PROJETO = process.env.GCLOUD_PROJECT ?? 'demo-fono';
if (!PROJETO.startsWith('demo-')) {
  console.error(`Seed recusado: o projeto "${PROJETO}" não é um projeto demo- do emulador.`);
  process.exit(1);
}

process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099';
process.env.FIREBASE_STORAGE_EMULATOR_HOST ??= '127.0.0.1:9199';

const BUCKET = `${PROJETO}.appspot.com`;

const app = initializeApp({ projectId: PROJETO, storageBucket: BUCKET });
const auth = getAuth(app);
const db = getFirestore(app);
const bucket = getStorage(app).bucket();

async function criarUsuarios(): Promise<void> {
  for (const u of USUARIOS) {
    try {
      await auth.getUser(u.uid);
      await auth.updateUser(u.uid, { email: u.email, password: u.senha, displayName: u.nome });
    } catch {
      await auth.createUser({
        uid: u.uid,
        email: u.email,
        password: u.senha,
        displayName: u.nome,
        emailVerified: true,
      });
    }
    await auth.setCustomUserClaims(u.uid, { role: u.role });
    await db.collection(COLECOES.profissionais).doc(u.uid).set(
      {
        nome: u.nome,
        registroCrfa: u.registroCrfa,
        criadoEm: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    console.log(`  usuário ${u.email} (${u.role})`);
  }
}

async function criarConfig(): Promise<void> {
  const processos: ConfigProcessos = configProcessosSchema.parse({
    processos: PROCESSOS_FONOLOGICOS.map(({ codigo, nome, descricao }) => ({
      codigo,
      nome,
      descricao,
    })),
  });
  const normas: ConfigNormasIdade = configNormasIdadeSchema.parse({
    provisorio: true,
    normas: Object.entries(NORMAS_PROVISORIAS).map(([processoCodigo, idadeSuperacaoMeses]) => ({
      processoCodigo,
      idadeSuperacaoMeses,
      fonte: FONTE_PROVISORIA,
    })),
  });
  await db.collection(COLECOES.config).doc(DOCS_CONFIG.processos).set(processos);
  await db.collection(COLECOES.config).doc(DOCS_CONFIG.normasIdade).set(normas);
  console.log(`  config: ${processos.processos.length} processos, normas de idade (provisórias)`);
}

async function criarTeste(): Promise<void> {
  const { id: testeId, ...teste } = TESTE_EXEMPLO;
  const refTeste = db.collection(COLECOES.testes).doc(testeId);
  await refTeste.set(testeSchema.parse(teste));

  for (const [i, item] of ITENS_EXEMPLO.entries()) {
    const imagemPath = caminhos.imagemItem(testeId, item.id);
    const codigo = FIGURAS_OPENMOJI[item.id];
    if (!codigo) throw new Error('Falta uma figura para um item do seed.');
    const figura = await readFile(new URL(`./figuras/${codigo}.png`, import.meta.url));
    await bucket.file(imagemPath).save(figura, {
      contentType: 'image/png',
      resumable: false,
    });
    const dados = itemTesteSchema.parse({
      ordem: i + 1,
      palavra: item.palavra,
      transcricaoEsperada: item.transcricaoEsperada,
      imagemPath,
      estruturasAvaliadas: item.estruturasAvaliadas,
    });
    await refTeste.collection(COLECOES.itens).doc(item.id).set(dados);
  }
  console.log(`  teste "${TESTE_EXEMPLO.nome}" com ${ITENS_EXEMPLO.length} itens e figuras`);
}

async function criarPaciente(): Promise<void> {
  const p = PACIENTE_EXEMPLO;
  const refPaciente = db.collection(COLECOES.pacientes).doc(p.id);
  await refPaciente.set({
    profissionalId: p.profissionalUid,
    apelido: p.apelido,
    dataNascimento: p.dataNascimento,
    responsavelNome: p.responsavelNome,
    responsavelContato: p.responsavelContato,
    criadoEm: FieldValue.serverTimestamp(),
  });
  await refPaciente.collection(COLECOES.consentimentos).doc(p.consentimentoId).set({
    profissionalId: p.profissionalUid,
    versaoTermo: p.versaoTermo,
    aceitoPor: p.responsavelNome,
    aceitoEm: FieldValue.serverTimestamp(),
    arquivoPath: null,
  });
  console.log(`  paciente "${p.apelido}" (com consentimento) do usuário ${p.profissionalUid}`);
}

async function main(): Promise<void> {
  console.log(`Seed no projeto ${PROJETO} (emuladores)`);
  await criarUsuarios();
  await criarConfig();
  await criarTeste();
  await criarPaciente();
  console.log('Seed concluído.');
}

main().catch((erro: unknown) => {
  console.error('Falha no seed:', erro);
  console.error('Os emuladores estão rodando? (pnpm emulators)');
  process.exit(1);
});
