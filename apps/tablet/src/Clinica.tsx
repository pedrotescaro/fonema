import { useNetInfo } from '@react-native-community/netinfo';
import {
  GoogleSignin,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from '@react-native-firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type Query,
} from '@react-native-firebase/firestore';
import {
  consentimentoSchema,
  avaliacaoSchema,
  respostaSchema,
  itemTesteSchema,
  pacienteSchema,
  testeSchema,
  type ComId,
  type Consentimento,
  type Paciente,
  type Teste,
} from '@fono/shared';
import { router } from 'expo-router';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { StatusBar } from 'expo-status-bar';
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Check,
  ChevronRight,
  ClipboardList,
  House,
  Mic,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Settings,
  SkipForward,
  Square,
  UserRound,
  type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  BackHandler,
  Image,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { auth, converter, db, googleWebClientId, pronto } from './firebase';
import {
  criarPaciente,
  baixarAudio,
  prepararPerfil,
  gravarResposta,
  listarAplicacoes,
  observarEnvio,
  prepararAplicacao,
  registrarConsentimento,
  salvarAplicacao,
  useEnvio,
} from './aplicacoes';
import { type Aplicacao } from './fila';
import { useGravacao } from './gravar';
import logo from '../assets/adaptive-icon.png';
import marcaGoogle from '../assets/google-g.png';

if (googleWebClientId) GoogleSignin.configure({ webClientId: googleWebClientId });

async function sairDaConta(user: User) {
  if (googleWebClientId && user.providerData.some(({ providerId }) => providerId === 'google.com'))
    await GoogleSignin.signOut().catch(() => undefined);
  await signOut(auth);
}

function mensagem(e: unknown) {
  if (typeof e === 'object' && e && 'code' in e) {
    if (String(e.code).includes('invalid-credential') || String(e.code).includes('wrong-password'))
      return 'Confira o e-mail e a senha.';
    if (e.code === 'auth/email-already-in-use') return 'Já existe uma conta com este e-mail.';
    if (e.code === 'auth/weak-password') return 'Use uma senha com pelo menos seis caracteres.';
    if (e.code === 'auth/invalid-email') return 'Confira o endereço de e-mail.';
    if (String(e.code).includes('permission-denied'))
      return 'A operação não está disponível para esta conta.';
    if (String(e.code).includes('network') || String(e.code).includes('unavailable'))
      return 'Confira a conexão e tente novamente.';
  }
  return e instanceof Error && !e.message.startsWith('[')
    ? e.message
    : 'Não foi possível completar a operação.';
}

function useLista<T>(consulta: Query<T>) {
  const [resultado, setResultado] = useState<{
    consulta: Query<T>;
    itens: T[];
    erro?: string;
  }>();
  useEffect(
    () =>
      onSnapshot(
        consulta,
        (snap) => {
          try {
            setResultado({ consulta, itens: snap.docs.map((d) => d.data()) });
          } catch {
            setResultado({ consulta, itens: [], erro: 'Há dados inválidos neste cadastro.' });
          }
        },
        (e) => {
          setResultado({ consulta, itens: [], erro: mensagem(e) });
        },
      ),
    [consulta],
  );
  if (resultado?.consulta !== consulta) return { itens: [], carregando: true, erro: undefined };
  return { ...resultado, carregando: false };
}

function Botao({
  titulo,
  onPress,
  secundario = false,
  disabled = false,
  icone: Icone,
  iconeNoFim = false,
  style,
}: {
  titulo: string;
  onPress: () => void;
  secundario?: boolean;
  disabled?: boolean;
  icone?: LucideIcon;
  iconeNoFim?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const icone = Icone && (
    <Icone size={18} color={secundario ? '#141414' : '#fff'} accessible={false} />
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.botao,
        secundario && styles.secundario,
        Icone && styles.botaoComIcone,
        (pressed || disabled) && styles.esmaecido,
        style,
      ]}
    >
      {!iconeNoFim && icone}
      <Text
        style={[
          styles.labelBotao,
          secundario && styles.labelSecundario,
          Icone && styles.labelComIcone,
        ]}
      >
        {titulo}
      </Text>
      {iconeNoFim && icone}
    </Pressable>
  );
}

function Campo({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={styles.campo}>
      <Text style={styles.forte}>{label}</Text>
      <TextInput
        style={styles.input}
        accessibilityLabel={label}
        placeholderTextColor="#555"
        {...props}
      />
    </View>
  );
}

function Quadro({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <View style={styles.quadro}>
      <Text accessibilityRole="header" style={styles.titulo}>
        {titulo}
      </Text>
      {children}
    </View>
  );
}

