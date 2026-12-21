import { ErroFonema } from './erros';

export const limiteBloco = 500000;

interface Parte {
  id: string;
  dados: unknown;
  total: unknown;
}

export function montarAudio(partes: Parte[]) {
  const ordem = [...partes].sort((a, b) => Number(a.id) - Number(b.id));
  if (!ordem.length || ordem.length > 3) throw new ErroFonema('erro.audioIncompleto');
  return ordem
    .map(({ id, dados, total }, i) => {
      const ultima = i === ordem.length - 1;
      if (
        id !== String(i) ||
        total !== ordem.length ||
        typeof dados !== 'string' ||
        !dados.length ||
        dados.length > limiteBloco ||
        dados.length % 4 !== 0 ||
        (!ultima && (dados.length !== limiteBloco || dados.includes('='))) ||
        !/^[A-Za-z0-9+/]+={0,2}$/u.test(dados)
      )
        throw new ErroFonema('erro.audioIncompleto');
      return dados;
    })
    .join('');
}

// Formato PCM emitido pelo gravador do Android, inclusive nas versões anteriores.
export function validarWav(bytes: Uint8Array) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    bytes.length <= 44 ||
    bytes.length % 2 !== 0 ||
    v.getUint32(0) !== 0x52494646 ||
    v.getUint32(4, true) !== bytes.length - 8 ||
    v.getUint32(8) !== 0x57415645 ||
    v.getUint32(12) !== 0x666d7420 ||
    v.getUint32(16, true) !== 16 ||
    v.getUint16(20, true) !== 1 ||
    v.getUint16(22, true) !== 1 ||
    v.getUint32(24, true) !== 16000 ||
    v.getUint32(28, true) !== 32000 ||
    v.getUint16(32, true) !== 2 ||
    v.getUint16(34, true) !== 16 ||
    v.getUint32(36) !== 0x64617461 ||
    v.getUint32(40, true) !== bytes.length - 44
  )
    throw new ErroFonema('erro.audioIncompleto');
}
