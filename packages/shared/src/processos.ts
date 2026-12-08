/**
 * Processos fonológicos reconhecidos pelo sistema.
 * Os códigos são estáveis: são gravados nas ocorrências e usados pelo motor de regras (Python).
 */
export const CODIGOS_PROCESSOS = [
  'reducao_silaba',
  'harmonia_consonantal',
  'plosivacao_fricativas',
  'posteriorizacao_velar',
  'posteriorizacao_palatal',
  'frontalizacao_velares',
  'frontalizacao_palatal',
  'simplificacao_liquida',
  'simplificacao_encontro_consonantal',
  'simplificacao_consoante_final',
  'sonorizacao_plosivas',
  'sonorizacao_fricativas',
  'ensurdecimento_plosivas',
  'ensurdecimento_fricativas',
  'outros',
] as const;

export type CodigoProcesso = (typeof CODIGOS_PROCESSOS)[number];

export interface ProcessoFonologico {
  codigo: CodigoProcesso;
  nome: string;
  descricao: string;
}

export const PROCESSOS_FONOLOGICOS: readonly ProcessoFonologico[] = [
  {
    codigo: 'reducao_silaba',
    nome: 'Redução de sílaba',
    descricao: 'Omissão de uma ou mais sílabas da palavra.',
  },
  {
    codigo: 'harmonia_consonantal',
    nome: 'Harmonia consonantal',
    descricao: 'Uma consoante da palavra passa a ter traços de outra consoante da mesma palavra.',
  },
  {
    codigo: 'plosivacao_fricativas',
    nome: 'Plosivação de fricativas',
    descricao: 'Fricativa produzida como plosiva (ex.: sapo > tapo).',
  },
  {
    codigo: 'posteriorizacao_velar',
    nome: 'Posteriorização para velar',
    descricao: 'Consoante anterior produzida como velar.',
  },
  {
    codigo: 'posteriorizacao_palatal',
    nome: 'Posteriorização para palatal',
    descricao: 'Fricativa alveolar produzida como palatal.',
  },
  {
    codigo: 'frontalizacao_velares',
    nome: 'Frontalização de velares',
    descricao: 'Plosiva velar produzida como alveolar ou labial (ex.: carro > tarro).',
  },
  {
    codigo: 'frontalizacao_palatal',
    nome: 'Frontalização de palatal',
    descricao: 'Fricativa palatal produzida como alveolar (ex.: chave > save).',
  },
  {
    codigo: 'simplificacao_liquida',
    nome: 'Simplificação de líquida',
    descricao:
      'Líquida omitida ou substituída por outra líquida ou por semivogal (ex.: palhaço > payaso).',
  },
  {
    codigo: 'simplificacao_encontro_consonantal',
    nome: 'Simplificação de encontro consonantal',
    descricao:
      'Omissão de um elemento do encontro ou vogal inserida entre eles (ex.: prato > pato, prato > parato).',
  },
  {
    codigo: 'simplificacao_consoante_final',
    nome: 'Simplificação de consoante final',
    descricao: 'Omissão da consoante em posição de coda (ex.: porta > pota).',
  },
  {
    codigo: 'sonorizacao_plosivas',
    nome: 'Sonorização de plosivas',
    descricao: 'Plosiva surda produzida como sonora.',
  },
  {
    codigo: 'sonorizacao_fricativas',
    nome: 'Sonorização de fricativas',
    descricao: 'Fricativa surda produzida como sonora.',
  },
  {
    codigo: 'ensurdecimento_plosivas',
    nome: 'Ensurdecimento de plosivas',
    descricao: 'Plosiva sonora produzida como surda.',
  },
  {
    codigo: 'ensurdecimento_fricativas',
    nome: 'Ensurdecimento de fricativas',
    descricao: 'Fricativa sonora produzida como surda.',
  },
  {
    codigo: 'outros',
    nome: 'Outros',
    descricao: 'Alterações que não se encaixam nos processos acima.',
  },
];
