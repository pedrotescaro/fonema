import { onAuthStateChanged, type User } from '@react-native-firebase/auth';
import { collection, orderBy, query, where } from '@react-native-firebase/firestore';
import { avaliacaoSchema, pacienteSchema, testeSchema } from '@fono/shared';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ArrowLeft,
  ClipboardList,
  Cloud,
  CloudOff,
  CloudUpload,
  House,
  Info,
  LogOut,
  RefreshCw,
  Settings,
  UsersRound,
  type LucideIcon,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  baixarCatalogo,
  listarAplicacoes,
  observarEnvio,
  prepararPerfil,
  salvarAplicacao,
  useEnvio,
} from './aplicacoes';
import { definirIdiomaDosEmails, sairDaConta } from './autenticacao';
import { BarraAbas, type Aba } from './BarraAbas';
import { useConectado, useLista } from './dados';
import type { Aplicacao } from './fila';
import { auth, converter, db, pronto } from './firebase';
import type { Chave } from './i18n-textos';
import { estadoConexao, juntarAvaliacoes, rotuloConexao, type EstadoConexao } from './modelo';
import { usePreferencias } from './preferencias';
import { useT, useTema } from './tema';
import { AplicarItem } from './telas/Aplicacao';
import { DetalheAvaliacao, ListaAvaliacoes } from './telas/Avaliacoes';
import { Conta, type RotaConta } from './telas/Conta';
import { Entrada } from './telas/Entrada';
import { Inicio } from './telas/Inicio';
import { CadastroPaciente, FichaPaciente, ListaPacientes, MAXIMO_FIGURAS } from './telas/Pacientes';
import {
  Aviso,
  Botao,
  Carregando,
  Cartao,
  Marca,
  Texto,
  Titulo,
  coresDoTom,
  estilos as base,
  type Tom,
} from './ui';

type Destino = 'inicio' | 'pacientes' | 'avaliacoes' | 'conta';
type RotaPacientes =
  { tipo: 'lista'; escolher?: boolean } | { tipo: 'cadastro' } | { tipo: 'ficha'; id: string };
type RotaAvaliacoes = { tipo: 'lista' } | { tipo: 'detalhe'; id: string };

const visualConexao: Record<EstadoConexao, { icone: LucideIcon; tom: Tom }> = {
  online: { icone: Cloud, tom: 'neutro' },
  semConexao: { icone: CloudOff, tom: 'atencao' },
  sincronizando: { icone: RefreshCw, tom: 'info' },
  pendente: { icone: CloudUpload, tom: 'atencao' },
};

function StatusConexao({ estado, pendentes }: { estado: EstadoConexao; pendentes: number }) {
  const { cores, tipos } = useTema();
  const t = useT();
  const { icone: Icone, tom } = visualConexao[estado];
  const c = coresDoTom(cores, tom);
  const rotulo = t(rotuloConexao[estado]);
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      accessibilityLabel={[
        t('status.a11y', { estado: rotulo }),
        pendentes ? t.plural('fila.aguardando', pendentes) : null,
      ]
        .filter(Boolean)
        .join('. ')}
      style={[estilos.status, { backgroundColor: c.fundo }]}
    >
      <Icone size={16} color={c.texto} accessible={false} />
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.4}
        style={[tipos.pequeno, estilos.statusTexto, { color: c.texto }]}
      >
        {rotulo}
        {pendentes > 0 && estado !== 'online' ? ` · ${pendentes}` : ''}
      </Text>
    </View>
  );
}

function Cabecalho({ direita }: { direita?: ReactNode }) {
  const { width } = useWindowDimensions();
  return (
    <View style={[estilos.cabecalho, { paddingHorizontal: width < 360 ? 14 : 20 }]}>
      <View style={estilos.cabecalhoInterno}>
        <Marca tamanho={width < 360 ? 28 : 32} />
        {direita}
      </View>
    </View>
  );
}

