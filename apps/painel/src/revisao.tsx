import {
  itemTesteSchema,
  respostaSchema,
  PROCESSOS_FONOLOGICOS,
  POSICOES_SILABICAS,
  CONSOANTES,
  VOGAIS,
  SEMIVOGAIS,
  formatarIdade,
  type Avaliacao,
  type ComId,
  type Paciente,
  type ItemTeste,
  type Resposta,
  type Ocorrencia,
} from '@fono/shared';
import { useMutation } from '@tanstack/react-query';
import { collection, orderBy, query } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import WaveSurfer from 'wavesurfer.js';
import { baixarArquivo, mensagem, statusLabels, useLista } from './clinica';
import { converter, db, functions } from './firebase';
import { Button } from './components/ui/button';

const ipa = [...CONSOANTES, ...SEMIVOGAIS, ...VOGAIS, 'ˈ', '.'];
const posicoes = {
  onset_inicial: 'Onset inicial',
  onset_medial: 'Onset medial',
  coda_medial: 'Coda medial',
  coda_final: 'Coda final',
} as const;

export function nomeProcesso(codigo: string) {
  return PROCESSOS_FONOLOGICOS.find((p) => p.codigo === codigo)?.nome ?? codigo;
}

type Analise = { produzida: { normalizada: string }; ocorrencias: Ocorrencia[] };

function useImagem(path: string) {
  const [estado, setEstado] = useState<{ path: string; url?: string; erro?: boolean }>();
  useEffect(() => {
    let ativo = true;
    let url: string | undefined;
    void baixarArquivo(path)
      .then((blob) => {
        if (!ativo) return;
        url = URL.createObjectURL(blob);
        setEstado({ path, url });
      })
      .catch(() => {
        if (ativo) setEstado({ path, erro: true });
      });
    return () => {
      ativo = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path]);
  return estado?.path === path ? estado : undefined;
}

function Audio({ path, audio }: { path: string; audio: { current: WaveSurfer | null } }) {
  const container = useRef<HTMLDivElement>(null);
  const [estado, setEstado] = useState<'carregando' | 'pronto' | 'erro'>('carregando');
  const [tocando, setTocando] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    if (!container.current) return;
    let ativo = true;
    const wave = WaveSurfer.create({
      container: container.current,
      height: 62,
      waveColor: '#aaa',
      progressColor: '#141414',
      cursorColor: '#444',
      barWidth: 2,
    });
    audio.current = wave;
    const playOff = wave.on('play', () => {
      setTocando(true);
    });
    const pauseOff = wave.on('pause', () => {
      setTocando(false);
    });
    void baixarArquivo(path)
      .then(async (blob) => {
        if (ativo) await wave.loadBlob(blob);
      })
      .then(() => {
        if (ativo) setEstado('pronto');
      })
      .catch(() => {
        if (ativo) setEstado('erro');
      });
    return () => {
      ativo = false;
      playOff();
      pauseOff();
      audio.current = null;
      wave.destroy();
    };
  }, [audio, path, tentativa]);
  return (
    <div>
      <div ref={container} className="review-wave" />
      {estado === 'carregando' && <p role="status">Carregando áudio…</p>}
      {estado === 'erro' && (
        <button
          type="button"
          className="header-link"
          onClick={() => {
            setEstado('carregando');
            setTentativa(tentativa + 1);
          }}
        >
          Tentar carregar áudio novamente
        </button>
      )}
      {estado === 'pronto' && (
        <button
          type="button"
          className="header-link"
          onClick={() => {
            void audio.current?.playPause().catch(() => {
              setEstado('erro');
            });
          }}
        >
          {tocando ? 'Pausar áudio' : 'Tocar áudio'}
        </button>
      )}
    </div>
  );
}

