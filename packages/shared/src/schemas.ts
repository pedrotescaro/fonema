import { z } from 'zod';

import {
  ANALISE_STATUS,
  LIMITES,
  ORIGENS_OCORRENCIA,
  POSICOES_SILABICAS,
  ROLES,
  STATUS_AVALIACAO,
} from './constantes.js';
import { REGEX_TRANSCRICAO } from './fonemas.js';
import { CODIGOS_PROCESSOS } from './processos.js';

/**
 * Formato comum dos Timestamps do Firebase JS SDK, React Native Firebase e Admin SDK.
 * Os schemas não dependem de nenhum SDK específico.
 */
export interface TimestampLike {
  readonly seconds: number;
  readonly nanoseconds: number;
  toDate(): Date;
  toMillis(): number;
}

export const timestampSchema = z.custom<TimestampLike>(
  (v) =>
    typeof v === 'object' &&
    v !== null &&
    typeof (v as { toDate?: unknown }).toDate === 'function' &&
    typeof (v as { toMillis?: unknown }).toMillis === 'function',
  { error: 'Timestamp inválido' },
);

// ---------- Enums ----------

export const roleSchema = z.enum(ROLES);
export const statusAvaliacaoSchema = z.enum(STATUS_AVALIACAO);
export const analiseStatusSchema = z.enum(ANALISE_STATUS);
export const posicaoSilabicaSchema = z.enum(POSICOES_SILABICAS);
export const origemOcorrenciaSchema = z.enum(ORIGENS_OCORRENCIA);
export const codigoProcessoSchema = z.enum(CODIGOS_PROCESSOS);

// ---------- Campos reutilizáveis ----------

const texto = (max: number) => z.string().trim().min(1).max(max);

export const idSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[^/]+$/, 'ID não pode conter "/"');

export const transcricaoSchema = z
  .string()
  .trim()
  .min(1)
  .max(LIMITES.transcricao)
  .regex(REGEX_TRANSCRICAO, 'A transcrição não pode ter espaços');

/** Data no formato AAAA-MM-DD, validada no calendário. */
export const dataIsoSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD')
  .refine((v) => {
    const [a, m, d] = v.split('-').map(Number) as [number, number, number];
    const data = new Date(Date.UTC(a, m - 1, d));
    return data.getUTCFullYear() === a && data.getUTCMonth() === m - 1 && data.getUTCDate() === d;
  }, 'Data inválida');

// ---------- profissionais/{uid} ----------

export const profissionalDadosSchema = z.object({
  nome: texto(LIMITES.nome),
  /** Pode ficar vazio até o profissional preencher. */
  registroCrfa: z.string().trim().max(LIMITES.registroCrfa),
});
export const profissionalSchema = profissionalDadosSchema.extend({
  criadoEm: timestampSchema,
});

// ---------- pacientes/{pacienteId} ----------

export const pacienteDadosSchema = z.object({
  profissionalId: idSchema,
  /** Apelido em vez do nome completo (minimização de dados, LGPD). */
  apelido: texto(LIMITES.apelido),
  dataNascimento: dataIsoSchema,
  responsavelNome: texto(LIMITES.nome),
  responsavelContato: texto(LIMITES.contato),
});
export const pacienteSchema = pacienteDadosSchema.extend({
  criadoEm: timestampSchema,
});

// ---------- pacientes/{pacienteId}/consentimentos/{id} ----------

export const consentimentoDadosSchema = z.object({
  profissionalId: idSchema,
  versaoTermo: texto(LIMITES.versaoTermo),
  /** Nome de quem aceitou (o responsável). */
  aceitoPor: texto(LIMITES.nome),
  /** Caminho no Storage do termo assinado (digitalizado), se houver. */
  arquivoPath: z.string().nullable(),
});
export const consentimentoSchema = consentimentoDadosSchema.extend({
  aceitoEm: timestampSchema,
});

// ---------- testes/{testeId} e itens ----------

export const testeSchema = z.object({
  nome: texto(120),
  versao: texto(30),
  descricao: z.string().max(2000),
  ativo: z.boolean(),
});

export const estruturaAvaliadaSchema = z.object({
  posicao: posicaoSilabicaSchema,
  /** Fonema ou encontro avaliado (ex.: "k", "pɾ"). */
  segmento: z.string().min(1).max(8),
});

export const itemTesteSchema = z.object({
  ordem: z.number().int().min(1),
  palavra: texto(60),
  transcricaoEsperada: transcricaoSchema,
  imagemPath: z.string().min(1),
  estruturasAvaliadas: z.array(estruturaAvaliadaSchema),
});

// ---------- Ocorrências e resumo ----------

export const ocorrenciaSchema = z.object({
  processoCodigo: codigoProcessoSchema,
  /** Nulo quando o processo não se refere a uma posição (ex.: redução de sílaba). */
  posicao: posicaoSilabicaSchema.nullable(),
  /** Nulo em acréscimo. */
  fonemaEsperado: z.string().max(8).nullable(),
  /** Nulo em omissão. */
  fonemaProduzido: z.string().max(8).nullable(),
  origem: origemOcorrenciaSchema,
});