function Login() {
  const [cadastro, setCadastro] = useState(false);
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const operacao = useRef<'email' | 'google' | null>(null);
  const [enviando, setEnviando] = useState<'email' | 'google' | null>(null);
  async function entrar(metodo: 'email' | 'google') {
    if (operacao.current) return;
    operacao.current = metodo;
    setErro('');
    setEnviando(metodo);
    try {
      if (metodo === 'email') {
        const autenticar = cadastro ? createUserWithEmailAndPassword : signInWithEmailAndPassword;
        await autenticar(auth, email.trim(), senha);
        return;
      }
      if (!googleWebClientId) throw new Error('Use e-mail e senha nesta versão de demonstração.');
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const resposta = await GoogleSignin.signIn();
      if (!isSuccessResponse(resposta)) return;
      if (!resposta.data.idToken)
        throw new Error('O Google não autorizou a entrada. Tente novamente.');
      await signInWithCredential(auth, GoogleAuthProvider.credential(resposta.data.idToken));
    } catch (e) {
      const codigo = typeof e === 'object' && e && 'code' in e ? e.code : undefined;
      if (metodo === 'email') setErro(mensagem(e));
      else if (codigo === statusCodes.PLAY_SERVICES_NOT_AVAILABLE)
        setErro('Ative ou atualize o Google Play Services e tente novamente.');
      else if (codigo === 'auth/account-exists-with-different-credential')
        setErro('Este e-mail já usa outro método de entrada. Entre com e-mail e senha.');
      else if (codigo !== statusCodes.SIGN_IN_CANCELLED)
        setErro(codigo === 'auth/invalid-credential' ? 'O Google recusou a entrada.' : mensagem(e));
    } finally {
      operacao.current = null;
      setEnviando(null);
    }
  }
  return (
    <Quadro titulo={cadastro ? 'Criar conta' : 'Área profissional'}>
      <Campo
        label="E-mail"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
      />
      <Campo
        label="Senha"
        value={senha}
        onChangeText={setSenha}
        secureTextEntry
        autoComplete={cadastro ? 'new-password' : 'current-password'}
      />
      {erro !== '' && (
        <Text accessibilityRole="alert" style={styles.texto}>
          {erro}
        </Text>
      )}
      <Botao
        titulo={enviando === 'email' ? 'Aguarde…' : cadastro ? 'Cadastrar' : 'Entrar'}
        disabled={enviando !== null || !email.trim() || !senha}
        onPress={() => {
          void entrar('email');
        }}
      />
      <Pressable
        accessibilityLabel="Entrar com Google"
        accessibilityRole="button"
        accessibilityState={{ disabled: enviando !== null, busy: enviando === 'google' }}
        style={({ pressed }) => [
          styles.botaoGoogle,
          (pressed || enviando !== null) && styles.esmaecido,
        ]}
        disabled={enviando !== null}
        onPress={() => {
          void entrar('google');
        }}
      >
        <Image source={marcaGoogle} style={{ width: 20, height: 20 }} accessible={false} />
        <Text style={[styles.labelBotao, styles.labelSecundario]}>
          {enviando === 'google' ? 'Conectando…' : 'Entrar com Google'}
        </Text>
      </Pressable>
      <Botao
        titulo={cadastro ? 'Já tenho uma conta' : 'Criar conta com e-mail'}
        secundario
        disabled={enviando !== null}
        onPress={() => {
          setErro('');
          setCadastro(!cadastro);
        }}
      />
    </Quadro>
  );
}

function CadastroPaciente({ uid, voltar }: { uid: string; voltar: () => void }) {
  const [dados, setDados] = useState({
    apelido: '',
    dataNascimento: '',
    responsavelNome: '',
    responsavelContato: '',
  });
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function salvar() {
    setOcupado(true);
    setErro('');
    try {
      await criarPaciente({ ...dados, profissionalId: uid });
      voltar();
    } catch {
      setErro('Confira os dados e use AAAA-MM-DD para a data de nascimento.');
    } finally {
      setOcupado(false);
    }
  }
  return (
    <Quadro titulo="Cadastrar paciente">
      <Campo
        label="Apelido da criança"
        value={dados.apelido}
        maxLength={60}
        onChangeText={(apelido) => {
          setDados({ ...dados, apelido });
        }}
      />
      <Campo
        label="Data de nascimento (AAAA-MM-DD)"
        value={dados.dataNascimento}
        maxLength={10}
        onChangeText={(dataNascimento) => {
          setDados({ ...dados, dataNascimento });
        }}
      />
      <Campo
        label="Nome do responsável"
        value={dados.responsavelNome}
        maxLength={120}
        onChangeText={(responsavelNome) => {
          setDados({ ...dados, responsavelNome });
        }}
      />
      <Campo
        label="Contato do responsável"
        value={dados.responsavelContato}
        maxLength={120}
        onChangeText={(responsavelContato) => {
          setDados({ ...dados, responsavelContato });
        }}
      />
      {erro !== '' && (
        <Text accessibilityRole="alert" style={styles.texto}>
          {erro}
        </Text>
      )}
      <View style={styles.acoes}>
        <Botao titulo="Voltar" secundario onPress={voltar} />
        <Botao
          titulo="Salvar paciente"
          disabled={ocupado}
          onPress={() => {
            void salvar();
          }}
        />
      </View>
    </Quadro>
  );
}