function useMargens() {
  const { width } = useWindowDimensions();
  return width < 360 ? 14 : width < 600 ? 18 : 32;
}

function Area({ user }: { user: User }) {
  const t = useT();
  const { cores } = useTema();
  const margem = useMargens();
  const conectado = useConectado();
  const { uid } = user;

  useEnvio((s) => s.versao);
  const fase = useEnvio((s) => s.fase);
  const locais = listarAplicacoes(uid).filter((a) => a.uid === uid);
  useEffect(() => observarEnvio(uid, conectado), [uid, conectado]);

  const pq = useMemo(
    () =>
      query(
        collection(db, 'pacientes').withConverter(converter(pacienteSchema)),
        where('profissionalId', '==', uid),
        orderBy('apelido'),
      ),
    [uid],
  );
  const tq = useMemo(
    () =>
      query(
        collection(db, 'testes').withConverter(converter(testeSchema)),
        where('ativo', '==', true),
      ),
    [],
  );
  const aq = useMemo(
    () =>
      query(
        collection(db, 'avaliacoes').withConverter(converter(avaliacaoSchema)),
        where('profissionalId', '==', uid),
        orderBy('aplicadaEm', 'desc'),
      ),
    [uid],
  );
  const pacientes = useLista(pq);
  const testes = useLista(tq);
  const remotas = useLista(aq);

  // Com conexão, deixa as figuras prontas para uma aplicação futura sem internet.
  const idsTestes = testes.itens.map((x) => x.id).join('|');
  useEffect(() => {
    if (!conectado || !idsTestes) return;
    for (const id of idsTestes.split('|'))
      baixarCatalogo(id, MAXIMO_FIGURAS).catch(() => undefined);
  }, [conectado, idsTestes]);

  const pendentes = locais.filter((a) => a.finalizada);
  const rascunhos = locais.filter((a) => !a.finalizada).sort((x, y) => y.iniciada - x.iniciada);
  // `locais` é relido do MMKV a cada versão da fila; a junção é barata.
  const linhas = juntarAvaliacoes(
    locais,
    remotas.itens.map((r) => ({
      id: r.id,
      pacienteId: r.pacienteId,
      testeId: r.testeId,
      status: r.status,
      aplicadaEm: r.aplicadaEm.toMillis(),
      total: r.itensSelecionados?.length ?? r.resumo?.totalItens ?? 0,
    })),
    fase === 'enviando',
  );
  const nomes = useMemo(
    () => new Map(pacientes.itens.map((p) => [p.id, p.apelido] as const)),
    [pacientes.itens],
  );
  const nomePaciente = useCallback(
    (id: string) => nomes.get(id) ?? t('aval.pacienteDesconhecido'),
    [nomes, t],
  );

  const [aba, setAba] = useState<Destino>('inicio');
  const [rotaPacientes, setRotaPacientes] = useState<RotaPacientes>({ tipo: 'lista' });
  const [rotaAvaliacoes, setRotaAvaliacoes] = useState<RotaAvaliacoes>({ tipo: 'lista' });
  const [rotaConta, setRotaConta] = useState<RotaConta>('raiz');
  const [aplicacao, setAplicacao] = useState<{ a: Aplicacao; indice: number }>();
  const [aviso, setAviso] = useState<'salvaLocal' | 'enviada' | null>(null);
  const [alturaBarra, setAlturaBarra] = useState(96);
  const scroll = useRef<ScrollView>(null);

  // Ao terminar o envio da aplicação recém-finalizada, troca o aviso.
  useEffect(() => {
    if (aviso === 'salvaLocal' && pendentes.length === 0 && fase === 'parado') setAviso('enviada');
  }, [aviso, pendentes.length, fase]);

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [aba, rotaPacientes, rotaAvaliacoes, rotaConta]);

  const naRaiz =
    (aba === 'pacientes' && rotaPacientes.tipo === 'lista') ||
    (aba === 'avaliacoes' && rotaAvaliacoes.tipo === 'lista') ||
    (aba === 'conta' && rotaConta === 'raiz') ||
    aba === 'inicio';

  function voltarNaAba() {
    if (aba === 'pacientes') setRotaPacientes({ tipo: 'lista' });
    else if (aba === 'avaliacoes') setRotaAvaliacoes({ tipo: 'lista' });
    else if (aba === 'conta') setRotaConta('raiz');
  }

  useEffect(() => {
    if (aplicacao) return;
    const s = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!naRaiz) {
        voltarNaAba();
        return true;
      }
      if (aba !== 'inicio') {
        setAba('inicio');
        return true;
      }
      return false;
    });
    return () => {
      s.remove();
    };
  });

  function trocarAba(destino: Destino) {
    if (destino === aba) voltarNaAba();
    setAba(destino);
  }

  function abrirAplicacao(job: Aplicacao) {
    if (job.uid !== uid) return;
    setAviso(null);
    setAplicacao({
      a: job,
      indice: Math.max(
        0,
        job.itens.findIndex(({ id }) => !job.respostas[id]),
      ),
    });
  }

  function avancar(job: Aplicacao) {
    if (!aplicacao) return;
    if (aplicacao.indice + 1 < job.itens.length) {
      setAplicacao({ a: job, indice: aplicacao.indice + 1 });
      return;
    }
    const faltante = job.itens.findIndex(({ id }) => !job.respostas[id]);
    if (faltante !== -1) {
      setAplicacao({ a: job, indice: faltante });
      return;
    }
    salvarAplicacao({ ...job, finalizada: true });
    setAplicacao(undefined);
    setRotaPacientes({ tipo: 'lista' });
    setAba('inicio');
    setAviso('salvaLocal');
  }

  function abrirAvaliacao(id: string) {
    setRotaAvaliacoes({ tipo: 'detalhe', id });
    setAba('avaliacoes');
  }

  function abrirPaciente(id: string) {
    setRotaPacientes({ tipo: 'ficha', id });
    setAba('pacientes');
  }

  if (aplicacao)
    return (
      <AplicarItem
        key={`${aplicacao.a.id}:${aplicacao.indice}`}
        a={aplicacao.a}
        indice={aplicacao.indice}
        paciente={nomePaciente(aplicacao.a.pacienteId)}
        atualizar={(a) => {
          setAplicacao({ a, indice: aplicacao.indice });
        }}
        avancar={avancar}
        anterior={() => {
          setAplicacao({ a: aplicacao.a, indice: aplicacao.indice - 1 });
        }}
        fechar={() => {
          setAplicacao(undefined);
        }}
      />
    );

  function conteudo() {
    if (aba === 'inicio')
      return (
        <Inicio
          nome={user.displayName?.split(' ')[0] ?? null}
          rascunhos={rascunhos}
          recentes={linhas.filter((l) => l.situacao !== 'rascunho').slice(0, 3)}
          nomePaciente={nomePaciente}
          pendentes={pendentes.length}
          conectado={conectado}
          aviso={aviso}
          novaAvaliacao={() => {
            setRotaPacientes({ tipo: 'lista', escolher: true });
            setAba('pacientes');
          }}
          retomar={abrirAplicacao}
          abrirAvaliacao={abrirAvaliacao}
          verTodas={() => {
            setRotaAvaliacoes({ tipo: 'lista' });
            setAba('avaliacoes');
          }}
        />
      );
    if (aba === 'pacientes') {
      if (rotaPacientes.tipo === 'cadastro')
        return (
          <CadastroPaciente
            uid={uid}
            voltar={() => {
              setRotaPacientes({ tipo: 'lista' });
            }}
            criado={(id) => {
              setRotaPacientes({ tipo: 'ficha', id });
            }}
          />
        );
      if (rotaPacientes.tipo === 'ficha') {
        const paciente = pacientes.itens.find((p) => p.id === rotaPacientes.id);
        if (!paciente || paciente.profissionalId !== uid)
          return <Carregando texto={t('pacientes.carregando')} />;
        return (
          <FichaPaciente
            key={paciente.id}
            paciente={paciente}
            avaliacoes={linhas.filter((l) => l.pacienteId === paciente.id)}
            rascunho={rascunhos.find((a) => a.pacienteId === paciente.id)}
            conectado={conectado}
            testes={testes.itens}
            voltar={() => {
              setRotaPacientes({ tipo: 'lista' });
            }}
            iniciar={abrirAplicacao}
            retomar={abrirAplicacao}
            abrirAvaliacao={abrirAvaliacao}
          />
        );
      }
      return (
        <ListaPacientes
          pacientes={pacientes.itens}
          carregando={pacientes.carregando}
          erro={pacientes.erro ?? testes.erro}
          ultimaAvaliacao={(id) => linhas.find((l) => l.pacienteId === id)?.data}
          conectado={conectado}
          escolher={Boolean(rotaPacientes.escolher)}
          abrir={(id) => {
            setRotaPacientes({ tipo: 'ficha', id });
          }}
          cadastrar={() => {
            setRotaPacientes({ tipo: 'cadastro' });
          }}
        />
      );
    }
    if (aba === 'avaliacoes') {
      if (rotaAvaliacoes.tipo === 'detalhe') {
        const linha = linhas.find((l) => l.id === rotaAvaliacoes.id);
        if (!linha) return <Carregando texto={t('aval.carregando')} />;
        return (
          <DetalheAvaliacao
            key={linha.id}
            linha={linha}
            remota={remotas.itens.find((r) => r.id === linha.id)}
            paciente={nomePaciente(linha.pacienteId)}
            uid={uid}
            conectado={conectado}
            voltar={() => {
              setRotaAvaliacoes({ tipo: 'lista' });
            }}
            abrirPaciente={() => {
              abrirPaciente(linha.pacienteId);
            }}
            retomar={abrirAplicacao}
          />
        );
      }
      return (
        <ListaAvaliacoes
          linhas={linhas}
          carregando={remotas.carregando}
          erro={remotas.erro}
          conectado={conectado}
          nomePaciente={nomePaciente}
          abrir={abrirAvaliacao}
        />
      );
    }
    return (
      <Conta
        user={user}
        rota={rotaConta}
        abrir={setRotaConta}
        pendentes={pendentes.length}
        voltarApresentacao={() => {
          router.back();
        }}
      />
    );
  }

  const abas: Aba<Destino>[] = [
    { id: 'inicio', titulo: t('aba.inicio'), icone: House },
    { id: 'pacientes', titulo: t('aba.pacientes'), icone: UsersRound },
    { id: 'avaliacoes', titulo: t('aba.avaliacoes'), icone: ClipboardList },
    { id: 'conta', titulo: t('aba.conta'), icone: Settings },
  ];

  return (
    <View style={base.flex}>
      <Cabecalho
        direita={
          <StatusConexao
            estado={estadoConexao({ conectado, fase, pendentes: pendentes.length })}
            pendentes={pendentes.length}
          />
        }
      />
      <KeyboardAvoidingView style={base.flex} behavior="padding">
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          style={{ backgroundColor: cores.fundo }}
          contentContainerStyle={[
            estilos.conteudo,
            { paddingHorizontal: margem, paddingBottom: alturaBarra + 20 },
          ]}
        >
          <View style={estilos.coluna}>{conteudo()}</View>
        </ScrollView>
      </KeyboardAvoidingView>
      <BarraAbas abas={abas} ativa={aba} aoEscolher={trocarAba} aoMedirAltura={setAlturaBarra} />
    </View>
  );
}

