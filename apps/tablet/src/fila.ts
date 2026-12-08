export interface Gravação {
  itemId: string;
  arquivo: string | null;
  anotacao: string | null;
  pulado: boolean;
}

export interface Aplicacao {
  id: string;
  uid: string;
  pacienteId: string;
  consentimentoId: string;
  testeId: string;
  idade: number;
  iniciada: number;
  itens: { id: string; imagem: string }[];
  respostas: Record<string, Gravação>;
  enviados: string[];
  finalizada: boolean;
}

interface Operacoes {
  preparar: (aplicacao: Aplicacao) => Promise<'enviar' | 'sincronizada'>;
  enviar: (aplicacao: Aplicacao, gravacao: Gravação) => Promise<void>;
  marcar: (aplicacao: Aplicacao) => void;
  concluir: (aplicacao: Aplicacao) => Promise<void>;
}

export async function sincronizarAplicacao(aplicacao: Aplicacao, op: Operacoes) {
  if (!aplicacao.finalizada || aplicacao.itens.some(({ id }) => !aplicacao.respostas[id])) {
    throw new Error('A aplicação precisa ser finalizada antes do envio.');
  }
  if ((await op.preparar(aplicacao)) === 'sincronizada') return;
  let progresso = aplicacao;
  for (const { id } of aplicacao.itens) {
    if (progresso.enviados.includes(id)) continue;
    const resposta = aplicacao.respostas[id];
    if (!resposta) throw new Error('Resposta ausente.');
    await op.enviar(aplicacao, resposta);
    progresso = { ...progresso, enviados: [...progresso.enviados, id] };
    op.marcar(progresso);
  }
  await op.concluir(progresso);
}

export function atrasoTentativa(tentativa: number) {
  return Math.min(60_000, 2_000 * 2 ** Math.max(0, tentativa - 1));
}
