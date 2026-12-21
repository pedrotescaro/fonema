import {
  assertFails,
  assertSucceeds,
  type RulesTestContext,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { ADMIN, FONO1, FONO2, SEM_PAPEL, criarAmbiente } from './ambiente.js';

let ambiente: RulesTestEnvironment;

const db = (ctx: RulesTestContext) => ctx.firestore() as unknown as Firestore;
const comoFono1 = () => db(ambiente.authenticatedContext(FONO1.uid, FONO1.claims));
const comoFono2 = () => db(ambiente.authenticatedContext(FONO2.uid, FONO2.claims));
const comoAdmin = () => db(ambiente.authenticatedContext(ADMIN.uid, ADMIN.claims));
const semPapel = () => db(ambiente.authenticatedContext(SEM_PAPEL.uid, SEM_PAPEL.claims));
const anonimo = () => db(ambiente.unauthenticatedContext());

it('grava respostas apenas para as figuras escolhidas na avaliação', async () => {
  const d = comoFono1();
  const avaliacao = doc(d, 'avaliacoes', 'configuravel');
  await assertSucceeds(setDoc(avaliacao, { ...novaAvaliacao(), itensSelecionados: ['i1'] }));
  await assertFails(
    setDoc(
      doc(d, 'avaliacoes/configuravel/respostas/i2'),
      novaResposta({ audioPath: null, pulado: true }),
    ),
  );
  await assertSucceeds(
    setDoc(
      doc(d, 'avaliacoes/configuravel/respostas/i1'),
      novaResposta({ audioPath: null, pulado: true }),
    ),
  );
  await assertFails(updateDoc(avaliacao, { itensSelecionados: ['i2'] }));
});

it('exige lote completo, resposta gravada e índices válidos para o áudio', async () => {
  const d = comoFono1();
  const caminho = 'avaliacoes/a1/audios/i2/blocos/';
  const bloco = { dados: 'UklGR' + 'A'.repeat(59), total: 1 };
  await assertFails(setDoc(doc(d, caminho + '0'), bloco));
  const lote = writeBatch(d);
  lote.set(doc(d, 'avaliacoes/a1/respostas/i2'), novaResposta());
  lote.set(doc(d, caminho + '0'), bloco);
  await assertSucceeds(lote.commit());
  await assertFails(setDoc(doc(d, caminho + '1'), bloco));
  await assertFails(setDoc(doc(d, caminho + '0'), { ...bloco, dados: 'B'.repeat(64) }));
  const primeiro = { dados: 'UklGR' + 'A'.repeat(499995), total: 3 };
  await assertFails(setDoc(doc(d, caminho + '0'), primeiro));
  const completo = writeBatch(d);
  completo.set(doc(d, caminho + '0'), primeiro);
  completo.set(doc(d, caminho + '1'), { dados: 'A'.repeat(500000), total: 3 });
  completo.set(doc(d, caminho + '2'), { dados: 'AAAA', total: 3 });
  await assertSucceeds(completo.commit());
  await assertFails(setDoc(doc(d, caminho + '0'), bloco));
});

it.each([1, 30])(
  'mede o envio e a releitura de %i áudios sintéticos no Spark',
  async (n) => {
    const d = comoFono1();
    const ids = Array.from({ length: n }, (_, i) => 's' + String(i));
    await ambiente.withSecurityRulesDisabled(async (ctx) => {
      const banco = db(ctx);
      const lote = writeBatch(banco);
      for (const id of ids) lote.set(doc(banco, 'testes/t1/itens/' + id), { palavra: id });
      await lote.commit();
    });
    await setDoc(doc(d, 'avaliacoes/medida'), novaAvaliacao({ itensSelecionados: ids }));
    // PCM mono sintético de um segundo, com cabeçalho de 44 bytes.
    const wav = Buffer.alloc(32044);
    wav.write('RIFF');
    wav.writeUInt32LE(32036, 4);
    wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(16000, 24);
    wav.writeUInt32LE(32000, 28);
    wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34);
    wav.write('data', 36);
    wav.writeUInt32LE(32000, 40);
    const dados = wav.toString('base64');
    let escritas = 0,
      leituras = 0,
      bytes = 0;
    for (const id of ids) {
      const caminho = 'avaliacoes/medida/audios/' + id + '/blocos';
      const resposta = doc(d, 'avaliacoes/medida/respostas/' + id);
      const lote = writeBatch(d);
      lote.set(resposta, novaResposta({ audioPath: 'audios/fono1/medida/' + id + '.wav' }));
      lote.set(doc(d, caminho + '/0'), { total: 1, dados });
      await lote.commit();
      escritas += 2;
      const lista = await getDocs(collection(d, caminho));
      leituras += lista.size;
      for (const parte of lista.docs) {
        const valor: unknown = parte.get('dados');
        expect(valor).toBe(dados);
        bytes += String(valor).length;
      }
    }
    expect({ escritas, leituras, bytes }).toEqual({
      escritas: 2 * n,
      leituras: n,
      bytes: 42728 * n,
    });
  },
  60000,
);

