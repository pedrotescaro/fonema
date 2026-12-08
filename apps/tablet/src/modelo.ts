/**
 * Regras puras de apresentação: datas, idade, estados de conexão e de avaliação.
 * Sem React Native, para serem testadas no Vitest.
 */
import type { StatusAvaliacao } from '@fono/shared';
import type { Aplicacao } from './fila';
import type { Chave, Tradutor } from './i18n-textos';
import type { Idioma } from './preferencias-modelo';

// ---------- Datas de nascimento ----------

/** Insere as barras enquanto a data é digitada (8 dígitos no máximo). */
export function mascararData(texto: string) {
  const d = texto.replace(/\D/gu, '').slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/** Converte DD/MM/AAAA (pt-BR) ou MM/DD/YYYY (en-US) em AAAA-MM-DD; null se inválida. */
export function dataParaIso(texto: string, idioma: Idioma): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/u.exec(texto.trim());
  if (!m) return null;
  const [, a, b, ano] = m as unknown as [string, string, string, string];
  const [dia, mes] = idioma === 'en-US' ? [b, a] : [a, b];
  const data = new Date(Date.UTC(Number(ano), Number(mes) - 1, Number(dia)));
  if (
    data.getUTCFullYear() !== Number(ano) ||
    data.getUTCMonth() !== Number(mes) - 1 ||
    data.getUTCDate() !== Number(dia)
  )
    return null;
  return `${ano}-${mes}-${dia}`;
}

/** Mostra AAAA-MM-DD no formato do idioma. */
export function isoParaData(iso: string, idioma: Idioma) {
  const [ano, mes, dia] = iso.split('-');
  if (!ano || !mes || !dia) return iso;
  return idioma === 'en-US' ? `${mes}/${dia}/${ano}` : `${dia}/${mes}/${ano}`;
}

/** "5 anos e 3 meses" / "5 years and 3 months". */
export function descreverIdade(meses: number, t: Tradutor) {
  const anos = Math.floor(meses / 12);
  const resto = meses % 12;
  const textoAnos = t.plural('idade.anos', anos);
  const textoMeses = t.plural('idade.meses', resto);
  if (!anos) return textoMeses;
  if (!resto) return textoAnos;
  return t('idade.e', { a: textoAnos, b: textoMeses });
}

// ---------- Conexão e fila ----------

export type EstadoConexao = 'online' | 'semConexao' | 'sincronizando' | 'pendente';

export function estadoConexao({
  conectado,
  fase,
  pendentes,
}: {
  conectado: boolean;
  fase: 'parado' | 'enviando' | 'pendente';
  pendentes: number;
}): EstadoConexao {
  if (conectado && fase === 'enviando') return 'sincronizando';
  if (!conectado) return 'semConexao';
  if (pendentes > 0) return 'pendente';
  return 'online';
}

export const rotuloConexao: Record<EstadoConexao, Chave> = {
  online: 'status.online',
  semConexao: 'status.semConexao',
  sincronizando: 'status.sincronizando',
  pendente: 'status.pendente',
};

// ---------- Avaliações (locais e enviadas) ----------

export type SituacaoAvaliacao =
  'rascunho' | 'pendente' | 'enviando' | 'emAndamento' | 'aguardando' | 'emRevisao' | 'concluida';

export const rotuloSituacao: Record<SituacaoAvaliacao, Chave> = {
  rascunho: 'st.rascunho',
  pendente: 'st.pendente',
  enviando: 'st.enviando',
  emAndamento: 'st.emAndamento',
  aguardando: 'st.aguardando',
  emRevisao: 'st.emRevisao',
  concluida: 'st.concluida',
};

export interface AvaliacaoRemotaResumo {
  id: string;
  pacienteId: string;
  testeId: string;
  status: StatusAvaliacao;
  aplicadaEm: number;
  total: number;
}

export interface LinhaAvaliacao {
  id: string;
  pacienteId: string;
  testeId: string;
  data: number;
  situacao: SituacaoAvaliacao;
  total: number;
  /** Figuras respondidas (gravadas ou puladas); só conhecida para as locais. */
  feitas: number | null;
  /** Gravações disponíveis neste aparelho; só conhecida para as locais. */
  gravacoes: number | null;
  local?: Aplicacao;
}

const situacaoRemota: Record<StatusAvaliacao, SituacaoAvaliacao> = {
  em_andamento: 'emAndamento',
  aguardando_analise: 'aguardando',
  em_revisao: 'emRevisao',
  concluida: 'concluida',
};

/**
 * Junta as aplicações guardadas no aparelho com as já enviadas.
 * Enquanto a cópia local existir, ela manda: o envio ainda não terminou.
 */
export function juntarAvaliacoes(
  locais: Aplicacao[],
  remotas: AvaliacaoRemotaResumo[],
  enviando: boolean,
): LinhaAvaliacao[] {
  const linhas = new Map<string, LinhaAvaliacao>();
  for (const r of remotas)
    linhas.set(r.id, {
      id: r.id,
      pacienteId: r.pacienteId,
      testeId: r.testeId,
      data: r.aplicadaEm,
      situacao: situacaoRemota[r.status],
      total: r.total,
      feitas: null,
      gravacoes: null,
    });
  for (const a of locais) {
    const respostas = Object.values(a.respostas);
    linhas.set(a.id, {
      id: a.id,
      pacienteId: a.pacienteId,
      testeId: a.testeId,
      data: a.iniciada,
      situacao: !a.finalizada ? 'rascunho' : enviando ? 'enviando' : 'pendente',
      total: a.itens.length,
      feitas: respostas.length,
      gravacoes: respostas.filter((r) => r.arquivo).length,
      local: a,
    });
  }
  return [...linhas.values()].sort((x, y) => y.data - x.data);
}

export type FiltroAvaliacao = 'todas' | 'aparelho' | 'revisao' | 'concluidas';

export function filtrarAvaliacoes(linhas: LinhaAvaliacao[], filtro: FiltroAvaliacao) {
  if (filtro === 'aparelho') return linhas.filter((l) => l.local);
  if (filtro === 'revisao')
    return linhas.filter((l) => !l.local && ['aguardando', 'emRevisao'].includes(l.situacao));
  if (filtro === 'concluidas') return linhas.filter((l) => l.situacao === 'concluida');
  return linhas;
}

/** Extrai o código de redefinição de um link do Firebase ou aceita o código puro. */
export function codigoDoLink(texto: string): string | null {
  const limpo = texto.trim();
  const m = /[?&]oobCode=([^&#\s]+)/u.exec(limpo);
  if (m?.[1]) return decodeURIComponent(m[1]);
  return /^[\w-]{20,}$/u.test(limpo) ? limpo : null;
}

export function emailValido(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email.trim());
}

/** Normaliza para busca sem acentos e sem diferença de maiúsculas. */
export function normalizar(texto: string) {
  return texto.normalize('NFD').replace(/[̀-ͯ]/gu, '').toLowerCase().trim();
}
