import { describe, expect, it } from 'vitest';
import { ErroFonema, chaveDoErro } from './erros';
import type { Aplicacao } from './fila';
import { criarTradutor, textos } from './i18n-textos';
import {
  codigoDoLink,
  dataParaIso,
  descreverIdade,
  emailValido,
  estadoConexao,
  filtrarAvaliacoes,
  isoParaData,
  juntarAvaliacoes,
  mascararData,
  normalizar,
} from './modelo';
import { preferenciasPadrao, validarPreferencias } from './preferencias-modelo';

const local = (parcial: Partial<Aplicacao>): Aplicacao => ({
  id: 'a1',
  uid: 'fono',
  pacienteId: 'p1',
  consentimentoId: 'c',
  testeId: 't',
  idade: 60,
  iniciada: 2000,
  itens: [
    { id: 'carro', imagem: 'x' },
    { id: 'sapo', imagem: 'y' },
  ],
  respostas: {
    carro: { itemId: 'carro', arquivo: 'file:///carro.wav', anotacao: null, pulado: false },
  },
  enviados: [],
  finalizada: false,
  ...parcial,
});

describe('idiomas', () => {
  it('tem as mesmas chaves, sem textos vazios, nos dois idiomas', () => {
    const pt = Object.keys(textos['pt-BR']).sort();
    const en = Object.keys(textos['en-US']).sort();
    expect(en).toEqual(pt);
    for (const idioma of ['pt-BR', 'en-US'] as const)
      for (const [chave, valor] of Object.entries(textos[idioma]))
        expect(valor.trim(), `${idioma}:${chave}`).not.toBe('');
  });

  it('usa as mesmas variáveis nos dois idiomas', () => {
    const variaveis = (s: string) => [...s.matchAll(/\{(\w+)\}/gu)].map((m) => m[1]).sort();
    for (const [chave, valor] of Object.entries(textos['pt-BR']))
      expect(variaveis(textos['en-US'][chave as keyof (typeof textos)['en-US']]), chave).toEqual(
        variaveis(valor),
      );
  });

  it('interpola, pluraliza e traduz estados da fila', () => {
    const pt = criarTradutor('pt-BR');
    const en = criarTradutor('en-US');
    expect(pt('status.pendente')).toBe('Envio pendente');
    expect(en('status.pendente')).toBe('Upload pending');
    expect(pt.plural('fila.aguardando', 1)).toBe('1 aplicação aguardando envio');
    expect(en.plural('fila.aguardando', 3)).toBe('3 sessions waiting to upload');
    expect(pt('aplicar.figura', { atual: 2, total: 10 })).toBe('Figura 2 de 10');
  });

  it('descreve a idade nos dois idiomas', () => {
    expect(descreverIdade(63, criarTradutor('pt-BR'))).toBe('5 anos e 3 meses');
    expect(descreverIdade(13, criarTradutor('en-US'))).toBe('1 year and 1 month');
    expect(descreverIdade(24, criarTradutor('pt-BR'))).toBe('2 anos');
    expect(descreverIdade(7, criarTradutor('pt-BR'))).toBe('7 meses');
  });
});

describe('datas de nascimento', () => {
  it('aplica a máscara e converte no formato de cada idioma', () => {
    expect(mascararData('15032020')).toBe('15/03/2020');
    expect(mascararData('1503')).toBe('15/03');
    expect(dataParaIso('15/03/2020', 'pt-BR')).toBe('2020-03-15');
    expect(dataParaIso('03/15/2020', 'en-US')).toBe('2020-03-15');
    expect(dataParaIso('31/02/2020', 'pt-BR')).toBeNull();
    expect(dataParaIso('2020-03-15', 'pt-BR')).toBeNull();
    expect(isoParaData('2020-03-15', 'pt-BR')).toBe('15/03/2020');
    expect(isoParaData('2020-03-15', 'en-US')).toBe('03/15/2020');
  });
});

