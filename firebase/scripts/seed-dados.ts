/**
 * Dados do seed para o ambiente LOCAL (Emulator Suite).
 *
 * Direitos autorais: palavras de exemplo e figuras provisórias do OpenMoji.
 * Nenhum item, figura ou protocolo de teste publicado (ex.: ABFW) é reproduzido.
 * As imagens oficiais, quando houver licença, são enviadas pelo administrador.
 */
import type { CodigoProcesso, EstruturaAvaliada, Role } from '@fono/shared';

// ---------- Usuários de teste (somente emulador) ----------

export interface UsuarioSeed {
  uid: string;
  email: string;
  senha: string;
  nome: string;
  registroCrfa: string;
  role: Role;
}

/** Senha de teste usada por todos os usuários do emulador. Nunca use em produção. */
export const SENHA_TESTE = 'senha-teste-123';

export const USUARIOS: UsuarioSeed[] = [
  {
    uid: 'admin-demo',
    email: 'admin@exemplo.test',
    senha: SENHA_TESTE,
    nome: 'Administração (demo)',
    registroCrfa: '',
    role: 'admin',
  },
  {
    uid: 'fono-demo-1',
    email: 'fono1@exemplo.test',
    senha: SENHA_TESTE,
    nome: 'Fonoaudióloga Demo 1',
    registroCrfa: '2-00000',
    role: 'profissional',
  },
  {
    uid: 'fono-demo-2',
    email: 'fono2@exemplo.test',
    senha: SENHA_TESTE,
    nome: 'Fonoaudiólogo Demo 2',
    registroCrfa: '2-00001',
    role: 'profissional',
  },
];

// ---------- Teste de exemplo ----------

export const TESTE_EXEMPLO = {
  id: 'exemplo-v2',
  nome: 'Teste de nomeação de exemplo',
  versao: '2.0-provisorio',
  descricao:
    'Teste provisório com palavras de exemplo e figuras simples, para desenvolvimento. ' +
    'Não substitui um teste padronizado.',
  ativo: true,
};

export interface ItemSeed {
  id: string;
  palavra: string;
  transcricaoEsperada: string;
  estruturasAvaliadas: EstruturaAvaliada[];
}

const oi = (segmento: string): EstruturaAvaliada => ({ posicao: 'onset_inicial', segmento });
const om = (segmento: string): EstruturaAvaliada => ({ posicao: 'onset_medial', segmento });
const cm = (segmento: string): EstruturaAvaliada => ({ posicao: 'coda_medial', segmento });
const cf = (segmento: string): EstruturaAvaliada => ({ posicao: 'coda_final', segmento });