it('protege blocos de áudio e permite revisão manual apenas pelo dono', async () => {
  const path = 'avaliacoes/a1/audios/i1/blocos/0';
  const bloco = { dados: 'UklGR' + 'A'.repeat(59), total: 1 };
  await assertSucceeds(setDoc(doc(comoFono1(), path), bloco));
  await assertFails(getDoc(doc(comoFono2(), path)));
  await assertFails(setDoc(doc(comoFono2(), path), bloco));
  await assertFails(setDoc(doc(comoFono1(), path), { ...bloco, dados: 'x'.repeat(500001) }));
  await ambiente.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(db(ctx), 'avaliacoes/a1'), { status: 'em_revisao' });
  });
  await assertFails(setDoc(doc(comoFono1(), path), bloco));
  await assertSucceeds(
    updateDoc(doc(comoFono1(), 'avaliacoes/a1/respostas/i1'), {
      transcricaoFinal: 't',
      revisado: true,
      atualizadoEm: serverTimestamp(),
    }),
  );
  await assertFails(
    updateDoc(doc(comoFono2(), 'avaliacoes/a1/respostas/i1'), {
      transcricaoFinal: 'k',
      revisado: true,
      atualizadoEm: serverTimestamp(),
    }),
  );
});

it('cria apenas o próprio perfil profissional sem aceitar privilégios de administrador', async () => {
  const cliente = db(ambiente.authenticatedContext('conta-google', { email: 'qa@example.com' }));
  const perfil = { nome: 'Teste', registroCrfa: '', criadoEm: serverTimestamp() };
  await assertFails(setDoc(doc(cliente, 'profissionais', 'outra-conta'), perfil));
  await assertFails(
    setDoc(doc(cliente, 'profissionais', 'conta-google'), { ...perfil, role: 'admin' }),
  );
  await assertSucceeds(setDoc(doc(cliente, 'profissionais', 'conta-google'), perfil));
  await assertSucceeds(
    setDoc(doc(cliente, 'pacientes', 'paciente-do-teste'), novoPaciente('conta-google')),
  );
  await assertFails(getDoc(doc(comoFono2(), 'pacientes', 'paciente-do-teste')));
});

it('preserva a conta Spark e bloqueia papel revogado mesmo com perfil anterior', async () => {
  const email = 'sintetico@example.test';
  const legado = db(ambiente.authenticatedContext(FONO1.uid, { email }));
  await assertSucceeds(getDoc(doc(legado, 'pacientes/p1')));
  await assertFails(getDoc(doc(legado, 'pacientes/p2')));
  await assertFails(getDoc(doc(comoAdmin(), 'pacientes/p1')));
  const bloqueado = db(ambiente.authenticatedContext(FONO1.uid, { email, role: 'revogado' }));
  await assertFails(getDoc(doc(bloqueado, 'profissionais/fono1')));
  await assertFails(getDoc(doc(bloqueado, 'pacientes/p1')));
  await assertFails(
    getDocs(query(collection(bloqueado, 'pacientes'), where('profissionalId', '==', FONO1.uid))),
  );
  await assertFails(updateDoc(doc(bloqueado, 'pacientes/p1'), { apelido: 'Teste' }));
  await assertFails(deleteDoc(doc(bloqueado, 'pacientes/p1')));
  await assertSucceeds(getDoc(doc(comoFono2(), 'pacientes/p2')));
  await assertFails(getDoc(doc(comoFono2(), 'pacientes/p1')));
});