function RevisarItem({
  avaliacao,
  item,
  resposta,
  proximo,
  anterior,
}: {
  avaliacao: ComId<Avaliacao>;
  item: ComId<ItemTeste>;
  resposta?: ComId<Resposta>;
  proximo: () => void;
  anterior: () => void;
}) {
  const [texto, setTexto] = useState(
    resposta?.transcricaoFinal ?? resposta?.transcricaoSugerida ?? '',
  );
  const campo = useRef<HTMLInputElement>(null);
  const audio = useRef<WaveSurfer | null>(null);
  const imagem = useImagem(item.imagemPath);
  const editavel =
    avaliacao.status === 'em_revisao' && Boolean(resposta?.audioPath) && !resposta?.pulado;
  const revisao = useMutation({
    mutationFn: async (confirmar: boolean) => {
      const resultado = await httpsCallable<
        { avaliacaoId: string; itemId: string; transcricao: string; confirmar: boolean },
        Analise
      >(
        functions,
        'revisarResposta',
      )({ avaliacaoId: avaliacao.id, itemId: item.id, transcricao: texto.trim(), confirmar });
      return { ...resultado.data, confirmar, texto: texto.trim() };
    },
  });
  const mudando = revisao.isPending;
  const executar = revisao.mutate;
  useEffect(() => {
    function tecla(e: KeyboardEvent) {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.repeat ||
        (e.target instanceof HTMLElement &&
          e.target.closest('input,textarea,select,button,a,[contenteditable]'))
      )
        return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        proximo();
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        anterior();
      }
      if (e.code === 'Space' && audio.current?.getDuration()) {
        e.preventDefault();
        void audio.current.playPause().catch(() => undefined);
      }
      if (e.key === 'Enter' && editavel && texto.trim() && !mudando) {
        e.preventDefault();
        executar(true);
      }
    }
    window.addEventListener('keydown', tecla);
    return () => {
      window.removeEventListener('keydown', tecla);
    };
  }, [anterior, proximo, editavel, texto, mudando, executar]);
  function inserir(simbolo: string) {
    const input = campo.current;
    if (!input) return;
    const inicio = input.selectionStart ?? texto.length;
    const fim = input.selectionEnd ?? inicio;
    const nova = texto.slice(0, inicio) + simbolo + texto.slice(fim);
    if (nova.length > 64) return;
    setTexto(nova);
    input.focus();
    requestAnimationFrame(() => {
      input.setSelectionRange(inicio + simbolo.length, inicio + simbolo.length);
    });
  }
  const dados = revisao.data?.texto === texto.trim() ? revisao.data : undefined;
  const ocorrencias = dados?.ocorrencias ?? resposta?.ocorrencias ?? [];
  return (
    <div className="review-grid">
      <div className="review-figura">
        {imagem?.url ? (
          <img src={imagem.url} alt={item.palavra} />
        ) : (
          <p>{imagem?.erro ? 'Figura indisponível' : 'Carregando figura…'}</p>
        )}
      </div>
      <div className="review-item">
        <h2>{item.palavra}</h2>
        <p>
          Transcrição esperada <strong>/{item.transcricaoEsperada}/</strong>
        </p>
        {resposta?.anotacaoFono && <p>Anotação da aplicação: {resposta.anotacaoFono}</p>}
        {resposta?.pulado && <p>Figura pulada durante a aplicação.</p>}
        {!resposta?.pulado && !resposta?.audioPath && <p>Áudio ainda indisponível.</p>}
        {resposta?.audioPath && (
          <Audio key={resposta.audioPath} path={resposta.audioPath} audio={audio} />
        )}
        {resposta?.transcricaoSugerida && (
          <p>
            Sugerida: {resposta.transcricaoSugerida}
            {resposta.confianca !== null &&
              ` · ${Math.round(resposta.confianca * 100)}% de confiança`}
          </p>
        )}
        {editavel ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!mudando) executar(true);
            }}
          >
            <label>
              Transcrição produzida (IPA)
              <input
                ref={campo}
                required
                maxLength={64}
                spellCheck={false}
                autoComplete="off"
                value={texto}
                onChange={(e) => {
                  setTexto(e.target.value);
                }}
              />
            </label>
            <div className="ipa" role="group" aria-label="Teclado IPA">
              {ipa.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    inserir(s);
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
            <div className="clinic-actions">
              <Button
                variant="secondary"
                disabled={mudando || !texto.trim()}
                onClick={() => {
                  executar(false);
                }}
              >
                Analisar transcrição
              </Button>
              <Button type="submit" disabled={mudando}>
                {mudando ? 'Analisando…' : 'Confirmar revisão'}
              </Button>
            </div>
            {revisao.error && <p role="alert">{mensagem(revisao.error)}</p>}
            {dados && (
              <p role="status">
                {dados.confirmar
                  ? 'Revisão salva.'
                  : `Produção normalizada: ${dados.produzida.normalizada}`}
              </p>
            )}
            <small>
              Atalhos fora dos campos de edição: ←/→ para navegar, espaço para tocar, Enter para
              confirmar.
            </small>
          </form>
        ) : (
          resposta?.transcricaoFinal && (
            <p>
              Transcrição final <strong>[{resposta.transcricaoFinal}]</strong>
            </p>
          )
        )}
        {!!ocorrencias.length && (
          <ul>
            {ocorrencias.map((o, i) => (
              <li key={i}>
                {nomeProcesso(o.processoCodigo)}{' '}
                {o.fonemaEsperado || o.fonemaProduzido
                  ? `(${o.fonemaEsperado ?? '∅'} → ${o.fonemaProduzido ?? '∅'})`
                  : ''}
              </li>
            ))}
          </ul>
        )}
        {!ocorrencias.length && (dados || resposta?.revisado) && (
          <p>Nenhuma ocorrência classificada.</p>
        )}
      </div>
    </div>
  );
}

