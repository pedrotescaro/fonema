import { describe, expect, it } from 'vitest';

import {
  CODIGOS_PROCESSOS,
  PROCESSOS_FONOLOGICOS,
  avaliacaoSchema,
  caminhos,
  criarConversorBase,
  dataIsoSchema,
  formatarIdade,
  idadeEmMeses,
  pacienteSchema,
  respostaDadosSchema,
  transcricaoSchema,
  type TimestampLike,
} from './index.js';

const agora: TimestampLike = {
  seconds: 1_700_000_000,
  nanoseconds: 0,
  toDate: () => new Date(1_700_000_000_000),
  toMillis: () => 1_700_000_000_000,
};

describe('schemas', () => {
  it('aceita um paciente válido', () => {
    const r = pacienteSchema.safeParse({
      profissionalId: 'u1',
      apelido: 'Lia',
      dataNascimento: '2021-05-10',
      responsavelNome: 'Responsável',
      responsavelContato: '(11) 90000-0000',
      criadoEm: agora,
    });
    expect(r.success).toBe(true);
  });

  it('rejeita data de nascimento inexistente', () => {
    expect(dataIsoSchema.safeParse('2021-02-30').success).toBe(false);
    expect(dataIsoSchema.safeParse('10/05/2021').success).toBe(false);
  });

  it('rejeita transcrição com espaço', () => {
    expect(transcricaoSchema.safeParse('ˈka.Ro').success).toBe(true);
    expect(transcricaoSchema.safeParse('ka Ro').success).toBe(false);
  });

  it('avaliação sem resumo recebe resumo nulo', () => {
    const r = avaliacaoSchema.parse({
      pacienteId: 'p1',
      profissionalId: 'u1',
      testeId: 't1',
      consentimentoId: 'c1',
      idadeNaAvaliacaoMeses: 54,
      status: 'em_andamento',
      aplicadaEm: agora,
    });
    expect(r.resumo).toBeNull();
  });

  it('rejeita ocorrência com processo desconhecido', () => {
    const r = respostaDadosSchema.safeParse({
      profissionalId: 'u1',
      audioPath: null,
      pulado: false,
      anotacaoFono: null,
      transcricaoSugerida: null,
      confianca: null,
      transcricaoFinal: 'ˈta.Ro',
      revisado: true,
      analiseStatus: 'pendente',
      ocorrencias: [
        {
          processoCodigo: 'inexistente',
          posicao: 'onset_inicial',
          fonemaEsperado: 'k',
          fonemaProduzido: 't',
          origem: 'fono',
        },
      ],
    });
    expect(r.success).toBe(false);
  });
});

describe('processos', () => {
  it('cada código tem exatamente uma descrição', () => {
    expect(PROCESSOS_FONOLOGICOS.map((p) => p.codigo).sort()).toEqual(
      [...CODIGOS_PROCESSOS].sort(),
    );
  });
});

describe('caminhos', () => {
  it('segue a estrutura do Storage', () => {
    expect(caminhos.audio('u1', 'a1', 'i1')).toBe('audios/u1/a1/i1.wav');
    expect(caminhos.imagemItem('t1', 'i1')).toBe('testes/t1/i1.png');
    expect(caminhos.consentimento('u1', 'p1', 'c1')).toBe('consentimentos/u1/p1/c1.pdf');
  });
});

describe('idade', () => {
  it('conta meses completos', () => {
    expect(idadeEmMeses('2021-05-10', new Date(2025, 10, 9))).toBe(53);
    expect(idadeEmMeses('2021-05-10', new Date(2025, 10, 10))).toBe(54);
    expect(formatarIdade(54)).toBe('4;6');
  });
});

describe('criarConversorBase', () => {
  const base = criarConversorBase(pacienteSchema);

  it('remove o id ao gravar', () => {
    expect(base.paraFirestore({ id: 'x', apelido: 'Lia' })).toEqual({ apelido: 'Lia' });
  });

  it('valida ao ler e inclui o id', () => {
    expect(() => base.deFirestore('pacientes/x', 'x', { apelido: 'Lia' })).toThrow(
      /Documento inválido/,
    );
  });
});