const novoPaciente = (profissionalId: string) => ({
  profissionalId,
  apelido: 'Teo',
  dataNascimento: '2021-03-01',
  responsavelNome: 'Responsável',
  responsavelContato: '(11) 90000-0000',
  criadoEm: serverTimestamp(),
});

const novaAvaliacao = (over: Record<string, unknown> = {}) => ({
  pacienteId: 'p1',
  profissionalId: FONO1.uid,
  testeId: 't1',
  consentimentoId: 'c1',
  idadeNaAvaliacaoMeses: 54,
  status: 'em_andamento',
  aplicadaEm: Timestamp.now(),
  resumo: null,
  ...over,
});

const novaResposta = (over: Record<string, unknown> = {}) => ({
  profissionalId: FONO1.uid,
  audioPath: `audios/${FONO1.uid}/a1/i2.wav`,
  pulado: false,
  anotacaoFono: null,
  transcricaoSugerida: null,
  confianca: null,
  transcricaoFinal: null,
  revisado: false,
  analiseStatus: 'pendente',
  ocorrencias: [],
  atualizadoEm: serverTimestamp(),
  ...over,
});

beforeAll(async () => {
  ambiente = await criarAmbiente();
});

afterAll(async () => {
  await ambiente.cleanup();
});

/**
 * Estado inicial: paciente p1 (fono1) com consentimento c1, paciente p2 (fono2),
 * teste t1 com itens i1 e i2, avaliação a1 (fono1) com resposta i1.
 */
beforeEach(async () => {
  await ambiente.clearFirestore();
  await ambiente.withSecurityRulesDisabled(async (ctx) => {
    const d = db(ctx);
    const agora = Timestamp.now();
    await setDoc(doc(d, 'profissionais/fono1'), {
      nome: 'Fono 1',
      registroCrfa: '',
      criadoEm: agora,
    });
    await setDoc(doc(d, 'pacientes/p1'), { ...novoPaciente(FONO1.uid), criadoEm: agora });
    await setDoc(doc(d, 'pacientes/p2'), { ...novoPaciente(FONO2.uid), criadoEm: agora });
    await setDoc(doc(d, 'pacientes/p1/consentimentos/c1'), {
      profissionalId: FONO1.uid,
      versaoTermo: 'v1',
      aceitoPor: 'Responsável',
      aceitoEm: agora,
      arquivoPath: null,
    });
    await setDoc(doc(d, 'testes/t1'), { nome: 'T', versao: '1', descricao: '', ativo: true });
    for (const [ordem, id] of ['i1', 'i2'].entries()) {
      await setDoc(doc(d, `testes/t1/itens/${id}`), {
        ordem: ordem + 1,
        palavra: id,
        transcricaoEsperada: 'ˈka.Ro',
        imagemPath: `testes/t1/${id}.png`,
        estruturasAvaliadas: [],
      });
    }
    await setDoc(doc(d, 'avaliacoes/a1'), novaAvaliacao());
    await setDoc(doc(d, 'avaliacoes/a1/respostas/i1'), {
      ...novaResposta({ audioPath: `audios/${FONO1.uid}/a1/i1.wav` }),
      atualizadoEm: agora,
    });
    await setDoc(doc(d, 'config/processos'), { processos: [] });
  });
});

describe('acesso sem papel', () => {
  it('anônimo não lê nada', async () => {
    await assertFails(getDoc(doc(anonimo(), 'pacientes/p1')));
    await assertFails(getDoc(doc(anonimo(), 'testes/t1')));
    await assertFails(getDoc(doc(anonimo(), 'config/processos')));
  });

  it('usuário sem custom claim não lê nem cria paciente', async () => {
    await assertFails(getDoc(doc(semPapel(), 'testes/t1')));
    await assertFails(setDoc(doc(semPapel(), 'pacientes/novo'), novoPaciente(SEM_PAPEL.uid)));
  });
});

