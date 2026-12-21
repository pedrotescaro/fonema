import { expect, it, vi } from 'vitest';
import { gravarResposta, listarAplicacoes, salvarAplicacao } from './aplicacoes';
import type { Aplicacao } from './fila';

const sim = vi.hoisted(() => ({
  conta: { uid: 'a' },
  arquivos: new Set<string>(),
  fila: new Map<string, string>(),
  erro: '',
}));
vi.mock('./firebase', () => ({ auth: { currentUser: sim.conta } }));
vi.mock('@react-native-firebase/firestore', () => ({}));
vi.mock('@react-native-firebase/storage', () => ({}));
vi.mock('react-native-mmkv', () => ({
  createMMKV: () => ({
    getAllKeys: () => [...sim.fila.keys()],
    getString: (key: string) => sim.fila.get(key),
    set: (key: string, value: string) => {
      if (sim.erro === 'fila') throw new Error('fila');
      sim.fila.set(key, value);
    },
  }),
}));
vi.mock('expo-file-system', () => {
  class Entrada {
    uri: string;
    constructor(base: Entrada | string, nome?: string) {
      this.uri = (typeof base === 'string' ? base : base.uri) + (nome ? '/' + nome : '');
    }
    get exists() {
      return sim.arquivos.has(this.uri);
    }
    create() {
      sim.arquivos.add(this.uri);
    }
    write() {
      if (sim.erro === 'disco') throw new Error('disco');
    }
    delete() {
      sim.arquivos.delete(this.uri);
    }
  }
  return { Directory: Entrada, File: Entrada, Paths: { document: 'privado' } };
});

it('isola rascunhos após reinício, troca de conta e falha de regravação', async () => {
  const a: Aplicacao = {
    id: 'teste',
    uid: 'a',
    pacienteId: 'p',
    consentimentoId: 'c',
    testeId: 't',
    idade: 42,
    iniciada: 1,
    itens: [{ id: 'i', imagem: 'i.png' }],
    respostas: {},
    enviados: [],
    finalizada: false,
  };
  const salvo = gravarResposta(a, 'i', '', new Uint8Array(64));
  const uri = salvo.respostas.i?.arquivo;
  expect(uri).toContain('privado/fonema/gravacoes/a/');
  sim.conta.uid = 'b';
  expect(listarAplicacoes('a')).toEqual([]);
  expect(listarAplicacoes('b')).toEqual([]);
  expect(() => {
    salvarAplicacao(salvo);
  }).toThrow('erro.sessaoMudou');
  sim.conta.uid = 'a';
  vi.resetModules();
  const atual = await import('./aplicacoes');
  expect(atual.listarAplicacoes('a')).toEqual([salvo]);
  for (const erro of ['disco', 'fila']) {
    sim.erro = erro;
    expect(() => atual.gravarResposta(salvo, 'i', '', new Uint8Array(80))).toThrow(erro);
    expect(atual.listarAplicacoes('a')).toEqual([salvo]);
    expect([...sim.arquivos].filter((p) => p.endsWith('.wav'))).toEqual([uri]);
  }
});
