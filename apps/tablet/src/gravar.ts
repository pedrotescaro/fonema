import { requestRecordingPermissionsAsync, useAudioStream } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';

const taxa = 16_000;
const duracaoMaxima = 30_000;

export function codificarWav(blocos: Int16Array[], frequencia: number) {
  const total = blocos.reduce((n, bloco) => n + bloco.length, 0);
  if (frequencia <= 0 || total === 0) throw new Error('Nenhum áudio foi capturado.');
  const pcm = new Int16Array(total);
  let offset = 0;
  for (const bloco of blocos) {
    pcm.set(bloco, offset);
    offset += bloco.length;
  }
  const amostras = Math.floor((total * taxa) / frequencia);
  const bytes = new Uint8Array(44 + amostras * 2);
  const view = new DataView(bytes.buffer);
  for (const [pos, texto] of [
    [0, 'RIFF'],
    [8, 'WAVE'],
    [12, 'fmt '],
    [36, 'data'],
  ] as const) {
    for (let i = 0; i < texto.length; i++) bytes[pos + i] = texto.charCodeAt(i);
  }
  view.setUint32(4, bytes.length - 8, true);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, taxa, true);
  view.setUint32(28, taxa * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  view.setUint32(40, amostras * 2, true);
  for (let i = 0; i < amostras; i++) {
    const inicio = Math.floor((i * frequencia) / taxa);
    const fim = Math.max(inicio + 1, Math.floor(((i + 1) * frequencia) / taxa));
    let soma = 0;
    for (let j = inicio; j < fim; j++) soma += pcm[j] ?? 0;
    view.setInt16(44 + 2 * i, Math.round(soma / (fim - inicio)), true);
  }
  return bytes;
}

export function useGravacao(
  aoFinalizar: (wav: Uint8Array) => void,
  aoFalhar: (erro: string) => void,
) {
  const [nivel, setNivel] = useState(0);
  const [alerta, setAlerta] = useState('');
  const dados = useRef<{
    blocos: Int16Array[];
    frequencia: number;
    pico: number;
    saturadas: number;
    amostras: number;
  } | null>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultimaMedicao = useRef(0);
  const { stream, isStreaming } = useAudioStream({
    sampleRate: taxa,
    channels: 1,
    encoding: 'int16',
    onBuffer: ({ data, sampleRate, channels }) => {
      const gravacao = dados.current;
      if (!gravacao) return;
      const pcm = new Int16Array(data);
      if (channels !== 1) return;
      gravacao.frequencia = sampleRate;
      gravacao.blocos.push(pcm);
      let soma = 0;
      for (const amplitude of pcm) {
        const normalizada = amplitude / 32768;
        soma += normalizada * normalizada;
        if (Math.abs(amplitude) > 31800) gravacao.saturadas += 1;
      }
      gravacao.amostras += pcm.length;
      const rms = Math.sqrt(soma / Math.max(1, pcm.length));
      gravacao.pico = Math.max(gravacao.pico, rms);
      const agora = Date.now();
      if (agora - ultimaMedicao.current >= 100) {
        setNivel(Math.min(100, Math.round(rms * 180)));
        ultimaMedicao.current = agora;
      }
    },
  });
  useEffect(
    () => () => {
      if (temporizador.current) clearTimeout(temporizador.current);
    },
    [],
  );

  function parar() {
    if (temporizador.current) clearTimeout(temporizador.current);
    const gravacao = dados.current;
    dados.current = null;
    if (!gravacao) return;
    stream.stop();
    setNivel(0);
    if (gravacao.amostras < gravacao.frequencia / 8 || !gravacao.amostras) {
      aoFalhar('Gravação muito curta. Grave novamente.');
      return;
    }
    if (gravacao.pico < 0.025) setAlerta('Áudio baixo. Aproxime o microfone ou grave novamente.');
    else if (gravacao.saturadas / gravacao.amostras > 0.012)
      setAlerta('O áudio saturou. Reduza o volume ao redor ou grave novamente.');
    try {
      aoFinalizar(codificarWav(gravacao.blocos, gravacao.frequencia));
    } catch {
      aoFalhar('Não foi possível salvar o áudio neste aparelho.');
    }
  }

  async function iniciar() {
    if (dados.current) return;
    const permissao = await requestRecordingPermissionsAsync();
    if (!permissao.granted) {
      aoFalhar('Permita o acesso ao microfone nas configurações do Android.');
      return;
    }
    setAlerta('');
    dados.current = { blocos: [], frequencia: taxa, pico: 0, saturadas: 0, amostras: 0 };
    try {
      await stream.start();
      temporizador.current = setTimeout(parar, duracaoMaxima);
    } catch {
      dados.current = null;
      aoFalhar('Não foi possível iniciar o microfone.');
    }
  }
  return { iniciar, parar, isStreaming, nivel, alerta };
}
