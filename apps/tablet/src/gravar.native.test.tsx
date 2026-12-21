import { expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';
import { validarWav } from './audio-spark';
import { codificarWav, useGravacao } from './gravar';

const mockPermissao = jest.fn<() => Promise<{ granted: boolean }>>();
const mockIniciar = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);
jest.mock('expo-audio', () => ({
  requestRecordingPermissionsAsync: () => mockPermissao(),
  useAudioStream: () => ({ stream: { start: mockIniciar }, isStreaming: false }),
}));

it('pede o microfone ao gravar e permite tentar de novo após alterar a permissão', async () => {
  mockPermissao.mockResolvedValueOnce({ granted: false }).mockResolvedValueOnce({ granted: true });
  const salvar = jest.fn();
  const erro = jest.fn();
  const { result, unmount } = renderHook(() => useGravacao(salvar, erro));
  expect(mockPermissao).not.toHaveBeenCalled();

  await act(async () => result.current.iniciar());
  expect(erro).toHaveBeenCalledWith('grav.permissao');
  expect(mockIniciar).not.toHaveBeenCalled();
  expect(salvar).not.toHaveBeenCalled();

  await act(async () => result.current.iniciar());
  expect(mockPermissao).toHaveBeenCalledTimes(2);
  expect(mockIniciar).toHaveBeenCalledTimes(1);
  unmount();
});

it('valida PCM do gravador e rejeita truncamento e cabeçalho inválido', () => {
  const wav = codificarWav([new Int16Array(16000)], 16000);
  validarWav(wav);
  expect(() => {
    validarWav(wav.slice(0, -2));
  }).toThrow();
  wav[0] = 0;
  expect(() => {
    validarWav(wav);
  }).toThrow();
});
