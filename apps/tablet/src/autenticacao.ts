import NetInfo from '@react-native-community/netinfo';
import {
  GoogleSignin,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import {
  GoogleAuthProvider,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  setLanguageCode,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut,
  verifyPasswordResetCode,
  type User,
} from '@react-native-firebase/auth';
import { pastaRevisao } from './aplicacoes';
import { ErroFonema, chaveDoErro } from './erros';
import { auth, googleWebClientId } from './firebase';
import type { Chave } from './i18n-textos';
import type { Idioma } from './preferencias-modelo';

if (googleWebClientId) GoogleSignin.configure({ webClientId: googleWebClientId });

export type Metodo = 'senha' | 'google' | 'ambos';

export function metodoDeEntrada(user: User): Metodo {
  const provedores = user.providerData.map(({ providerId }) => providerId);
  const google = provedores.includes('google.com');
  const senha = provedores.includes('password');
  if (google && senha) return 'ambos';
  return google ? 'google' : 'senha';
}

/** E-mails do Firebase (redefinição de senha) no idioma escolhido no app. */
export function definirIdiomaDosEmails(idioma: Idioma) {
  void setLanguageCode(auth, idioma === 'en-US' ? 'en' : 'pt-BR').catch(() => undefined);
}

/** Sem rede, avisa na hora em vez de esperar o tempo limite do Firebase. */
async function exigirConexao() {
  const estado = await NetInfo.fetch();
  if (estado.isConnected === false) throw new ErroFonema('erro.rede');
}

export async function entrarComEmail(email: string, senha: string) {
  await exigirConexao();
  await signInWithEmailAndPassword(auth, email.trim(), senha);
}

export async function criarConta(email: string, senha: string) {
  await exigirConexao();
  await createUserWithEmailAndPassword(auth, email.trim(), senha);
}

/** Retorna false se a pessoa cancelou a escolha da conta Google. */
export async function entrarComGoogle(): Promise<boolean> {
  if (!googleWebClientId) throw new ErroFonema('erro.googleIndisponivel');
  await exigirConexao();
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const resposta = await GoogleSignin.signIn();
    if (!isSuccessResponse(resposta)) return false;
    if (!resposta.data.idToken) throw new ErroFonema('erro.googleRecusou');
    await signInWithCredential(auth, GoogleAuthProvider.credential(resposta.data.idToken));
    return true;
  } catch (e) {
    const codigo = typeof e === 'object' && e && 'code' in e ? e.code : undefined;
    if (codigo === statusCodes.SIGN_IN_CANCELLED) return false;
    if (codigo === statusCodes.PLAY_SERVICES_NOT_AVAILABLE)
      throw new ErroFonema('erro.googleServicos');
    if (codigo === 'auth/invalid-credential') throw new ErroFonema('erro.googleRecusou');
    throw e;
  }
}

/**
 * Envia o link de redefinição. Para não revelar se o e-mail tem conta, só
 * falhas de rede e de limite chegam à tela; o resto mostra a mesma mensagem neutra.
 */
export async function pedirRedefinicao(email: string): Promise<void> {
  await exigirConexao();
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (e) {
    const chave = chaveDoErro(e);
    const visiveis: Chave[] = ['erro.rede', 'erro.muitasTentativas', 'erro.emailInvalido'];
    if (visiveis.includes(chave)) throw new ErroFonema(chave);
  }
}

/** Valida o código do link e devolve o e-mail da conta. */
export async function verificarCodigo(codigo: string) {
  await exigirConexao();
  return verifyPasswordResetCode(auth, codigo);
}

export async function salvarNovaSenha(codigo: string, senha: string) {
  await exigirConexao();
  await confirmPasswordReset(auth, codigo, senha);
}

/**
 * Encerra a sessão. Rascunhos e envios pendentes continuam no aparelho, guardados
 * sob o identificador da conta, e só reaparecem quando ela entrar de novo.
 * As cópias de áudio já enviadas são apagadas (estão no servidor).
 */
export async function sairDaConta(user: User) {
  if (googleWebClientId && metodoDeEntrada(user) !== 'senha')
    await GoogleSignin.signOut().catch(() => undefined);
  try {
    const pasta = pastaRevisao(user.uid);
    if (pasta.exists) pasta.delete();
  } catch {
    // Sem a limpeza, a conta continua protegida pelo filtro por uid.
  }
  await signOut(auth);
}