function Consentimento({
  paciente,
  voltar,
  conectado,
  testes,
  iniciar,
}: {
  paciente: ComId<Paciente>;
  voltar: () => void;
  conectado: boolean;
  testes: ComId<Teste>[];
  iniciar: (a: Aplicacao) => void;
}) {
  const consulta = useMemo(
    () =>
      query(
        collection(db, 'pacientes', paciente.id, 'consentimentos').withConverter(
          converter(consentimentoSchema),
        ),
        orderBy('aceitoEm', 'desc'),
      ),
    [paciente.id],
  );
  const lista = useLista<ComId<Consentimento>>(consulta);
  const [nome, setNome] = useState(paciente.responsavelNome);
  const [aceito, setAceito] = useState(false);
  const [salvo, setSalvo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const [teste, setTeste] = useState<ComId<Teste>>();
  const consentimento = salvo || lista.itens[0]?.id;
  async function registrar() {
    setOcupado(true);
    setErro('');
    try {
      setSalvo(await registrarConsentimento(paciente.id, paciente.profissionalId, nome));
    } catch (e) {
      setErro(mensagem(e));
    } finally {
      setOcupado(false);
    }
  }
  async function abrirTeste(id: string, quantidade: number) {
    if (!consentimento) return;
    setOcupado(true);
    setErro('');
    try {
      iniciar(await prepararAplicacao(id, paciente, consentimento, conectado, quantidade));
    } catch (e) {
      setErro(mensagem(e));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <Quadro titulo={paciente.apelido}>
      <Botao titulo="Voltar aos pacientes" secundario onPress={voltar} disabled={ocupado} />
      {(erro || lista.erro) && (
        <Text accessibilityRole="alert" style={styles.texto}>
          {erro || lista.erro}
        </Text>
      )}
      {lista.carregando && <Text style={styles.texto}>Carregando consentimentos…</Text>}
      {!lista.carregando && !consentimento && (
        <>
          <Text style={styles.subtitulo}>Consentimento do responsável</Text>
          <Text style={styles.texto}>
            A sessão grava a produção de fala para revisão pelo profissional responsável. O
            responsável pode solicitar acesso ou exclusão dos dados ao profissional.
          </Text>
          <Campo
            label="Nome de quem autorizou"
            value={nome}
            onChangeText={setNome}
            maxLength={120}
          />
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: aceito }}
            onPress={() => {
              setAceito(!aceito);
            }}
            style={styles.linha}
          >
            <Text style={styles.forte}>
              {aceito ? '☑' : '☐'} O responsável autorizou a gravação para esta avaliação.
            </Text>
          </Pressable>
          <Botao
            titulo="Registrar consentimento"
            disabled={!nome.trim() || !aceito || ocupado || !conectado}
            onPress={() => {
              void registrar();
            }}
          />
          {!conectado && (
            <Text style={styles.texto}>Conecte-se para registrar um novo consentimento.</Text>
          )}
        </>
      )}
      {consentimento && (
        <>
          <Text style={styles.subtitulo}>Preparar aplicação</Text>
          {!testes.length && <Text style={styles.texto}>Nenhum teste ativo disponível.</Text>}
          {!teste &&
            testes.map((t) => (
              <Botao
                key={t.id}
                titulo={t.nome}
                disabled={ocupado}
                onPress={() => {
                  setTeste(t);
                }}
              />
            ))}
          {teste && (
            <QuantidadeFiguras
              key={teste.id}
              teste={teste}
              ocupado={ocupado}
              voltar={() => {
                setTeste(undefined);
              }}
              iniciar={(total) => {
                void abrirTeste(teste.id, total);
              }}
            />
          )}
        </>
      )}
    </Quadro>
  );
}