function TelaAvaliacao({
  a,
  paciente,
  provisoria,
}: {
  a: ComId<Avaliacao>;
  paciente?: ComId<Paciente>;
  provisoria: boolean;
}) {
  const iq = useMemo(
    () =>
      query(
        collection(db, 'testes', a.testeId, 'itens').withConverter(converter(itemTesteSchema)),
        orderBy('ordem'),
      ),
    [a.testeId],
  );
  const rq = useMemo(
    () =>
      query(
        collection(db, 'avaliacoes', a.id, 'respostas').withConverter(converter(respostaSchema)),
      ),
    [a.id],
  );
  const itens = useLista(iq);
  const respostas = useLista(rq);
  const [indice, setIndice] = useState(0);
  const selecionados = a.itensSelecionados
    ? itens.itens.filter((figura) => a.itensSelecionados?.includes(figura.id))
    : itens.itens;
  const item = selecionados[indice];
  const porId = new Map(respostas.itens.map((r) => [r.id, r]));
  const revisados = selecionados.filter((i) => {
    const r = porId.get(i.id);
    return r?.pulado || r?.revisado;
  }).length;
  const concluir = useMutation({
    mutationFn: async () => httpsCallable(functions, 'concluirAvaliacao')({ avaliacaoId: a.id }),
  });
  const relatorio = useMutation({
    mutationFn: async () => {
      const { gerarRelatorio } = await import('./relatorio');
      await gerarRelatorio(a, paciente, provisoria);
    },
  });
  return (
    <section className="surface clinic-card">
      <Link to={`/painel/pacientes/${a.pacienteId}`}>Voltar ao paciente</Link>
      <h1>Avaliação{paciente ? ` · ${paciente.apelido}` : ''}</h1>
      <p>
        {statusLabels[a.status]} · {formatarIdade(a.idadeNaAvaliacaoMeses)} anos;meses
      </p>
      {(itens.erro || respostas.erro) && <p role="alert">{itens.erro || respostas.erro}</p>}
      {(itens.carregando || respostas.carregando) && (
        <p role="status">Carregando itens e respostas…</p>
      )}
      <nav aria-label="Figuras da avaliação">
        <ol className="review-steps">
          {selecionados.map((i, n) => (
            <li key={i.id}>
              <button
                type="button"
                aria-current={indice === n ? 'step' : undefined}
                aria-label={`Figura ${n + 1}: ${i.palavra}${porId.get(i.id)?.revisado ? ', revisada' : ''}`}
                onClick={() => {
                  setIndice(n);
                }}
              >
                {n + 1}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      {item && !respostas.carregando && (
        <RevisarItem
          key={item.id}
          avaliacao={a}
          item={item}
          resposta={porId.get(item.id)}
          anterior={() => {
            setIndice(Math.max(0, indice - 1));
          }}
          proximo={() => {
            setIndice(Math.min(selecionados.length - 1, indice + 1));
          }}
        />
      )}
      {a.status === 'em_revisao' && (
        <div className="clinic-actions">
          <button
            type="button"
            className="button primary"
            disabled={
              !selecionados.length || revisados !== selecionados.length || concluir.isPending
            }
            onClick={() => {
              concluir.mutate();
            }}
          >
            Concluir avaliação
          </button>
          <p>
            {revisados} de {selecionados.length} itens revisados ou pulados
          </p>
        </div>
      )}
      {concluir.error && <p role="alert">{mensagem(concluir.error)}</p>}
      {a.resumo && (
        <>
          <h2>Quadro resumo</h2>
          <p>
            Respostas registradas: {a.resumo.itensRespondidos} · Itens pulados:{' '}
            {a.resumo.itensPulados}
          </p>
          {provisoria && (
            <p className="clinic-notice">
              Referências etárias provisórias. A comparação por idade está desativada.
            </p>
          )}
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Processo</th>
                  <th>Ocorrências</th>
                  <th>Possibilidades</th>
                  <th>Produtividade</th>
                  {!provisoria && <th>Superação (meses)</th>}
                </tr>
              </thead>
              <tbody>
                {a.resumo.processos.map((p) => (
                  <tr key={p.processoCodigo}>
                    <th scope="row">{nomeProcesso(p.processoCodigo)}</th>
                    <td>{p.ocorrencias}</td>
                    <td>{p.possibilidades}</td>
                    <td>
                      {p.possibilidades
                        ? `${p.produtividade.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
                        : '—'}
                    </td>
                    {!provisoria && (
                      <td>
                        {p.idadeSuperacaoMeses ?? '—'}
                        {p.acimaDaIdadeEsperada && ' · acima da idade de referência'}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h2>Inventário produzido</h2>
          <ul>
            {POSICOES_SILABICAS.map((p) => (
              <li key={p}>
                {posicoes[p]}: {a.resumo?.inventario[p].join(', ') || '—'}
              </li>
            ))}
          </ul>
        </>
      )}
      {a.status === 'concluida' && (
        <div className="clinic-actions">
          <button
            type="button"
            className="button secondary"
            disabled={relatorio.isPending}
            onClick={() => {
              relatorio.mutate();
            }}
          >
            {relatorio.isPending ? 'Gerando PDF…' : 'Baixar relatório em PDF'}
          </button>
        </div>
      )}
      {relatorio.error && <p role="alert">{mensagem(relatorio.error)}</p>}
      <small>Ferramenta de apoio. A interpretação clínica cabe ao fonoaudiólogo.</small>
    </section>
  );
}

export function Revisao({
  registros,
  pacientes,
  normasProvisorias,
  carregando,
}: {
  registros: ComId<Avaliacao>[];
  pacientes: ComId<Paciente>[];
  normasProvisorias: boolean;
  carregando: boolean;
}) {
  const { id } = useParams();
  const a = registros.find((registro) => registro.id === id);
  if (carregando) return <p role="status">Carregando avaliação…</p>;
  if (!a) return <p role="alert">Avaliação indisponível.</p>;
  return (
    <TelaAvaliacao
      key={a.id}
      a={a}
      paciente={pacientes.find((p) => p.id === a.pacienteId)}
      provisoria={normasProvisorias}
    />
  );
}
