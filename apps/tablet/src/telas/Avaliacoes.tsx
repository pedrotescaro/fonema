import {
  collection,
  doc,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from '@react-native-firebase/firestore';
import {
  itemTesteSchema,
  respostaSchema,
  transcricaoSchema,
  type Avaliacao,
  type ComId,
  type ItemTeste,
  type Resposta,
} from '@fono/shared';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleCheck,
  CircleSlash,
  FileAudio,
  Info,
  List,
  Mic,
  Play,
  Share2,
  UserRound,
} from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import { baixarAudio } from '../aplicacoes';
import { esquecerContagem, useLista } from '../dados';
import { chaveDoErro } from '../erros';
import type { Aplicacao } from '../fila';
import { converter, db } from '../firebase';
import type { Chave } from '../i18n-textos';
import {
  filtrarAvaliacoes,
  normalizar,
  type FiltroAvaliacao,
  type LinhaAvaliacao,
} from '../modelo';
import { Player } from '../Player';
import { useT, useTema } from '../tema';
import {
  Aviso,
  Botao,
  Campo,
  Cartao,
  Carregando,
  Divisor,
  Secao,
  Segmentado,
  Selo,
  Texto,
  Titulo,
  Voltar,
  estilos as base,
} from '../ui';
import { ItemAvaliacao, SeloSituacao } from './ItemAvaliacao';

export function ListaAvaliacoes({
  linhas,
  carregando,
  erro,
  conectado,
  nomePaciente,
  abrir,
}: {
  linhas: LinhaAvaliacao[];
  carregando: boolean;
  erro?: Chave;
  conectado: boolean;
  nomePaciente: (id: string) => string;
  abrir: (id: string) => void;
}) {
  const t = useT();
  const [filtro, setFiltro] = useState<FiltroAvaliacao>('todas');
  const visiveis = filtrarAvaliacoes(linhas, filtro);
  return (
    <View style={estilos.tela}>
      <Titulo>{t('aval.titulo')}</Titulo>
      <Segmentado
        rolagem
        rotuloA11y={t('aval.filtros')}
        valor={filtro}
        aoMudar={setFiltro}
        opcoes={[
          { valor: 'todas', rotulo: t('aval.filtro.todas') },
          { valor: 'aparelho', rotulo: t('aval.filtro.aparelho') },
          { valor: 'revisao', rotulo: t('aval.filtro.revisao') },
          { valor: 'concluidas', rotulo: t('aval.filtro.concluidas') },
        ]}
      />
      {erro && <Aviso alerta tom="erro" icone={Info} texto={t(erro)} />}
      {carregando && !linhas.length ? (
        <Carregando texto={t('aval.carregando')} />
      ) : visiveis.length === 0 ? (
        <Cartao>
          <Texto cor="suave">{t(linhas.length ? 'aval.vazioFiltro' : 'aval.vazio')}</Texto>
        </Cartao>
      ) : (
        visiveis.map((linha) => (
          <ItemAvaliacao
            key={linha.id}
            linha={linha}
            conectado={conectado}
            paciente={nomePaciente(linha.pacienteId)}
            onPress={() => {
              abrir(linha.id);
            }}
          />
        ))
      )}
    </View>
  );
}

interface Palavra {
  id: string;
  ordem: number;
  palavra: string;
  esperada: string | null;
  /** Gravação local (avaliação ainda no aparelho). */
  arquivo: string | null;
  resposta: ComId<Resposta> | null;
  pulada: boolean;
  respondida: boolean;
}

function useItensDoTeste(testeId: string) {
  const consulta = useMemo(
    () =>
      query(
        collection(db, 'testes', testeId, 'itens').withConverter(converter(itemTesteSchema)),
        orderBy('ordem'),
      ),
    [testeId],
  );
  const { itens } = useLista(consulta);
  return useMemo(() => new Map(itens.map((i) => [i.id, i] as const)), [itens]);
}

function montarPalavras(
  ids: string[],
  itens: Map<string, ComId<ItemTeste>>,
  respostas: Map<string, ComId<Resposta>>,
  local?: Aplicacao,
): Palavra[] {
  return ids.map((id, i) => {
    const item = itens.get(id);
    const resposta = respostas.get(id) ?? null;
    const gravacaoLocal = local?.respostas[id];
    return {
      id,
      ordem: i + 1,
      palavra: item?.palavra ?? id,
      esperada: item?.transcricaoEsperada ?? null,
      arquivo: gravacaoLocal?.arquivo ?? null,
      resposta,
      pulada: resposta?.pulado ?? gravacaoLocal?.pulado ?? false,
      respondida: Boolean(resposta ?? gravacaoLocal),
    };
  });
}