describe('estado da conexão', () => {
  it('mostra Online, Sem conexão, Sincronizando e Envio pendente conforme rede e fila', () => {
    expect(estadoConexao({ conectado: true, fase: 'parado', pendentes: 0 })).toBe('online');
    expect(estadoConexao({ conectado: false, fase: 'parado', pendentes: 2 })).toBe('semConexao');
    expect(estadoConexao({ conectado: true, fase: 'enviando', pendentes: 1 })).toBe(
      'sincronizando',
    );
    expect(estadoConexao({ conectado: true, fase: 'pendente', pendentes: 1 })).toBe('pendente');
  });
});

describe('avaliações', () => {
  it('junta locais e enviadas; a cópia local manda enquanto o envio não termina', () => {
    const linhas = juntarAvaliacoes(
      [local({}), local({ id: 'a2', finalizada: true, iniciada: 3000 })],
      [
        {
          id: 'a2',
          pacienteId: 'p1',
          testeId: 't',
          status: 'aguardando_analise',
          aplicadaEm: 3000,
          total: 2,
        },
        {
          id: 'a3',
          pacienteId: 'p2',
          testeId: 't',
          status: 'em_revisao',
          aplicadaEm: 1000,
          total: 5,
        },
      ],
      false,
    );
    expect(linhas.map((l) => [l.id, l.situacao])).toEqual([
      ['a2', 'pendente'],
      ['a1', 'rascunho'],
      ['a3', 'emRevisao'],
    ]);
    expect(linhas[1]).toMatchObject({ feitas: 1, gravacoes: 1, total: 2 });
    expect(linhas[2]).toMatchObject({ feitas: null, gravacoes: null });
    expect(filtrarAvaliacoes(linhas, 'aparelho').map((l) => l.id)).toEqual(['a2', 'a1']);
    expect(filtrarAvaliacoes(linhas, 'revisao').map((l) => l.id)).toEqual(['a3']);
    expect(
      juntarAvaliacoes([local({ finalizada: true })], [], true).map((l) => l.situacao),
    ).toEqual(['enviando']);
  });
});

describe('entrada e redefinição de senha', () => {
  it('extrai o código do link do e-mail ou aceita o código puro', () => {
    expect(
      codigoDoLink(
        'https://fonema-16471.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=ABCdef123_-xyz&apiKey=k&lang=pt-BR',
      ),
    ).toBe('ABCdef123_-xyz');
    expect(codigoDoLink('  abcdefghijklmnopqrstuvwxyz  ')).toBe('abcdefghijklmnopqrstuvwxyz');
    expect(codigoDoLink('não é um link')).toBeNull();
    expect(emailValido('fono@exemplo.com.br')).toBe(true);
    expect(emailValido('fono@exemplo')).toBe(false);
  });

  it('traduz erros do Firebase em mensagens claras', () => {
    expect(chaveDoErro({ code: 'auth/too-many-requests' })).toBe('erro.muitasTentativas');
    expect(chaveDoErro({ code: 'auth/network-request-failed' })).toBe('erro.rede');
    expect(chaveDoErro({ code: 'auth/expired-action-code' })).toBe('erro.linkExpirado');
    expect(chaveDoErro({ code: 'auth/invalid-action-code' })).toBe('erro.linkInvalido');
    expect(chaveDoErro({ code: 'auth/invalid-credential' })).toBe('erro.credenciais');
    expect(chaveDoErro({ code: 'firestore/permission-denied' })).toBe('erro.permissao');
    expect(chaveDoErro({ code: 'firestore/unavailable' })).toBe('erro.rede');
    expect(chaveDoErro(new ErroFonema('erro.audioIncompleto'))).toBe('erro.audioIncompleto');
    expect(chaveDoErro(new Error('x'))).toBe('erro.generico');
  });
});

describe('preferências', () => {
  it('aceita só valores conhecidos e volta ao padrão quando corrompidas', () => {
    expect(validarPreferencias(null)).toEqual(preferenciasPadrao);
    expect(
      validarPreferencias({ tema: 'escuro', idioma: 'en-US', escalaTitulos: 1.3, escalaTextos: 9 }),
    ).toEqual({ tema: 'escuro', idioma: 'en-US', escalaTitulos: 1.3, escalaTextos: 1 });
  });

  it('busca sem acentos e sem diferença de maiúsculas', () => {
    expect(normalizar('  Ação ')).toBe('acao');
  });
});