describe('profissionais', () => {
  it('lê e edita o próprio perfil', async () => {
    await assertSucceeds(getDoc(doc(comoFono1(), 'profissionais/fono1')));
    await assertSucceeds(
      updateDoc(doc(comoFono1(), 'profissionais/fono1'), { registroCrfa: '2-123' }),
    );
  });

  it('não lê perfil de outro nem cria o próprio documento', async () => {
    await assertFails(getDoc(doc(comoFono2(), 'profissionais/fono1')));
    await assertFails(
      setDoc(doc(comoFono2(), 'profissionais/fono2'), {
        nome: 'x',
        registroCrfa: '',
        criadoEm: serverTimestamp(),
      }),
    );
  });

  it('não altera criadoEm', async () => {
    await assertFails(
      updateDoc(doc(comoFono1(), 'profissionais/fono1'), { criadoEm: Timestamp.now() }),
    );
  });
});

describe('pacientes', () => {
  it('fono lê o próprio paciente', async () => {
    await assertSucceeds(getDoc(doc(comoFono1(), 'pacientes/p1')));
  });

  it('fono NÃO lê paciente de outro', async () => {
    await assertFails(getDoc(doc(comoFono2(), 'pacientes/p1')));
  });

  it('listagem só funciona filtrando pelo próprio uid', async () => {
    await assertSucceeds(
      getDocs(
        query(collection(comoFono2(), 'pacientes'), where('profissionalId', '==', FONO2.uid)),
      ),
    );
    await assertFails(
      getDocs(
        query(collection(comoFono2(), 'pacientes'), where('profissionalId', '==', FONO1.uid)),
      ),
    );
    await assertFails(getDocs(collection(comoFono2(), 'pacientes')));
  });

  it('cria paciente só em nome próprio e com campos válidos', async () => {
    await assertSucceeds(setDoc(doc(comoFono1(), 'pacientes/novo'), novoPaciente(FONO1.uid)));
    await assertFails(setDoc(doc(comoFono1(), 'pacientes/outro'), novoPaciente(FONO2.uid)));
    await assertFails(
      setDoc(doc(comoFono1(), 'pacientes/x'), {
        ...novoPaciente(FONO1.uid),
        nomeCompleto: 'Fulano',
      }),
    );
    await assertFails(
      setDoc(doc(comoFono1(), 'pacientes/y'), {
        ...novoPaciente(FONO1.uid),
        dataNascimento: '01/03/2021',
      }),
    );
  });

  it('não transfere paciente para outro profissional', async () => {
    await assertFails(updateDoc(doc(comoFono1(), 'pacientes/p1'), { profissionalId: FONO2.uid }));
    await assertSucceeds(updateDoc(doc(comoFono1(), 'pacientes/p1'), { apelido: 'Lia' }));
  });

  it('outro fono não edita e ninguém apaga pelo cliente', async () => {
    await assertFails(updateDoc(doc(comoFono2(), 'pacientes/p1'), { apelido: 'x' }));
    await assertFails(deleteDoc(doc(comoFono1(), 'pacientes/p1')));
  });
});

describe('consentimentos', () => {
  const novoConsentimento = (profissionalId: string) => ({
    profissionalId,
    versaoTermo: 'v1',
    aceitoPor: 'Responsável',
    aceitoEm: serverTimestamp(),
    arquivoPath: null,
  });

  it('dono lê e cria; outro fono não lê nem cria', async () => {
    await assertSucceeds(getDoc(doc(comoFono1(), 'pacientes/p1/consentimentos/c1')));
    await assertFails(getDoc(doc(comoFono2(), 'pacientes/p1/consentimentos/c1')));
    await assertFails(getDocs(collection(comoFono2(), 'pacientes/p1/consentimentos')));
    await assertSucceeds(
      setDoc(doc(comoFono1(), 'pacientes/p1/consentimentos/c2'), novoConsentimento(FONO1.uid)),
    );
    await assertFails(
      setDoc(doc(comoFono2(), 'pacientes/p1/consentimentos/c3'), novoConsentimento(FONO2.uid)),
    );
  });

  it('paciente e consentimento criados no mesmo lote (sincronização offline)', async () => {
    const d = comoFono1();
    const lote = writeBatch(d);
    lote.set(doc(d, 'pacientes/offline'), novoPaciente(FONO1.uid));
    lote.set(doc(d, 'pacientes/offline/consentimentos/c1'), novoConsentimento(FONO1.uid));
    await assertSucceeds(lote.commit());
  });

  it('é imutável, exceto anexar o termo uma vez', async () => {
    const ref = doc(comoFono1(), 'pacientes/p1/consentimentos/c1');
    await assertFails(updateDoc(ref, { aceitoPor: 'Outra pessoa' }));
    await assertFails(updateDoc(ref, { arquivoPath: 'consentimentos/fono2/p1/c1.pdf' }));
    await assertSucceeds(updateDoc(ref, { arquivoPath: 'consentimentos/fono1/p1/c1.pdf' }));
    await assertFails(updateDoc(ref, { arquivoPath: 'consentimentos/fono1/p1/c1.png' }));
    await assertFails(deleteDoc(ref));
  });
});