export const resumoProcessoSchema = z.object({
  processoCodigo: codigoProcessoSchema,
  ocorrencias: z.number().int().min(0),
  possibilidades: z.number().int().min(0),
  /** Porcentagem 0–100 (ocorrências / possibilidades). */
  produtividade: z.number().min(0).max(100),
  idadeSuperacaoMeses: z.number().int().min(0).nullable(),
  /** true quando a criança está acima da idade esperada de superação e o processo ocorre. */
  acimaDaIdadeEsperada: z.boolean().nullable(),
});

export const resumoAvaliacaoSchema = z.object({
  calculadoEm: timestampSchema,
  totalItens: z.number().int().min(0),
  itensRespondidos: z.number().int().min(0),
  itensPulados: z.number().int().min(0),
  processos: z.array(resumoProcessoSchema),
  /** Fonemas produzidos por posição. */
  inventario: z.record(posicaoSilabicaSchema, z.array(z.string())),
});

// ---------- avaliacoes/{avaliacaoId} ----------

export const avaliacaoDadosSchema = z.object({
  pacienteId: idSchema,
  profissionalId: idSchema,
  testeId: idSchema,
  itensSelecionados: z.array(idSchema).min(1).max(100).optional(),
  /** Consentimento que autorizou a gravação (verificado pelas Security Rules). */
  consentimentoId: idSchema,
  idadeNaAvaliacaoMeses: z.number().int().min(0).max(LIMITES.idadeMaximaMeses),
  status: statusAvaliacaoSchema,
  aplicadaEm: timestampSchema,
});
export const avaliacaoSchema = avaliacaoDadosSchema.extend({
  /** Calculado pela Cloud Function; nulo até o primeiro cálculo. */
  resumo: resumoAvaliacaoSchema.nullable().default(null),
});

// ---------- avaliacoes/{avaliacaoId}/respostas/{itemId} ----------

export const respostaDadosSchema = z.object({
  profissionalId: idSchema,
  audioPath: z.string().nullable(),
  pulado: z.boolean(),
  anotacaoFono: z.string().max(LIMITES.anotacaoFono).nullable(),
  /** Preenchido pelo serviço de análise (Fase 2). */
  transcricaoSugerida: transcricaoSchema.nullable(),
  confianca: z.number().min(0).max(1).nullable(),
  transcricaoFinal: transcricaoSchema.nullable(),
  revisado: z.boolean(),
  analiseStatus: analiseStatusSchema,
  ocorrencias: z.array(ocorrenciaSchema).max(LIMITES.ocorrenciasPorResposta),
});
export const respostaSchema = respostaDadosSchema.extend({
  atualizadoEm: timestampSchema,
});

// ---------- config ----------

export const configProcessosSchema = z.object({
  processos: z.array(
    z.object({
      codigo: codigoProcessoSchema,
      nome: texto(120),
      descricao: z.string().max(1000),
    }),
  ),
});

export const normaIdadeSchema = z.object({
  processoCodigo: codigoProcessoSchema,
  /** Idade (em meses) em que se espera a superação do processo; nulo se não houver referência. */
  idadeSuperacaoMeses: z.number().int().min(0).nullable(),
  fonte: texto(500),
});

export const configNormasIdadeSchema = z.object({
  /** true enquanto os valores não forem validados pela equipe com a referência adotada. */
  provisorio: z.boolean(),
  normas: z.array(normaIdadeSchema),
});

// ---------- Tipos ----------

export type ProfissionalDados = z.infer<typeof profissionalDadosSchema>;
export type Profissional = z.infer<typeof profissionalSchema>;
export type PacienteDados = z.infer<typeof pacienteDadosSchema>;
export type Paciente = z.infer<typeof pacienteSchema>;
export type ConsentimentoDados = z.infer<typeof consentimentoDadosSchema>;
export type Consentimento = z.infer<typeof consentimentoSchema>;
export type Teste = z.infer<typeof testeSchema>;
export type EstruturaAvaliada = z.infer<typeof estruturaAvaliadaSchema>;
export type ItemTeste = z.infer<typeof itemTesteSchema>;
export type Ocorrencia = z.infer<typeof ocorrenciaSchema>;
export type ResumoProcesso = z.infer<typeof resumoProcessoSchema>;
export type ResumoAvaliacao = z.infer<typeof resumoAvaliacaoSchema>;
export type AvaliacaoDados = z.infer<typeof avaliacaoDadosSchema>;
export type Avaliacao = z.infer<typeof avaliacaoSchema>;
export type RespostaDados = z.infer<typeof respostaDadosSchema>;
export type Resposta = z.infer<typeof respostaSchema>;
export type ConfigProcessos = z.infer<typeof configProcessosSchema>;
export type NormaIdade = z.infer<typeof normaIdadeSchema>;
export type ConfigNormasIdade = z.infer<typeof configNormasIdadeSchema>;
