import type { Chave } from './i18n-textos';

/** Erro do app com a chave da mensagem traduzida. */
export class ErroFonema extends Error {
  constructor(readonly chave: Chave) {
    super(chave);
    this.name = 'ErroFonema';
  }
}

function codigo(e: unknown) {
  return typeof e === 'object' && e && 'code' in e ? String(e.code) : '';
}

function mensagem(e: unknown) {
  return typeof e === 'object' && e && 'message' in e ? String(e.message) : '';
}

// Alguns erros de conexão chegam do SDK nativo como "internal-error" ou "unknown",
// só com a causa na mensagem (ex.: "Failed to connect to /10.0.2.2:9099").
const semConexao =
  /failed to connect|unable to resolve host|network is unreachable|connection (refused|reset)|timed? ?out/iu;

const porCodigo: [string, Chave][] = [
  ['auth/invalid-credential', 'erro.credenciais'],
  ['auth/wrong-password', 'erro.credenciais'],
  ['auth/user-not-found', 'erro.credenciais'],
  ['auth/invalid-login-credentials', 'erro.credenciais'],
  ['auth/email-already-in-use', 'erro.emailEmUso'],
  ['auth/weak-password', 'erro.senhaFraca'],
  ['auth/password-does-not-meet-requirements', 'erro.senhaFraca'],
  ['auth/invalid-email', 'erro.emailInvalido'],
  ['auth/missing-email', 'erro.emailInvalido'],
  ['auth/too-many-requests', 'erro.muitasTentativas'],
  ['auth/quota-exceeded', 'erro.muitasTentativas'],
  ['auth/user-disabled', 'erro.contaDesativada'],
  ['auth/expired-action-code', 'erro.linkExpirado'],
  ['auth/invalid-action-code', 'erro.linkInvalido'],
  ['auth/requires-recent-login', 'erro.reautenticar'],
  ['auth/account-exists-with-different-credential', 'erro.googleOutroMetodo'],
  ['auth/network-request-failed', 'erro.rede'],
];

/** Converte um erro do Firebase, do app ou desconhecido na chave da mensagem. */
export function chaveDoErro(e: unknown): Chave {
  if (e instanceof ErroFonema) return e.chave;
  const c = codigo(e);
  const conhecido = porCodigo.find(([prefixo]) => c === prefixo);
  if (conhecido) return conhecido[1];
  if (c.endsWith('permission-denied')) return 'erro.permissao';
  if (c.includes('network') || c.endsWith('unavailable') || c.endsWith('deadline-exceeded'))
    return 'erro.rede';
  if (semConexao.test(mensagem(e))) return 'erro.rede';
  if (c.endsWith('resource-exhausted')) return 'erro.muitasTentativas';
  return 'erro.generico';
}