describe('avaliações', () => {
  it('fono cria avaliação para paciente próprio com consentimento', async () => {
    await assertSucceeds(setDoc(doc(comoFono1(), 'avaliacoes/nova'), novaAvaliacao()));
  });

  it('exige consentimento existente', async () => {
    await assertFails(
      setDoc(
        doc(comoFono1(), 'avaliacoes/nova'),
        novaAvaliacao({ consentimentoId: 'inexistente' }),
      ),
    );
  });

  it('não cria avaliação para paciente de outro', async () => {
    await assertFails(
      setDoc(doc(comoFono1(), 'avaliacoes/nova'), novaAvaliacao({ pacienteId: 'p2' })),
    );
    await assertFails(
      setDoc(doc(comoFono2(), 'avaliacoes/nova'), novaAvaliacao({ profissionalId: FONO2.uid })),
    );
  });

  it('cliente não grava resumo', async () => {
    await assertFails(
      setDoc(doc(comoFono1(), 'avaliacoes/nova'), novaAvaliacao({ resumo: { processos: [] } })),
    );
    await assertFails(updateDoc(doc(comoFono1(), 'avaliacoes/a1'), { resumo: { processos: [] } }));
  });

  it('fono NÃO lê avaliação de outro', async () => {
    await assertSucceeds(getDoc(doc(comoFono1(), 'avaliacoes/a1')));
    await assertFails(getDoc(doc(comoFono2(), 'avaliacoes/a1')));
    await assertFails(
      getDocs(
        query(collection(comoFono2(), 'avaliacoes'), where('profissionalId', '==', FONO1.uid)),
      ),
    );
  });

  it('dono altera só o status', async () => {
    await assertSucceeds(
      updateDoc(doc(comoFono1(), 'avaliacoes/a1'), { status: 'aguardando_analise' }),
    );
    await assertFails(updateDoc(doc(comoFono1(), 'avaliacoes/a1'), { status: 'inventado' }));
    await assertFails(updateDoc(doc(comoFono1(), 'avaliacoes/a1'), { pacienteId: 'p2' }));
    await assertFails(updateDoc(doc(comoFono2(), 'avaliacoes/a1'), { status: 'concluida' }));
    await assertFails(deleteDoc(doc(comoFono1(), 'avaliacoes/a1')));
  });
});