function QuantidadeFiguras({
  teste,
  ocupado,
  voltar,
  iniciar,
}: {
  teste: ComId<Teste>;
  ocupado: boolean;
  voltar: () => void;
  iniciar: (total: number) => void;
}) {
  const consulta = useMemo(
    () =>
      query(
        collection(db, 'testes', teste.id, 'itens').withConverter(converter(itemTesteSchema)),
        orderBy('ordem'),
      ),
    [teste.id],
  );
  const { itens, carregando, erro } = useLista(consulta);
  const [entrada, setTexto] = useState<string>();
  const total = Math.min(100, itens.length);
  const texto = entrada ?? String(Math.min(5, total));
  const quantidade = Number(texto);
  const valido = Number.isInteger(quantidade) && quantidade >= 1 && quantidade <= total;
  function ajustar(delta: number) {
    setTexto(String(Math.max(1, Math.min(total, quantidade + delta))));
  }
  return (
    <View style={styles.selecaoFiguras}>
      <Text style={styles.forte}>{teste.nome}</Text>
      <Text style={styles.texto}>
        {carregando ? 'Carregando catálogo…' : `${total} figuras disponíveis`}
      </Text>
      {(erro || (!carregando && !total)) && (
        <Text accessibilityRole="alert" style={styles.texto}>
          {erro || 'Este catálogo ainda está vazio.'}
        </Text>
      )}
      {total > 0 && (
        <>
          <Text style={styles.forte}>Quantidade de figuras</Text>
          <View style={styles.contador}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Diminuir quantidade"
              style={styles.ajuste}
              disabled={ocupado || quantidade <= 1}
              onPress={() => {
                ajustar(-1);
              }}
            >
              <Minus color="#141414" size={19} />
            </Pressable>
            <TextInput
              accessibilityLabel="Quantidade de figuras"
              style={styles.quantidade}
              keyboardType="number-pad"
              editable={!ocupado}
              maxLength={3}
              value={texto}
              onChangeText={(valor) => {
                setTexto(valor.replace(/\D/gu, ''));
              }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Aumentar quantidade"
              style={styles.ajuste}
              disabled={ocupado || quantidade >= total}
              onPress={() => {
                ajustar(1);
              }}
            >
              <Plus color="#141414" size={19} />
            </Pressable>
          </View>
          <View style={styles.opcoes}>
            {[...new Set([1, 2, 5, 10, total])]
              .filter((n) => n <= total)
              .map((n) => (
                <Pressable
                  key={n}
                  accessibilityRole="button"
                  accessibilityState={{ selected: quantidade === n }}
                  disabled={ocupado}
                  accessibilityLabel={n === total ? `Todas as ${total} figuras` : `${n} figuras`}
                  style={[styles.opcao, quantidade === n && styles.opcaoAtiva]}
                  onPress={() => {
                    setTexto(String(n));
                  }}
                >
                  <Text style={[styles.forte, quantidade === n && styles.textoInvertido]}>
                    {n === total && total > 10 ? 'Todas' : n}
                  </Text>
                </Pressable>
              ))}
          </View>
          {!valido && <Text style={styles.texto}>Escolha entre 1 e {total}.</Text>}
          <Botao
            titulo={ocupado ? 'Preparando figuras…' : 'Começar avaliação'}
            disabled={!valido || ocupado}
            onPress={() => {
              iniciar(quantidade);
            }}
          />
        </>
      )}
      <Botao titulo="Trocar catálogo" secundario disabled={ocupado} onPress={voltar} />
    </View>
  );
}

function PlayerGravacao({ uri }: { uri: string }) {
  const player = useAudioPlayer(uri);
  const audio = useAudioPlayerStatus(player);
  const final = audio.duration > 0 && audio.currentTime >= audio.duration - 0.1;
  const posicao =
    audio.duration > 0 ? Math.min(100, (100 * audio.currentTime) / audio.duration) : 0;
  function tempo(segundos: number) {
    const n = Math.max(0, Math.floor(segundos));
    return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
  }
  return (
    <View style={styles.player}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={audio.playing ? 'Pausar áudio' : 'Ouvir gravação'}
        accessibilityState={{ disabled: !audio.isLoaded }}
        disabled={!audio.isLoaded}
        style={({ pressed }) => [
          styles.playerBotao,
          (pressed || !audio.isLoaded) && styles.esmaecido,
        ]}
        onPress={() => {
          if (audio.playing) player.pause();
          else if (final)
            void player
              .seekTo(0)
              .then(() => {
                player.play();
              })
              .catch(() => undefined);
          else player.play();
        }}
      >
        {audio.playing ? (
          <Pause color="#141414" fill="#141414" size={22} />
        ) : (
          <Play color="#141414" fill="#141414" size={22} />
        )}
      </Pressable>
      <View style={styles.playerFaixa}>
        <Text style={[styles.forte, styles.textoInvertido]}>Gravação da palavra</Text>
        <View
          style={styles.playerTrilho}
          accessibilityRole="progressbar"
          accessibilityLabel="Progresso da gravação"
          accessibilityValue={{ min: 0, max: 100, now: Math.round(posicao) }}
        >
          <View style={[styles.playerProgresso, { width: `${posicao}%` }]} />
        </View>
        <View style={styles.playerTempos}>
          <Text style={styles.playerTempo}>{tempo(audio.currentTime)}</Text>
          <Text style={styles.playerTempo}>{tempo(audio.duration)}</Text>
        </View>
      </View>
    </View>
  );
}

function AplicarItem({
  a,
  indice,
  atualizar,
  avancar,
  anterior,
  fechar,
}: {
  a: Aplicacao;
  indice: number;
  atualizar: (a: Aplicacao) => void;
  avancar: (a: Aplicacao) => void;
  anterior: () => void;
  fechar: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const ladoALado = width > height && width >= 720;
  const item = a.itens[indice];
  const [anotacao, setAnotacao] = useState(item ? (a.respostas[item.id]?.anotacao ?? '') : '');
  const [erro, setErro] = useState('');
  const gravacao = useGravacao((bytes) => {
    if (item) atualizar(gravarResposta(a, item.id, anotacao, bytes));
  }, setErro);
  const bloqueada = useRef(false);
  const [iniciando, setIniciando] = useState(false);
  const ocupado = gravacao.isStreaming || iniciando;
  useEffect(() => {
    const s = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!ocupado) fechar();
      return true;
    });
    return () => {
      s.remove();
    };
  }, [ocupado, fechar]);
  if (!item)
    return (
      <Quadro titulo="Figura indisponível">
        <Botao titulo="Voltar" onPress={fechar} />
      </Quadro>
    );
  const resposta = a.respostas[item.id];
  const ultima = indice === a.itens.length - 1;
  async function capturar() {
    if (bloqueada.current) return;
    bloqueada.current = true;
    setIniciando(true);
    setErro('');
    try {
      await gravacao.iniciar();
    } catch {
      setErro('Não foi possível acessar o microfone.');
    } finally {
      setIniciando(false);
      bloqueada.current = false;
    }
  }
  function pular() {
    if (!item) return;
    try {
      avancar(gravarResposta(a, item.id, anotacao, null));
    } catch {
      setErro('Não foi possível salvar este item. Tente novamente.');
    }
  }
  function continuar() {
    if (!resposta || !item) return;
    const atual = {
      ...a,
      respostas: {
        ...a.respostas,
        [item.id]: { ...resposta, anotacao: anotacao.trim() || null },
      },
    };
    salvarAplicacao(atual);
    avancar(atual);
  }
  return (
    <View style={styles.area}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
        <View style={[styles.aplicar, ladoALado && styles.aplicarLadoALado]}>
          <View style={styles.estimulo}>
            <Text accessibilityRole="header" style={styles.subtitulo}>
              Figura {indice + 1} de {a.itens.length}
            </Text>
            <View style={styles.medidor}>
              <View
                style={[styles.nivel, { width: `${(100 * (indice + 1)) / a.itens.length}%` }]}
              />
            </View>
            <View style={styles.figura}>
              <Image
                source={{ uri: item.imagem }}
                style={styles.imagem}
                resizeMode="contain"
                accessible={false}
              />
            </View>
          </View>
          <View style={[styles.controles, ladoALado && styles.controlesLadoALado]}>
            <Campo
              label="Anotação do profissional"
              value={anotacao}
              onChangeText={setAnotacao}
              maxLength={500}
              editable={!ocupado}
            />
            {gravacao.isStreaming && (
              <View
                accessibilityRole="progressbar"
                accessibilityLabel="Nível do microfone"
                accessibilityValue={{ min: 0, max: 100, now: gravacao.nivel }}
                style={styles.medidor}
              >
                <View style={[styles.nivel, { width: `${gravacao.nivel}%` }]} />
              </View>
            )}
            {resposta && (
              <Text style={styles.texto}>
                {resposta.pulado ? 'Figura pulada' : 'Áudio salvo no tablet'}
              </Text>
            )}
            {resposta?.arquivo && !ocupado && (
              <PlayerGravacao key={resposta.arquivo} uri={resposta.arquivo} />
            )}
            {(erro || gravacao.alerta) && (
              <Text accessibilityRole="alert" style={styles.texto}>
                {erro || gravacao.alerta}
              </Text>
            )}
            {gravacao.isStreaming ? (
              <Botao titulo="Parar gravação" icone={Square} onPress={gravacao.parar} />
            ) : (
              <Botao
                titulo={
                  iniciando
                    ? 'Abrindo microfone…'
                    : resposta?.arquivo
                      ? 'Regravar áudio'
                      : 'Gravar palavra'
                }
                icone={resposta?.arquivo ? RotateCcw : Mic}
                secundario={Boolean(resposta?.arquivo)}
                disabled={iniciando}
                onPress={() => {
                  void capturar();
                }}
              />
            )}
          </View>
        </View>
      </ScrollView>
      <View style={styles.rodapeAplicacao}>
        <View style={styles.acoesAplicacao}>
          <View style={styles.linhaAplicacao}>
            <Botao
              style={styles.celulaAplicacao}
              titulo="Pular figura"
              icone={SkipForward}
              secundario
              disabled={ocupado}
              onPress={pular}
            />
            <Botao
              style={styles.celulaAplicacao}
              titulo="Salvar e sair"
              icone={Save}
              secundario
              disabled={ocupado}
              onPress={fechar}
            />
          </View>
          <View style={styles.linhaAplicacao}>
            <Botao
              style={styles.celulaAplicacao}
              titulo="Figura anterior"
              icone={ArrowLeft}
              secundario
              disabled={ocupado || indice === 0}
              onPress={anterior}
            />
            <Botao
              style={styles.celulaAplicacao}
              titulo={ultima ? 'Finalizar aplicação' : 'Próxima figura'}
              icone={ultima ? Check : ArrowRight}
              iconeNoFim
              disabled={ocupado || !resposta}
              onPress={continuar}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

function ReverGravacao({ avaliacaoId, itemId }: { avaliacaoId: string; itemId: string }) {
  const respostaRef = useMemo(
    () => doc(db, 'avaliacoes', avaliacaoId, 'respostas', itemId),
    [avaliacaoId, itemId],
  );
  const [transcricao, setTranscricao] = useState('');
  const [palavra, setPalavra] = useState(itemId);
  const [estado, setEstado] = useState('Carregando gravação…');
  const [ocupado, setOcupado] = useState(false);
  const [uri, setUri] = useState<string>();
  useEffect(() => {
    let ativo = true;
    const estaAtivo = () => ativo;
    void (async () => {
      const snap = await getDoc(respostaRef);
      const valor: unknown = snap.get('transcricaoFinal');
      const uri = await baixarAudio(avaliacaoId, itemId);
      if (!estaAtivo()) return;
      setTranscricao(typeof valor === 'string' ? valor : '');
      setUri(uri);
      setEstado(snap.get('revisado') === true ? 'Revisão salva.' : '');
      const avaliacao = await getDoc(doc(db, 'avaliacoes', avaliacaoId));
      const item = await getDoc(
        doc(db, 'testes', String(avaliacao.get('testeId')), 'itens', itemId),
      );
      if (estaAtivo()) setPalavra(String(item.get('palavra') ?? itemId));
    })().catch(() => {
      if (ativo) setEstado('Não foi possível carregar o áudio. Volte e tente novamente.');
    });
    return () => {
      ativo = false;
    };
  }, [avaliacaoId, itemId, respostaRef]);
  async function salvar() {
    setOcupado(true);
    try {
      await updateDoc(respostaRef, {
        transcricaoFinal: transcricao.trim(),
        revisado: true,
        atualizadoEm: serverTimestamp(),
      });
      setEstado('Revisão salva.');
    } catch (e) {
      setEstado(mensagem(e));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <View style={{ gap: 12 }}>
      <Text style={styles.subtitulo}>{palavra}</Text>
      {uri && <PlayerGravacao uri={uri} />}
      <Campo
        label="Transcrição produzida (IPA)"
        value={transcricao}
        onChangeText={setTranscricao}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={64}
      />
      <Botao
        titulo="Salvar revisão"
        disabled={ocupado || !transcricao.trim()}
        onPress={() => {
          void salvar();
        }}
      />
      {!!estado && (
        <Text accessibilityLiveRegion="polite" style={styles.texto}>
          {estado}
        </Text>
      )}
    </View>
  );
}

function Historico({ uid, voltar }: { uid: string; voltar: () => void }) {
  const [selecionada, setSelecionada] = useState<string>();
  const [item, setItem] = useState<string>();
  const consulta = useMemo(
    () =>
      query(
        collection(db, 'avaliacoes').withConverter(converter(avaliacaoSchema)),
        where('profissionalId', '==', uid),
        orderBy('aplicadaEm', 'desc'),
      ),
    [uid],
  );
  const lista = useLista(consulta);
  const respostasQuery = useMemo(
    () =>
      collection(db, 'avaliacoes', selecionada ?? '_', 'respostas').withConverter(
        converter(respostaSchema),
      ),
    [selecionada],
  );
  const respostas = useLista(respostasQuery);
  const [erroExportacao, setErroExportacao] = useState('');
  async function compartilhar() {
    if (!selecionada || respostas.carregando || respostas.erro) return;
    try {
      const a = lista.itens.find((registro) => registro.id === selecionada);
      if (!a) return;
      const paciente = await getDoc(doc(db, 'pacientes', a.pacienteId));
      const conteudo = [
        'Fonema · Registro da avaliação',
        `Paciente: ${String(paciente.get('apelido'))}`,
        `Data: ${new Date(a.aplicadaEm.toMillis()).toLocaleDateString('pt-BR')}`,
        '',
        ...respostas.itens.map((r) =>
          r.pulado
            ? `${r.id}: figura pulada`
            : `${r.id}: ${r.transcricaoFinal || 'aguardando transcrição'}${r.revisado ? ' (revisado)' : ''}`,
        ),
        '',
        'Transcrição e interpretação sob responsabilidade do profissional.',
      ].join('\n');
      await Share.share({ title: 'Registro da avaliação · Fonema', message: conteudo });
    } catch {
      setErroExportacao('Não foi possível compartilhar. Tente novamente.');
    }
  }
  return (
    <Quadro titulo="Avaliações e gravações">
      <Botao
        titulo={selecionada ? 'Voltar às avaliações' : 'Voltar aos pacientes'}
        secundario
        onPress={() => {
          if (selecionada) {
            setSelecionada(undefined);
            setItem(undefined);
          } else voltar();
        }}
      />
      {!!lista.erro && <Text accessibilityRole="alert">{lista.erro}</Text>}
      {selecionada ? (
        <>
          <Botao
            titulo="Compartilhar registro"
            secundario
            disabled={respostas.carregando}
            onPress={() => {
              void compartilhar();
            }}
          />
          {!!erroExportacao && <Text accessibilityRole="alert">{erroExportacao}</Text>}
          {!item &&
            respostas.itens.map((r) => (
              <Botao
                key={r.id}
                titulo={
                  r.pulado ? `${r.id} · Figura pulada` : `${r.id}${r.revisado ? ' · Revisado' : ''}`
                }
                disabled={r.pulado}
                secundario
                onPress={() => {
                  setItem(r.id);
                }}
              />
            ))}
          {item && (
            <>
              <Botao
                titulo="Selecionar outra palavra"
                secundario
                onPress={() => {
                  setItem(undefined);
                }}
              />
              <ReverGravacao key={item} avaliacaoId={selecionada} itemId={item} />
            </>
          )}
        </>
      ) : (
        <>
          {lista.carregando && <Text style={styles.texto}>Carregando avaliações…</Text>}
          {!lista.carregando && !lista.itens.length && (
            <Text style={styles.texto}>
              As aplicações concluídas aparecem aqui após a sincronização.
            </Text>
          )}
          {lista.itens.map((a) => (
            <Botao
              key={a.id}
              titulo={`${new Date(a.aplicadaEm.toMillis()).toLocaleDateString('pt-BR')} · ${a.id.slice(-6)}`}
              secundario
              onPress={() => {
                setSelecionada(a.id);
              }}
            />
          ))}
        </>
      )}
    </Quadro>
  );
}

const destinos = [
  { id: 'inicio', titulo: 'Início', Icon: House },
  { id: 'pacientes', titulo: 'Pacientes', Icon: UserRound },
  { id: 'avaliacoes', titulo: 'Avaliações', Icon: ClipboardList },
  { id: 'conta', titulo: 'Conta', Icon: Settings },
] as const;

type Destino = (typeof destinos)[number]['id'];

function BarraProfissional({
  ativo,
  abrir,
}: {
  ativo: Destino;
  abrir: (destino: Destino) => void;
}) {
  return (
    <View style={styles.navPosicao} pointerEvents="box-none">
      <View style={styles.nav} accessibilityRole="tablist">
        {destinos.map(({ id, titulo, Icon }) => (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityLabel={titulo}
            accessibilityState={{ selected: ativo === id }}
            onPress={() => {
              abrir(id);
            }}
            style={styles.navItem}
          >
            <View style={[styles.navIcone, ativo === id && styles.navIconeAtivo]}>
              <Icon size={20} color={ativo === id ? '#fff' : '#404040'} />
            </View>
            <Text style={[styles.navLabel, ativo === id && styles.navLabelAtivo]}>{titulo}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function Area({ user }: { user: User }) {
  const internet = useNetInfo();
  const conectado = internet.isConnected === true && internet.isInternetReachable !== false;
  const { uid } = user;
  const [cadastro, setCadastro] = useState(false);
  const [destino, setDestino] = useState<Destino>('inicio');
  const [paciente, setPaciente] = useState<ComId<Paciente>>();
  const [a, setAplicacao] = useState<Aplicacao>();
  const [indice, setIndice] = useState(0);
  const [finalizada, setFinalizada] = useState(false);
  const scroll = useRef<ScrollView>(null);
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [destino, cadastro, paciente?.id, a?.id]);
  useEnvio((s) => s.versao);
  const fase = useEnvio((s) => s.fase);
  const aplicacoes = listarAplicacoes(uid);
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
  const pacientes = useLista(pq);
  const testes = useLista(tq);
  useEffect(() => observarEnvio(uid, conectado), [uid, conectado]);
  const pendentes = aplicacoes.filter((job) => job.finalizada);
  const rascunhos = aplicacoes.filter((job) => !job.finalizada);
  const faltantes = pendentes.reduce((n, job) => n + job.itens.length - job.enviados.length, 0);

  function abrir(job: Aplicacao) {
    setAplicacao(job);
    setIndice(
      Math.max(
        0,
        job.itens.findIndex(({ id }) => !job.respostas[id]),
      ),
    );
  }

  function avancar(job: Aplicacao) {
    if (indice + 1 < job.itens.length) {
      setAplicacao(job);
      setIndice(indice + 1);
      return;
    }
    const faltante = job.itens.findIndex(({ id }) => !job.respostas[id]);
    if (faltante !== -1) {
      setAplicacao(job);
      setIndice(faltante);
      return;
    }
    salvarAplicacao({ ...job, finalizada: true });
    setAplicacao(undefined);
    setPaciente(undefined);
    setFinalizada(true);
  }

  function navegar(tab: Destino) {
    setCadastro(false);
    setPaciente(undefined);
    setDestino(tab);
  }

  function conteudo() {
    if (destino === 'avaliacoes')
      return (
        <Historico
          uid={uid}
          voltar={() => {
            navegar('inicio');
          }}
        />
      );
    if (cadastro)
      return (
        <CadastroPaciente
          uid={uid}
          voltar={() => {
            setCadastro(false);
          }}
        />
      );
    if (paciente)
      return (
        <Consentimento
          key={paciente.id}
          paciente={paciente}
          conectado={conectado}
          testes={testes.itens}
          voltar={() => {
            setPaciente(undefined);
          }}
          iniciar={abrir}
        />
      );
    if (destino === 'conta')
      return (
        <Quadro titulo="Sua conta">
          <Text style={styles.forte}>{user.displayName || 'Perfil profissional'}</Text>
          {user.email && <Text style={styles.texto}>{user.email}</Text>}
          <Botao
            titulo="Voltar à apresentação"
            secundario
            onPress={() => {
              router.back();
            }}
          />
          <Botao
            titulo="Sair da conta"
            secundario
            onPress={() => {
              void sairDaConta(user);
            }}
          />
        </Quadro>
      );
    return (
      <Quadro titulo={destino === 'inicio' ? 'Área profissional' : 'Pacientes'}>
        {destino === 'inicio' && (
          <View style={styles.painelAtalho}>
            <AudioLines color="#fff" size={24} />
            <Text style={[styles.subtitulo, styles.textoInvertido]}>Nova avaliação</Text>
            <Text style={styles.playerTempo}>Escolha um paciente e prepare a sessão.</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Escolher paciente"
              onPress={() => {
                navegar('pacientes');
              }}
              style={styles.atalhoBotao}
            >
              <Text style={styles.forte}>Escolher paciente</Text>
              <ChevronRight color="#141414" size={19} />
            </Pressable>
          </View>
        )}
        <Text accessibilityLiveRegion="polite" style={styles.texto}>
          {conectado
            ? fase === 'enviando'
              ? 'Sincronizando aplicações…'
              : 'Conectado'
            : 'Sem conexão'}
        </Text>
        {!!pendentes.length && (
          <Text accessibilityLiveRegion="polite" style={styles.texto}>
            {pendentes.length} aplicação(ões) na fila · {faltantes} itens pendentes.{' '}
            {fase === 'pendente' ? 'O envio será tentado novamente.' : ''}
          </Text>
        )}
        {finalizada && (
          <Text accessibilityLiveRegion="polite" style={styles.forte}>
            {!pendentes.length
              ? 'Aplicação disponível em Avaliações.'
              : 'Aplicação salva neste tablet.'}
          </Text>
        )}
        {(pacientes.erro || testes.erro) && (
          <Text accessibilityRole="alert" style={styles.texto}>
            {pacientes.erro || testes.erro}
          </Text>
        )}
        {destino === 'pacientes' && pacientes.carregando && (
          <Text style={styles.texto}>Carregando pacientes…</Text>
        )}
        {rascunhos.map((job) => (
          <Botao
            key={job.id}
            titulo={`Retomar aplicação · ${pacientes.itens.find((p) => p.id === job.pacienteId)?.apelido ?? 'Paciente'}`}
            onPress={() => {
              abrir(job);
            }}
          />
        ))}
        {destino === 'pacientes' &&
          pacientes.itens.map((p) => (
            <Pressable
              accessibilityRole="button"
              key={p.id}
              style={({ pressed }) => [styles.pacienteLinha, pressed && styles.esmaecido]}
              onPress={() => {
                setPaciente(p);
              }}
            >
              <UserRound color="#141414" size={19} />
              <Text style={styles.pacienteNome}>{p.apelido}</Text>
              <ChevronRight color="#555" size={18} />
            </Pressable>
          ))}
        {destino === 'pacientes' && !pacientes.carregando && !pacientes.itens.length && (
          <Text style={styles.texto}>Nenhum paciente disponível.</Text>
        )}
        {destino === 'pacientes' && (
          <Botao
            titulo="Cadastrar paciente"
            disabled={!conectado}
            onPress={() => {
              setCadastro(true);
            }}
          />
        )}
      </Quadro>
    );
  }
  if (a)
    return (
      <AplicarItem
        key={`${a.id}:${indice}`}
        a={a}
        indice={indice}
        atualizar={setAplicacao}
        avancar={avancar}
        anterior={() => {
          setIndice(indice - 1);
        }}
        fechar={() => {
          setAplicacao(undefined);
        }}
      />
    );
  return (
    <View style={styles.area}>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.scroll, styles.scrollComBarra]}
      >
        {conteudo()}
      </ScrollView>
      <BarraProfissional ativo={destino} abrir={navegar} />
    </View>
  );
}

export default function Clinica() {
  const [sessao, setSessao] = useState<{ user: User; semAcesso: boolean } | null>();
  const [erro, setErro] = useState('');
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
        if (ativo) setErro('Não foi possível iniciar o Firebase deste app.');
      });
    return () => {
      ativo = false;
      fechar?.();
    };
  }, []);
  return (
    <SafeAreaView style={styles.tela}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View style={styles.marca}>
          <Image source={logo} style={styles.logo} accessible={false} />
          <Text style={styles.wordmark}>fonema</Text>
        </View>
        {!sessao && (
          <Botao
            titulo="Voltar ao início"
            secundario
            onPress={() => {
              router.back();
            }}
          />
        )}
      </View>
      {sessao && !sessao.semAcesso && !erro ? (
        <Area key={sessao.user.uid} user={sessao.user} />
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
          {erro ? (
            <Text accessibilityRole="alert" style={styles.texto}>
              {erro}
            </Text>
          ) : sessao === undefined ? (
            <Text style={styles.texto}>Carregando sessão…</Text>
          ) : sessao?.semAcesso ? (
            <Quadro titulo="Conta conectada">
              {sessao.user.email && <Text style={styles.forte}>{sessao.user.email}</Text>}
              <Text style={styles.texto}>
                Não foi possível carregar o perfil. Confira a conexão e tente novamente.
              </Text>
              <Botao
                titulo="Sair"
                secundario
                onPress={() => {
                  void sairDaConta(sessao.user);
                }}
              />
            </Quadro>
          ) : (
            <Login />
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: '#fafafa' },
  area: { flex: 1 },
  scrollComBarra: { paddingBottom: 112 },
  navPosicao: { position: 'absolute', bottom: 10, left: 16, right: 16, alignItems: 'center' },
  nav: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: 480,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e4e4e4',
    borderRadius: 36,
    padding: 6,
    elevation: 8,
  },
  navItem: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 4 },
  navIcone: {
    width: 56,
    height: 30,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navIconeAtivo: { backgroundColor: '#141414' },
  navLabel: { color: '#555', fontFamily: 'Inter_600SemiBold', fontSize: 11, textAlign: 'center' },
  navLabelAtivo: { color: '#141414' },
  painelAtalho: { backgroundColor: '#141414', borderRadius: 20, padding: 20, gap: 10 },
  atalhoBotao: {
    minHeight: 48,
    borderRadius: 11,
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    marginTop: 4,
  },
  pacienteLinha: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    paddingHorizontal: 12,
    minHeight: 56,
    borderBottomWidth: 1,
    borderColor: '#e4e4e4',
  },
  pacienteNome: { color: '#141414', fontFamily: 'Inter_600SemiBold', fontSize: 16, flex: 1 },
  selecaoFiguras: { gap: 12, paddingTop: 8 },
  contador: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ajuste: {
    width: 48,
    height: 48,
    borderWidth: 1,
    borderColor: '#dedede',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quantidade: {
    flex: 1,
    minHeight: 48,
    textAlign: 'center',
    color: '#141414',
    fontSize: 22,
    fontFamily: 'Inter_600SemiBold',
    backgroundColor: '#f2f2f2',
    borderRadius: 12,
  },
  opcoes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opcao: {
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f2f2f2',
  },
  opcaoAtiva: { backgroundColor: '#141414' },
  estimulo: { gap: 10, flex: 1 },
  player: {
    borderRadius: 16,
    backgroundColor: '#171717',
    flexDirection: 'row',
    gap: 14,
    padding: 14,
    alignItems: 'center',
  },
  playerBotao: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerFaixa: { flex: 1, gap: 7 },
  playerTrilho: { height: 3, backgroundColor: '#616161', borderRadius: 2, overflow: 'hidden' },
  playerProgresso: { height: '100%', backgroundColor: '#fff' },
  playerTempos: { flexDirection: 'row', justifyContent: 'space-between' },
  playerTempo: {
    color: '#cecece',
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    fontVariant: ['tabular-nums'],
  },
  textoInvertido: { color: '#fff' },
  header: {
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderColor: '#e4e4e4',
    paddingHorizontal: 20,
    paddingVertical: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  marca: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logo: { height: 45, width: 45 },
  wordmark: { fontFamily: 'Comfortaa_700Bold', fontSize: 24, color: '#141414' },
  scroll: { flexGrow: 1, padding: 14 },
  quadro: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e4e4e4',
    borderRadius: 20,
    padding: 18,
    gap: 12,
  },
  titulo: { fontFamily: 'Comfortaa_700Bold', fontSize: 28, color: '#141414' },
  subtitulo: { fontFamily: 'Comfortaa_700Bold', fontSize: 20, color: '#141414' },
  texto: { fontFamily: 'Inter_400Regular', fontSize: 14, color: '#555' },
  forte: { fontFamily: 'Inter_600SemiBold', fontSize: 14, color: '#141414' },
  campo: { gap: 4 },
  input: {
    minHeight: 49,
    borderWidth: 1,
    borderColor: '#999',
    paddingHorizontal: 12,
    backgroundColor: '#fff',
    borderRadius: 10,
    fontFamily: 'Inter_400Regular',
    color: '#141414',
  },
  linha: {
    minHeight: 48,
    justifyContent: 'center',
    padding: 7,
    borderRadius: 8,
    backgroundColor: '#f2f2f2',
  },
  botao: {
    minHeight: 48,
    paddingVertical: 9,
    paddingHorizontal: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#141414',
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#141414',
  },
  labelBotao: { fontFamily: 'Inter_600SemiBold', fontSize: 14, color: '#fff', textAlign: 'center' },
  botaoComIcone: { flexDirection: 'row', gap: 8, paddingHorizontal: 8 },
  labelComIcone: { flexShrink: 1 },
  secundario: { backgroundColor: '#fff', borderColor: '#b6b6b6' },
  labelSecundario: { color: '#141414' },
  esmaecido: { opacity: 0.52 },
  botaoGoogle: {
    width: '100%',
    minHeight: 50,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#b6b6b6',
    borderRadius: 11,
  },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  rodapeAplicacao: {
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e4e4e4',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  acoesAplicacao: { width: '100%', maxWidth: 680, alignSelf: 'center', gap: 8 },
  linhaAplicacao: { flexDirection: 'row', gap: 8 },
  celulaAplicacao: { flex: 1, minWidth: 0 },
  aplicar: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    flexGrow: 1,
    gap: 12,
  },
  aplicarLadoALado: { maxWidth: 1300, flexDirection: 'row', gap: 16 },
  figura: {
    flex: 1,
    minHeight: 240,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e4e4e4',
    borderRadius: 18,
    padding: 18,
  },
  imagem: { width: '100%', minHeight: 204, flex: 1 },
  controles: { gap: 8, padding: 7 },
  controlesLadoALado: { flex: 1, maxWidth: 405 },
  medidor: { height: 8, borderRadius: 4, backgroundColor: '#e2e2e2', overflow: 'hidden' },
  nivel: { height: 8, backgroundColor: '#141414' },
});
