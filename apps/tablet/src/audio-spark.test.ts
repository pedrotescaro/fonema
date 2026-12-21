import { expect, it } from 'vitest';
import { limiteBloco, montarAudio } from './audio-spark';

it('reordena blocos e recusa lacunas, duplicações, conteúdo inválido ou grande demais', () => {
  const a = { id: '0', total: 2, dados: 'A'.repeat(limiteBloco) };
  const b = { id: '1', total: 2, dados: 'AA==' };
  expect(montarAudio([b, a])).toBe(a.dados + b.dados);
  for (const partes of [
    [],
    [a],
    [a, a],
    [a, { ...b, total: 1 }],
    [a, { ...b, id: '2' }],
    [a, { ...b, dados: '!!!!' }],
    [a, { ...b, dados: 'AAAAA' }],
    [{ ...a, dados: 'AAAA' }, b],
    [a, { ...b, dados: a.dados + 'AAAA' }],
  ]) {
    expect(() => montarAudio(partes)).toThrow('erro.audioIncompleto');
  }
});