function EstadoPalavra({ p }: { p: Palavra }) {
  const t = useT();
  if (!p.respondida) return <Selo icone={Info} texto={t('palavra.pendente')} />;
  if (p.pulada) return <Selo icone={CircleSlash} texto={t('palavra.pulada')} />;
  if (p.resposta?.revisado)
    return <Selo tom="sucesso" icone={CircleCheck} texto={t('palavra.revisada')} />;
  return <Selo icone={Mic} texto={t('palavra.gravada')} />;
}

function ListaPalavras({
  palavras,
  abrir,
}: {
  palavras: Palavra[];
  abrir: (indice: number) => void;
}) {
  const t = useT();
  const { cores } = useTema();
  const [busca, setBusca] = useState('');
  const termo = normalizar(busca);
  const visiveis = termo
    ? palavras.filter((p) => normalizar(p.palavra).includes(termo) || String(p.ordem) === termo)
    : palavras;
  return (
    <Secao titulo={t('aval.palavras')}>
      {palavras.length > 6 && (
        <Campo
          label={t('campo.buscarPalavra')}
          value={busca}
          onChangeText={setBusca}
          autoCorrect={false}
          returnKeyType="search"
        />
      )}
      <Cartao>
        {visiveis.length === 0 && <Texto cor="suave">{t('aval.semPalavras')}</Texto>}
        {visiveis.map((p, i) => (
          <View key={p.id}>
            {i > 0 && <Divisor />}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${p.ordem}. ${p.palavra}`}
              onPress={() => {
                abrir(palavras.indexOf(p));
              }}
              style={({ pressed }) => [estilos.palavra, pressed && base.pressionado]}
            >
              <View style={[estilos.numero, { backgroundColor: cores.superficieAlt }]}>
                <Texto tipo="rotulo">{p.ordem}</Texto>
              </View>
              <View style={[base.flex, estilos.palavraTextos]}>
                <Texto tipo="forte">{p.palavra}</Texto>
                {(p.resposta?.transcricaoFinal ?? p.esperada) && (
                  <Texto tipo="pequeno" cor="suave">
                    {p.resposta?.transcricaoFinal
                      ? `[${p.resposta.transcricaoFinal}]`
                      : t('palavra.esperada', { ipa: p.esperada ?? '' })}
                  </Texto>
                )}
              </View>
              <EstadoPalavra p={p} />
            </Pressable>
          </View>
        ))}
      </Cartao>
    </Secao>
  );
}

function Cabecalho({
  paciente,
  linha,
  voltar,
  abrirPaciente,
}: {
  paciente: string;
  linha: LinhaAvaliacao;
  voltar: () => void;
  abrirPaciente: () => void;
}) {
  const t = useT();
  return (
    <>
      <Voltar titulo={t('aval.titulo')} onPress={voltar} />
      <View style={estilos.cabecalho}>
        <Titulo>{t('aval.de', { paciente })}</Titulo>
        <Texto cor="suave">{t('aval.aplicadaEm', { data: t.data(linha.data) })}</Texto>
        <SeloSituacao situacao={linha.situacao} />
      </View>
      <Botao
        titulo={t('aval.abrirPaciente')}
        icone={UserRound}
        variante="secundario"
        onPress={abrirPaciente}
      />
    </>
  );
}

export function DetalheAvaliacao({
  linha,
  remota,
  paciente,
  uid,
  conectado,
  voltar,
  abrirPaciente,
  retomar,
}: {
  linha: LinhaAvaliacao;
  remota: ComId<Avaliacao> | undefined;
  paciente: string;
  uid: string;
  conectado: boolean;
  voltar: () => void;
  abrirPaciente: () => void;
  retomar: (a: Aplicacao) => void;
}) {
  const t = useT();
  const local = linha.local;
  const itens = useItensDoTeste(linha.testeId);
  const consulta = useMemo(
    () =>
      local
        ? null
        : collection(db, 'avaliacoes', linha.id, 'respostas').withConverter(
            converter(respostaSchema),
          ),
    [linha.id, local],
  );
  const respostas = useLista(consulta);
  const porId = useMemo(
    () => new Map(respostas.itens.map((r) => [r.id, r] as const)),
    [respostas.itens],
  );
  const ids = local
    ? local.itens.map((i) => i.id)
    : (remota?.itensSelecionados ?? respostas.itens.map((r) => r.id));
  const palavras = montarPalavras(ids, itens, porId, local);
  const [aberta, setAberta] = useState<number | null>(null);
  const [erroComp, setErroComp] = useState<Chave | null>(null);

  async function compartilhar() {
    setErroComp(null);
    try {
      const conteudo = [
        t('comp.titulo'),
        t('comp.paciente', { paciente }),
        t('comp.data', { data: t.data(linha.data) }),
        '',
        ...palavras
          .filter((p) => p.respondida)
          .map((p) =>
            p.pulada
              ? `${p.palavra}: ${t('comp.pulada')}`
              : `${p.palavra}: ${p.resposta?.transcricaoFinal ?? t('comp.aguardando')}${
                  p.resposta?.revisado ? ` ${t('comp.revisado')}` : ''
                }`,
          ),
        '',
        t('comp.aviso'),
      ].join('\n');
      await Share.share({ title: t('comp.titulo'), message: conteudo });
    } catch {
      setErroComp('erro.compartilhar');
    }
  }

  if (aberta !== null && palavras[aberta])
    return (
      <Revisao
        key={palavras[aberta].id}
        palavras={palavras}
        indice={aberta}
        avaliacaoId={linha.id}
        uid={uid}
        local={Boolean(local)}
        conectado={conectado}
        irPara={setAberta}
        fechar={() => {
          setAberta(null);
        }}
      />
    );

  return (
    <View style={estilos.tela}>
      <Cabecalho paciente={paciente} linha={linha} voltar={voltar} abrirPaciente={abrirPaciente} />
      {local ? (
        <>
          <Aviso tom="info" icone={Info} texto={t('aval.localAviso')} />
          {!local.finalizada && (
            <Botao
              titulo={t('aval.retomar')}
              icone={Play}
              onPress={() => {
                retomar(local);
              }}
            />
          )}
        </>
      ) : (
        <Botao
          titulo={t('aval.compartilhar')}
          icone={Share2}
          variante="secundario"
          disabled={respostas.carregando}
          onPress={() => {
            void compartilhar();
          }}
        />
      )}
      {erroComp && <Aviso alerta tom="erro" icone={Info} texto={t(erroComp)} />}
      {respostas.erro && <Aviso alerta tom="erro" icone={Info} texto={t(respostas.erro)} />}
      {respostas.carregando ? (
        <Carregando texto={t('comum.carregando')} />
      ) : (
        <ListaPalavras palavras={palavras} abrir={setAberta} />
      )}
    </View>
  );
}

function AudioDaPalavra({
  palavra,
  avaliacaoId,
  uid,
}: {
  palavra: Palavra;
  avaliacaoId: string;
  uid: string;
}) {
  const t = useT();
  const [uri, setUri] = useState<string | null>(palavra.arquivo);
  const [erro, setErro] = useState<Chave | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const precisaBaixar = !palavra.arquivo && Boolean(palavra.resposta?.audioPath);
  useEffect(() => {
    if (!precisaBaixar) return;
    let ativo = true;
    setErro(null);
    baixarAudio(uid, avaliacaoId, palavra.id)
      .then((u) => {
        if (ativo) setUri(u);
      })
      .catch((e: unknown) => {
        if (ativo) setErro(chaveDoErro(e) === 'erro.generico' ? 'erro.audio' : chaveDoErro(e));
      });
    return () => {
      ativo = false;
    };
  }, [precisaBaixar, uid, avaliacaoId, palavra.id, tentativa]);
  if (palavra.pulada || (!palavra.arquivo && !palavra.resposta?.audioPath))
    return <Aviso icone={CircleSlash} texto={t('rev.semAudio')} />;
  if (erro)
    return (
      <Aviso alerta tom="erro" icone={FileAudio} texto={t(erro)}>
        <Botao
          titulo={t('comum.tentarNovamente')}
          variante="secundario"
          onPress={() => {
            setTentativa(tentativa + 1);
          }}
        />
      </Aviso>
    );
  if (!uri) return <Carregando texto={t('rev.carregando')} />;
  return <Player key={uri} uri={uri} titulo={palavra.palavra} />;
}

function Revisao({
  palavras,
  indice,
  avaliacaoId,
  uid,
  local,
  conectado,
  irPara,
  fechar,
}: {
  palavras: Palavra[];
  indice: number;
  avaliacaoId: string;
  uid: string;
  local: boolean;
  conectado: boolean;
  irPara: (i: number) => void;
  fechar: () => void;
}) {
  const t = useT();
  const p = palavras[indice] as Palavra;
  const [transcricao, setTranscricao] = useState(p.resposta?.transcricaoFinal ?? '');
  const [erro, setErro] = useState<Chave | null>(null);
  const [estado, setEstado] = useState<Chave | null>(p.resposta?.revisado ? 'rev.salva' : null);
  const [ocupado, setOcupado] = useState(false);
  const podeRevisar = !local && Boolean(p.resposta) && !p.pulada;

  async function salvar(proxima: boolean) {
    const valido = transcricaoSchema.safeParse(transcricao);
    if (!valido.success) {
      setErro('val.ipa');
      return;
    }
    setErro(null);
    setOcupado(true);
    const escrita = updateDoc(doc(db, 'avaliacoes', avaliacaoId, 'respostas', p.id), {
      transcricaoFinal: valido.data,
      revisado: true,
      atualizadoEm: serverTimestamp(),
    });
    esquecerContagem(avaliacaoId);
    try {
      // Sem conexão a escrita fica na fila do Firestore e é confirmada depois.
      if (conectado) await escrita;
      else void escrita.catch(() => undefined);
      setEstado(conectado ? 'rev.salva' : 'rev.salvaOffline');
      if (proxima && indice + 1 < palavras.length) irPara(indice + 1);
    } catch (e) {
      setErro(chaveDoErro(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <View style={estilos.tela}>
      <Voltar titulo={t('rev.lista')} onPress={fechar} />
      <View style={estilos.cabecalho}>
        <Texto tipo="pequeno" cor="suave" accessibilityLiveRegion="polite">
          {t('rev.posicao', { atual: indice + 1, total: palavras.length })}
        </Texto>
        <Titulo>{p.palavra}</Titulo>
        {p.esperada && <Texto cor="suave">{t('palavra.esperada', { ipa: p.esperada })}</Texto>}
        <EstadoPalavra p={p} />
      </View>
      <AudioDaPalavra palavra={p} avaliacaoId={avaliacaoId} uid={uid} />
      {p.resposta?.anotacaoFono && (
        <Cartao plano>
          <Texto tipo="rotulo">{t('campo.anotacao')}</Texto>
          <Texto>{p.resposta.anotacaoFono}</Texto>
        </Cartao>
      )}
      {podeRevisar && (
        <Cartao>
          <Campo
            label={t('campo.ipa')}
            value={transcricao}
            onChangeText={(v) => {
              setTranscricao(v);
              setEstado(null);
              setErro(null);
            }}
            erro={erro ? t(erro) : undefined}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={64}
          />
          {estado && (
            <Aviso
              alerta
              tom={estado === 'rev.salva' ? 'sucesso' : 'atencao'}
              icone={CircleCheck}
              texto={t(estado)}
            />
          )}
          <Botao
            titulo={t(ocupado ? 'rev.salvando' : 'rev.salvar')}
            icone={Check}
            carregando={ocupado}
            disabled={!transcricao.trim()}
            onPress={() => {
              void salvar(false);
            }}
          />
          {indice + 1 < palavras.length && (
            <Botao
              titulo={t('rev.salvarProxima')}
              icone={ArrowRight}
              iconeNoFim
              variante="secundario"
              disabled={ocupado || !transcricao.trim()}
              onPress={() => {
                void salvar(true);
              }}
            />
          )}
        </Cartao>
      )}
      <View style={estilos.navegacao}>
        <Botao
          style={base.flex}
          titulo={t('rev.anterior')}
          icone={ArrowLeft}
          variante="secundario"
          disabled={indice === 0 || ocupado}
          onPress={() => {
            irPara(indice - 1);
          }}
        />
        <Botao
          style={base.flex}
          titulo={t('rev.proxima')}
          icone={ArrowRight}
          iconeNoFim
          variante="secundario"
          disabled={indice + 1 >= palavras.length || ocupado}
          onPress={() => {
            irPara(indice + 1);
          }}
        />
      </View>
      <Botao titulo={t('rev.lista')} icone={List} variante="fantasma" onPress={fechar} />
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { gap: 16 },
  cabecalho: { gap: 6 },
  palavra: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingVertical: 8,
  },
  palavraTextos: { gap: 2 },
  numero: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navegacao: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
});
