import { describe, expect, it } from 'vitest';
import { ErroFonema, chaveDoErro } from './erros';

describe('chaveDoErro', () => {
  it('usa a chave de um erro do app', () => {
    expect(chaveDoErro(new ErroFonema('erro.linkExpirado'))).toBe('erro.linkExpirado');
  });

  it('traduz códigos do Firebase Auth', () => {
    expect(chaveDoErro({ code: 'auth/invalid-credential' })).toBe('erro.credenciais');
    expect(chaveDoErro({ code: 'auth/too-many-requests' })).toBe('erro.muitasTentativas');
    expect(chaveDoErro({ code: 'auth/expired-action-code' })).toBe('erro.linkExpirado');
    expect(chaveDoErro({ code: 'auth/invalid-action-code' })).toBe('erro.linkInvalido');
    expect(chaveDoErro({ code: 'auth/network-request-failed' })).toBe('erro.rede');
  });

  it('reconhece falta de conexão que chega como erro interno', () => {
    const erro = {
      code: 'auth/internal-error',
      message: 'An internal error has occurred. [ Failed to connect to /10.0.2.2:9099 ]',
    };
    expect(chaveDoErro(erro)).toBe('erro.rede');
    expect(chaveDoErro({ code: 'firestore/unavailable' })).toBe('erro.rede');
  });

  it('cai na mensagem genérica quando não reconhece o erro', () => {
    expect(chaveDoErro({ code: 'auth/internal-error', message: 'boom' })).toBe('erro.generico');
    expect(chaveDoErro(undefined)).toBe('erro.generico');
  });
});