function SemPerfil({ user, tentar }: { user: User; tentar: () => void }) {
  const t = useT();
  return (
    <Cartao>
      <Titulo tipo="subtitulo">{t('sessao.contaConectada')}</Titulo>
      {user.email && <Texto tipo="forte">{user.email}</Texto>}
      <Aviso alerta tom="atencao" icone={Info} texto={t('erro.perfil')} />
      <Botao titulo={t('comum.tentarNovamente')} onPress={tentar} />
      <Botao
        titulo={t('sessao.sair')}
        icone={LogOut}
        variante="secundario"
        onPress={() => {
          void sairDaConta(user);
        }}
      />
    </Cartao>
  );
}

export default function Clinica() {
  const { cores, escuro } = useTema();
  const t = useT();
  const margem = useMargens();
  const idioma = usePreferencias((s) => s.idioma);
  const [sessao, setSessao] = useState<{ user: User; semAcesso: boolean } | null>();
  const [erro, setErro] = useState<Chave | null>(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    definirIdiomaDosEmails(idioma);
  }, [idioma]);

  useEffect(() => {
    let ativo = true;
    let revisao = 0;
    let fechar: (() => void) | undefined;
    void pronto
      .then(() => {
        if (!ativo) return;
        fechar = onAuthStateChanged(auth, (conta) => {
          if (!ativo) return;
          const atual = ++revisao;
          if (!conta) {
            setSessao(null);
            return;
          }
          setSessao(undefined);
          // Sem rede, a sessão local ainda permite retomar rascunhos já baixados.
          void prepararPerfil()
            .then(() => false)
            .catch(() => true)
            .then((semAcesso) => {
              if (ativo && revisao === atual) setSessao({ user: conta, semAcesso });
            });
        });
      })
      .catch(() => {
        if (ativo) setErro('erro.firebase');
      });
    return () => {
      ativo = false;
      fechar?.();
    };
  }, [tentativa]);

  const logado = sessao && !sessao.semAcesso && !erro;

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[base.flex, { backgroundColor: cores.fundo }]}
    >
      <StatusBar style={escuro ? 'light' : 'dark'} />
      {logado ? (
        <Area key={sessao.user.uid} user={sessao.user} />
      ) : (
        <>
          <Cabecalho
            direita={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('sessao.voltarApresentacao')}
                hitSlop={6}
                onPress={() => {
                  router.back();
                }}
                style={({ pressed }) => [estilos.voltarTopo, pressed && base.pressionado]}
              >
                <ArrowLeft size={20} color={cores.tinta} accessible={false} />
              </Pressable>
            }
          />
          <KeyboardAvoidingView style={base.flex} behavior="padding">
            <SafeAreaView edges={['bottom']} style={base.flex}>
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={[estilos.conteudo, { paddingHorizontal: margem }]}
              >
                <View style={[estilos.coluna, estilos.colunaEntrada]}>
                  {erro ? (
                    <Aviso alerta tom="erro" icone={Info} texto={t(erro)} />
                  ) : sessao === undefined ? (
                    <Carregando texto={t('sessao.carregando')} />
                  ) : sessao?.semAcesso ? (
                    <SemPerfil
                      user={sessao.user}
                      tentar={() => {
                        setSessao(undefined);
                        setTentativa(tentativa + 1);
                      }}
                    />
                  ) : (
                    <Entrada />
                  )}
                </View>
              </ScrollView>
            </SafeAreaView>
          </KeyboardAvoidingView>
        </>
      )}
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  cabecalho: { paddingTop: 6, paddingBottom: 6 },
  cabecalhoInterno: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    flexShrink: 1,
  },
  statusTexto: { fontFamily: 'Inter_600SemiBold', flexShrink: 1 },
  voltarTopo: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  conteudo: { flexGrow: 1, paddingTop: 8 },
  coluna: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  colunaEntrada: { maxWidth: 520, paddingBottom: 24 },
});