/** Ordem = posição no array. Transcrições na convenção de packages/shared/src/fonemas.ts. */
export const ITENS_EXEMPLO: ItemSeed[] = [
  {
    id: 'carro',
    palavra: 'carro',
    transcricaoEsperada: 'ˈka.Ro',
    estruturasAvaliadas: [oi('k'), om('R')],
  },
  {
    id: 'sapo',
    palavra: 'sapo',
    transcricaoEsperada: 'ˈsa.po',
    estruturasAvaliadas: [oi('s'), om('p')],
  },
  {
    id: 'prato',
    palavra: 'prato',
    transcricaoEsperada: 'ˈpɾa.to',
    estruturasAvaliadas: [oi('pɾ'), om('t')],
  },
  {
    id: 'chave',
    palavra: 'chave',
    transcricaoEsperada: 'ˈʃa.ve',
    estruturasAvaliadas: [oi('ʃ'), om('v')],
  },
  {
    id: 'palhaco',
    palavra: 'palhaço',
    transcricaoEsperada: 'pa.ˈʎa.so',
    estruturasAvaliadas: [oi('p'), om('ʎ'), om('s')],
  },
  {
    id: 'cruz',
    palavra: 'cruz',
    transcricaoEsperada: 'ˈkɾus',
    estruturasAvaliadas: [oi('kɾ'), cf('s')],
  },
  {
    id: 'zebra',
    palavra: 'zebra',
    transcricaoEsperada: 'ˈze.bɾa',
    estruturasAvaliadas: [oi('z'), om('bɾ')],
  },
  {
    id: 'bola',
    palavra: 'bola',
    transcricaoEsperada: 'ˈbɔ.la',
    estruturasAvaliadas: [oi('b'), om('l')],
  },
  {
    id: 'faca',
    palavra: 'faca',
    transcricaoEsperada: 'ˈfa.ka',
    estruturasAvaliadas: [oi('f'), om('k')],
  },
  {
    id: 'gato',
    palavra: 'gato',
    transcricaoEsperada: 'ˈga.to',
    estruturasAvaliadas: [oi('g'), om('t')],
  },
  {
    id: 'dedo',
    palavra: 'dedo',
    transcricaoEsperada: 'ˈde.do',
    estruturasAvaliadas: [oi('d'), om('d')],
  },
  {
    id: 'vaca',
    palavra: 'vaca',
    transcricaoEsperada: 'ˈva.ka',
    estruturasAvaliadas: [oi('v'), om('k')],
  },
  {
    id: 'jacare',
    palavra: 'jacaré',
    transcricaoEsperada: 'ʒa.ka.ˈɾɛ',
    estruturasAvaliadas: [oi('ʒ'), om('k'), om('ɾ')],
  },
  {
    id: 'casa',
    palavra: 'casa',
    transcricaoEsperada: 'ˈka.za',
    estruturasAvaliadas: [oi('k'), om('z')],
  },
  {
    id: 'livro',
    palavra: 'livro',
    transcricaoEsperada: 'ˈli.vɾo',
    estruturasAvaliadas: [oi('l'), om('vɾ')],
  },
  {
    id: 'flor',
    palavra: 'flor',
    transcricaoEsperada: 'ˈfloɾ',
    estruturasAvaliadas: [oi('fl'), cf('ɾ')],
  },
  {
    id: 'porta',
    palavra: 'porta',
    transcricaoEsperada: 'ˈpɔɾ.ta',
    estruturasAvaliadas: [oi('p'), cm('ɾ'), om('t')],
  },
  {
    id: 'telefone',
    palavra: 'telefone',
    transcricaoEsperada: 'te.le.ˈfɔ.ne',
    estruturasAvaliadas: [oi('t'), om('l'), om('f'), om('n')],
  },
  {
    id: 'maca',
    palavra: 'maçã',
    transcricaoEsperada: 'ma.ˈsã',
    estruturasAvaliadas: [oi('m'), om('s')],
  },
  {
    id: 'banana',
    palavra: 'banana',
    transcricaoEsperada: 'ba.ˈna.na',
    estruturasAvaliadas: [oi('b'), om('n')],
  },
  { id: 'uva', palavra: 'uva', transcricaoEsperada: 'ˈu.va', estruturasAvaliadas: [om('v')] },
  {
    id: 'cenoura',
    palavra: 'cenoura',
    transcricaoEsperada: 'se.ˈnow.ɾa',
    estruturasAvaliadas: [oi('s'), om('n'), om('ɾ')],
  },
  {
    id: 'pato',
    palavra: 'pato',
    transcricaoEsperada: 'ˈpa.to',
    estruturasAvaliadas: [oi('p'), om('t')],
  },
  {
    id: 'peixe',
    palavra: 'peixe',
    transcricaoEsperada: 'ˈpej.ʃe',
    estruturasAvaliadas: [oi('p'), om('ʃ')],
  },
  {
    id: 'tartaruga',
    palavra: 'tartaruga',
    transcricaoEsperada: 'taɾ.ta.ˈɾu.ga',
    estruturasAvaliadas: [oi('t'), cm('ɾ'), om('ɾ'), om('g')],
  },
  {
    id: 'elefante',
    palavra: 'elefante',
    transcricaoEsperada: 'e.le.ˈfã.te',
    estruturasAvaliadas: [om('l'), om('f'), om('t')],
  },
  {
    id: 'unicornio',
    palavra: 'unicórnio',
    transcricaoEsperada: 'u.ni.ˈkɔɾ.njo',
    estruturasAvaliadas: [om('n'), om('k'), cm('ɾ')],
  },
  {
    id: 'bicicleta',
    palavra: 'bicicleta',
    transcricaoEsperada: 'bi.si.ˈklɛ.ta',
    estruturasAvaliadas: [oi('b'), om('s'), om('kl'), om('t')],
  },
  { id: 'trem', palavra: 'trem', transcricaoEsperada: 'ˈtɾẽj', estruturasAvaliadas: [oi('tɾ')] },
  {
    id: 'navio',
    palavra: 'navio',
    transcricaoEsperada: 'na.ˈvi.o',
    estruturasAvaliadas: [oi('n'), om('v')],
  },
];

export const FIGURAS_OPENMOJI: Readonly<Record<string, string>> = {
  carro: '1F697',
  sapo: '1F438',
  prato: '1F37D',
  chave: '1F511',
  palhaco: '1F921',
  cruz: '271D',
  zebra: '1F993',
  bola: '26BD',
  faca: '1F52A',
  gato: '1F408',
  dedo: '1F446',
  vaca: '1F404',
  jacare: '1F40A',
  casa: '1F3E0',
  livro: '1F4D5',
  flor: '1F33C',
  porta: '1F6AA',
  telefone: '260E',
  maca: '1F34E',
  banana: '1F34C',
  uva: '1F347',
  cenoura: '1F955',
  pato: '1F986',
  peixe: '1F41F',
  tartaruga: '1F422',
  elefante: '1F418',
  unicornio: '1F984',
  bicicleta: '1F6B2',
  trem: '1F682',
  navio: '1F6A2',
};

// ---------- Normas de idade (PROVISÓRIAS) ----------

/**
 * ATENÇÃO: valores PROVISÓRIOS, apenas para o painel ter o que comparar durante o
 * desenvolvimento. A equipe deve substituí-los pelos da referência adotada e citar a fonte.
 */
export const FONTE_PROVISORIA =
  'PROVISÓRIO: valor de exemplo para desenvolvimento; validar com a referência adotada pela equipe.';

export const NORMAS_PROVISORIAS: Record<CodigoProcesso, number | null> = {
  reducao_silaba: 30,
  harmonia_consonantal: 30,
  plosivacao_fricativas: 30,
  posteriorizacao_velar: 30,
  posteriorizacao_palatal: 30,
  frontalizacao_velares: 42,
  frontalizacao_palatal: 54,
  simplificacao_liquida: 60,
  simplificacao_encontro_consonantal: 84,
  simplificacao_consoante_final: 84,
  sonorizacao_plosivas: 36,
  sonorizacao_fricativas: 36,
  ensurdecimento_plosivas: 36,
  ensurdecimento_fricativas: 36,
  outros: null,
};

// ---------- Paciente de exemplo (dados fictícios) ----------

export const PACIENTE_EXEMPLO = {
  id: 'paciente-demo-1',
  profissionalUid: 'fono-demo-1',
  apelido: 'Lia',
  dataNascimento: '2021-05-10',
  responsavelNome: 'Responsável Fictício',
  responsavelContato: '(11) 90000-0000',
  consentimentoId: 'consentimento-demo-1',
  versaoTermo: '2026-12',
};
