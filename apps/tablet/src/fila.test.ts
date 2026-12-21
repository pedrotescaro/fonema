import { describe, expect, it, vi } from 'vitest';
import { atrasoTentativa, sincronizarAplicacao, type Aplicacao } from './fila';

const avaliacao: Aplicacao = {
  id: 'a',
  uid: 'fono',
  pacienteId: 'p',
  consentimentoId: 'c',
  testeId: 't',
  idade: 60,
  iniciada: 0,
  finalizada: true,
  itens: [
    { id: 'carro', imagem: 'figura.png' },
    { id: 'sapo', imagem: 'segunda.png' },
  ],
  respostas: {
    carro: { itemId: 'carro', arquivo: 'file:///carro.wav', anotacao: null, pulado: false },
    sapo: { itemId: 'sapo', arquivo: null, anotacao: null, pulado: true },
  },
  enviados: [],
};

describe('fila offline', () => {
  it.each(['offline', 'resource-exhausted'])(
    'retoma após %s sem reenviar o item confirmado',
    async (motivo) => {
      let persistido = avaliacao;
      const preparar = vi.fn<() => Promise<'enviar'>>().mockResolvedValue('enviar');
      const enviar = vi
        .fn<() => Promise<void>>()
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error(motivo))
        .mockResolvedValue(undefined);
      const concluir = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
      const marcar = (a: Aplicacao) => {
        persistido = structuredClone(a);
      };
      const op = { preparar, enviar, concluir, marcar };
      await expect(sincronizarAplicacao(avaliacao, op)).rejects.toThrow(motivo);
      expect(persistido.enviados).toEqual(['carro']);
      expect(concluir).not.toHaveBeenCalled();
      await sincronizarAplicacao(persistido, op);
      expect(enviar).toHaveBeenCalledTimes(3);
      expect(persistido.enviados).toEqual(['carro', 'sapo']);
      expect(concluir).toHaveBeenCalledTimes(1);
      expect(atrasoTentativa(100)).toBe(60_000);
    },
  );
});
