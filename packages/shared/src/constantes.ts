/** Região de todos os recursos (LGPD: dados no Brasil). */
export const REGIAO = 'southamerica-east1';

/** Nomes das coleções do Firestore. */
export const COLECOES = {
  profissionais: 'profissionais',
  pacientes: 'pacientes',
  consentimentos: 'consentimentos',
  testes: 'testes',
  itens: 'itens',
  avaliacoes: 'avaliacoes',
  respostas: 'respostas',
  config: 'config',
} as const;

/** IDs dos documentos da coleção config. */
export const DOCS_CONFIG = {
  processos: 'processos',
  normasIdade: 'normasIdade',
} as const;

export const ROLES = ['profissional', 'admin'] as const;
export type Role = (typeof ROLES)[number];

export const STATUS_AVALIACAO = [
  'em_andamento',
  'aguardando_analise',
  'em_revisao',
  'concluida',
] as const;
export type StatusAvaliacao = (typeof STATUS_AVALIACAO)[number];

export const ANALISE_STATUS = ['pendente', 'processando', 'concluida', 'erro'] as const;
export type AnaliseStatus = (typeof ANALISE_STATUS)[number];

/** Posição do segmento na sílaba/palavra, usada na classificação das diferenças. */
export const POSICOES_SILABICAS = [
  'onset_inicial',
  'onset_medial',
  'coda_medial',
  'coda_final',
] as const;
export type PosicaoSilabica = (typeof POSICOES_SILABICAS)[number];

export const ORIGENS_OCORRENCIA = ['sistema', 'fono'] as const;
export type OrigemOcorrencia = (typeof ORIGENS_OCORRENCIA)[number];

/** Limites usados nos schemas e espelhados nas Security Rules. */
export const LIMITES = {
  apelido: 60,
  nome: 120,
  contato: 120,
  registroCrfa: 30,
  versaoTermo: 30,
  anotacaoFono: 500,
  transcricao: 64,
  ocorrenciasPorResposta: 50,
  idadeMaximaMeses: 216,
  /** Tamanho máximo de um áudio de palavra (WAV 16 kHz mono 16 bits ≈ 32 kB/s). */
  audioBytes: 20 * 1024 * 1024,
  imagemBytes: 5 * 1024 * 1024,
  consentimentoBytes: 10 * 1024 * 1024,
} as const;

/** Formato de gravação exigido no tablet. */
export const FORMATO_AUDIO = {
  extensao: 'wav',
  contentType: 'audio/wav',
  taxaAmostragemHz: 16_000,
  canais: 1,
  bitsPorAmostra: 16,
} as const;

export type ExtensaoConsentimento = 'pdf' | 'jpg' | 'png';

/** Caminhos do Cloud Storage (devem bater com storage.rules). */
export const caminhos = {
  audio: (profissionalId: string, avaliacaoId: string, itemId: string): string =>
    `audios/${profissionalId}/${avaliacaoId}/${itemId}.${FORMATO_AUDIO.extensao}`,
  imagemItem: (testeId: string, itemId: string): string => `testes/${testeId}/${itemId}.png`,
  consentimento: (
    profissionalId: string,
    pacienteId: string,
    consentimentoId: string,
    extensao: ExtensaoConsentimento = 'pdf',
  ): string => `consentimentos/${profissionalId}/${pacienteId}/${consentimentoId}.${extensao}`,
} as const;