describe('respostas', () => {
  it('dono cria resposta com o caminho de áudio correto', async () => {
    await assertSucceeds(setDoc(doc(comoFono1(), 'avaliacoes/a1/respostas/i2'), novaResposta()));
  });

  it('avaliação e respostas criadas no mesmo lote (sincronização offline)', async () => {
    const d = comoFono1();
    const lote = writeBatch(d);
    lote.set(doc(d, 'avaliacoes/a2'), novaAvaliacao());
    lote.set(
      doc(d, 'avaliacoes/a2/respostas/i1'),
      novaResposta({ audioPath: `audios/${FONO1.uid}/a2/i1.wav` }),
    );
    await assertSucceeds(lote.commit());
  });

  it('rejeita áudio em caminho de outro profissional ou de outro item', async () => {
    await assertFails(
      setDoc(
        doc(comoFono1(), 'avaliacoes/a1/respostas/i2'),
        novaResposta({ audioPath: `audios/${FONO2.uid}/a1/i2.wav` }),
      ),
    );
    await assertFails(
      setDoc(
        doc(comoFono1(), 'avaliacoes/a1/respostas/i2'),
        novaResposta({ audioPath: `audios/${FONO1.uid}/a1/i1.wav` }),
      ),
    );
  });

  it('ID da resposta precisa ser um item do teste', async () => {
    await assertFails(
      setDoc(
        doc(comoFono1(), 'avaliacoes/a1/respostas/naoexiste'),
        novaResposta({ audioPath: null }),
      ),
    );
  });

  it('cliente não grava transcrição sugerida nem confiança', async () => {
    await assertFails(
      setDoc(doc(comoFono1(), 'avaliacoes/a1/respostas/i2'), novaResposta({ confianca: 0.9 })),
    );
    await assertFails(
      updateDoc(doc(comoFono1(), 'avaliacoes/a1/respostas/i1'), {
        transcricaoSugerida: 'ˈta.Ro',
        atualizadoEm: serverTimestamp(),
      }),
    );
  });

  it('gravação direta não pode confirmar revisão ou substituir ocorrências do servidor', async () => {
    await assertFails(
      updateDoc(doc(comoFono1(), 'avaliacoes/a1/respostas/i1'), {
        transcricaoFinal: 'ˈta.Ro',
        revisado: true,
        ocorrencias: [
          {
            processoCodigo: 'frontalizacao_velares',
            posicao: 'onset_inicial',
            fonemaEsperado: 'k',
            fonemaProduzido: 't',
            origem: 'fono',
          },
        ],
        atualizadoEm: serverTimestamp(),
      }),
    );
  });

  it('outro fono NÃO lê, lista nem escreve respostas', async () => {
    await assertFails(getDoc(doc(comoFono2(), 'avaliacoes/a1/respostas/i1')));
    await assertFails(getDocs(collection(comoFono2(), 'avaliacoes/a1/respostas')));
    await assertFails(
      setDoc(
        doc(comoFono2(), 'avaliacoes/a1/respostas/i2'),
        novaResposta({ profissionalId: FONO2.uid, audioPath: null }),
      ),
    );
    await assertSucceeds(getDocs(collection(comoFono1(), 'avaliacoes/a1/respostas')));
  });
});

describe('testes, itens e config', () => {
  it('profissional lê, mas não escreve', async () => {
    await assertSucceeds(getDoc(doc(comoFono1(), 'testes/t1')));
    await assertSucceeds(getDocs(collection(comoFono1(), 'testes/t1/itens')));
    await assertSucceeds(getDoc(doc(comoFono1(), 'config/processos')));
    await assertFails(updateDoc(doc(comoFono1(), 'testes/t1'), { ativo: false }));
    await assertFails(setDoc(doc(comoFono1(), 'config/processos'), { processos: [] }));
  });

  it('admin cadastra teste e item', async () => {
    await assertSucceeds(
      setDoc(doc(comoAdmin(), 'testes/t2'), {
        nome: 'Novo',
        versao: '1',
        descricao: '',
        ativo: true,
      }),
    );
    await assertSucceeds(
      setDoc(doc(comoAdmin(), 'testes/t2/itens/bola'), {
        ordem: 1,
        palavra: 'bola',
        transcricaoEsperada: 'ˈbɔ.la',
        imagemPath: 'testes/t2/bola.png',
        estruturasAvaliadas: [],
      }),
    );
    await assertSucceeds(setDoc(doc(comoAdmin(), 'config/processos'), { processos: [] }));
  });

  it('admin não grava item com imagem fora do caminho padrão', async () => {
    await assertFails(
      setDoc(doc(comoAdmin(), 'testes/t1/itens/x'), {
        ordem: 3,
        palavra: 'x',
        transcricaoEsperada: 'x',
        imagemPath: 'outro/lugar.png',
        estruturasAvaliadas: [],
      }),
    );
  });

  it('admin não lê pacientes de outros profissionais', async () => {
    await assertFails(getDoc(doc(comoAdmin(), 'pacientes/p1')));
  });
});
