import { CircleCheck, Info, KeyRound, LogIn, Mail, UserPlus } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import marcaGoogle from '../../assets/google-g.png';
import {
  criarConta,
  entrarComEmail,
  entrarComGoogle,
  pedirRedefinicao,
  salvarNovaSenha,
  verificarCodigo,
} from '../autenticacao';
import { chaveDoErro } from '../erros';
import type { Chave } from '../i18n-textos';
import { codigoDoLink, emailValido } from '../modelo';
import { useT, useTema } from '../tema';
import { Aviso, Botao, Campo, Cartao, Texto, Titulo, estilos as base } from '../ui';

type Modo = 'entrar' | 'criar' | 'esqueci' | 'redefinir';
const SENHA_MINIMA = 8;

function Erro({ chave }: { chave: Chave | null }) {
  const t = useT();
  if (!chave) return null;
  return <Aviso alerta tom="erro" icone={Info} texto={t(chave)} />;
}

function LinkTexto({
  titulo,
  onPress,
  disabled,
}: {
  titulo: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { cores, tipos } = useTema();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={({ pressed }) => [estilos.link, (pressed || disabled) && base.pressionado]}
    >
      <Text style={[tipos.rotulo, estilos.sublinhado, { color: cores.tinta }]}>{titulo}</Text>
    </Pressable>
  );
}

export function Entrada() {
  const [modo, setModo] = useState<Modo>('entrar');
  const [email, setEmail] = useState('');
  const [aviso, setAviso] = useState<Chave | null>(null);
  if (modo === 'esqueci')
    return (
      <Esqueci
        emailInicial={email}
        voltar={(e) => {
          setEmail(e);
          setModo('entrar');
        }}
        jaTenhoLink={() => {
          setModo('redefinir');
        }}
      />
    );
  if (modo === 'redefinir')
    return (
      <Redefinir
        ir={(destino) => {
          setAviso(destino === 'concluido' ? 'redefinir.salva' : null);
          setModo(destino === 'esqueci' ? 'esqueci' : 'entrar');
        }}
      />
    );
  return (
    <EntrarOuCriar
      key={modo}
      modo={modo}
      email={email}
      setEmail={setEmail}
      aviso={aviso}
      trocar={(m) => {
        setAviso(null);
        setModo(m);
      }}
    />
  );
}

function EntrarOuCriar({
  modo,
  email,
  setEmail,
  aviso,
  trocar,
}: {
  modo: 'entrar' | 'criar';
  email: string;
  setEmail: (e: string) => void;
  aviso: Chave | null;
  trocar: (m: Modo) => void;
}) {
  const t = useT();
  const { cores, tipos } = useTema();
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [erros, setErros] = useState<{ email?: Chave; senha?: Chave; confirmacao?: Chave }>({});
  const [erro, setErro] = useState<Chave | null>(null);
  const operacao = useRef<'email' | 'google' | null>(null);
  const [enviando, setEnviando] = useState<'email' | 'google' | null>(null);
  const criar = modo === 'criar';

  function validar() {
    const novos: typeof erros = {};
    if (!email.trim()) novos.email = 'val.emailObrigatorio';
    else if (!emailValido(email)) novos.email = 'val.emailInvalido';
    if (!senha) novos.senha = 'val.senhaObrigatoria';
    else if (criar && senha.length < SENHA_MINIMA) novos.senha = 'val.senhaCurta';
    if (criar && senha && confirmacao !== senha) novos.confirmacao = 'val.senhasDiferentes';
    setErros(novos);
    return Object.keys(novos).length === 0;
  }

  async function executar(metodo: 'email' | 'google') {
    if (operacao.current) return;
    if (metodo === 'email' && !validar()) return;
    operacao.current = metodo;
    setErro(null);
    setEnviando(metodo);
    try {
      if (metodo === 'google') await entrarComGoogle();
      else if (criar) await criarConta(email, senha);
      else await entrarComEmail(email, senha);
    } catch (e) {
      setErro(chaveDoErro(e));
    } finally {
      operacao.current = null;
      setEnviando(null);
    }
  }

  const ocupado = enviando !== null;
  return (
    <View style={estilos.tela}>
      <View style={estilos.cabecalho}>
        <Titulo>{t(criar ? 'entrada.tituloCriar' : 'entrada.tituloEntrar')}</Titulo>
        <Texto cor="suave">{t(criar ? 'entrada.textoCriar' : 'entrada.textoEntrar')}</Texto>
      </View>
      {aviso && <Aviso alerta tom="sucesso" icone={CircleCheck} texto={t(aviso)} />}
      <Cartao>
        <Campo
          label={t('campo.email')}
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            setErros({ ...erros, email: undefined });
          }}
          erro={erros.email && t(erros.email)}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="next"
          editable={!ocupado}
        />
        <Campo
          senha
          label={t('campo.senha')}
          ajuda={criar ? t('senha.dica') : undefined}
          value={senha}
          onChangeText={(v) => {
            setSenha(v);
            setErros({ ...erros, senha: undefined });
          }}
          erro={erros.senha && t(erros.senha)}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={criar ? 'new-password' : 'current-password'}
          textContentType={criar ? 'newPassword' : 'password'}
          returnKeyType={criar ? 'next' : 'go'}
          onSubmitEditing={() => {
            if (!criar) void executar('email');
          }}
          editable={!ocupado}
        />
        {criar && (
          <Campo
            senha
            label={t('campo.confirmarSenha')}
            value={confirmacao}
            onChangeText={(v) => {
              setConfirmacao(v);
              setErros({ ...erros, confirmacao: undefined });
            }}
            erro={erros.confirmacao && t(erros.confirmacao)}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            returnKeyType="go"
            onSubmitEditing={() => {
              void executar('email');
            }}
            editable={!ocupado}
          />
        )}
        {!criar && (
          <LinkTexto
            titulo={t('entrada.esqueci')}
            disabled={ocupado}
            onPress={() => {
              trocar('esqueci');
            }}
          />
        )}
        <Erro chave={erro} />
        <Botao
          titulo={t(
            enviando === 'email'
              ? criar
                ? 'entrada.criando'
                : 'entrada.entrando'
              : criar
                ? 'entrada.criar'
                : 'entrada.entrar',
          )}
          icone={criar ? UserPlus : LogIn}
          carregando={enviando === 'email'}
          disabled={ocupado}
          onPress={() => {
            void executar('email');
          }}
        />
        <View style={estilos.ou} accessible={false} importantForAccessibility="no-hide-descendants">
          <View style={[estilos.traco, { backgroundColor: cores.borda }]} />
          <Text style={[tipos.pequeno, { color: cores.suave }]}>{t('entrada.ou')}</Text>
          <View style={[estilos.traco, { backgroundColor: cores.borda }]} />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('entrada.google')}
          accessibilityState={{ disabled: ocupado, busy: enviando === 'google' }}
          disabled={ocupado}
          onPress={() => {
            void executar('google');
          }}
          style={({ pressed }) => [
            base.botao,
            { backgroundColor: cores.superficie, borderColor: cores.bordaForte },
            (pressed || ocupado) && base.pressionado,
          ]}
        >
          <View style={estilos.google}>
            <Image source={marcaGoogle} style={estilos.googleIcone} accessible={false} />
          </View>
          <Text style={[tipos.rotulo, base.rotuloBotao, { color: cores.tinta }]}>
            {t(enviando === 'google' ? 'entrada.googleConectando' : 'entrada.google')}
          </Text>
        </Pressable>
      </Cartao>
      <Botao
        titulo={t(criar ? 'entrada.irEntrar' : 'entrada.irCriar')}
        variante="fantasma"
        disabled={ocupado}
        onPress={() => {
          trocar(criar ? 'entrar' : 'criar');
        }}
      />
    </View>
  );
}

function Esqueci({
  emailInicial,
  voltar,
  jaTenhoLink,
}: {
  emailInicial: string;
  voltar: (email: string) => void;
  jaTenhoLink: () => void;
}) {
  const t = useT();
  const [email, setEmail] = useState(emailInicial);
  const [erroCampo, setErroCampo] = useState<Chave | null>(null);
  const [erro, setErro] = useState<Chave | null>(null);
  const [estado, setEstado] = useState<'parado' | 'enviando' | 'enviado'>('parado');
  const [enviadoPara, setEnviadoPara] = useState('');

  async function enviar() {
    const invalido: Chave | null = !email.trim()
      ? 'val.emailObrigatorio'
      : emailValido(email)
        ? null
        : 'val.emailInvalido';
    setErroCampo(invalido);
    if (invalido) return;
    setErro(null);
    setEstado('enviando');
    try {
      await pedirRedefinicao(email);
      setEnviadoPara(email.trim());
      setEstado('enviado');
    } catch (e) {
      setErro(chaveDoErro(e));
      setEstado('parado');
    }
  }

  return (
    <View style={estilos.tela}>
      <View style={estilos.cabecalho}>
        <Titulo>{t('esqueci.titulo')}</Titulo>
        <Texto cor="suave">{t('esqueci.texto')}</Texto>
      </View>
      <Cartao>
        <Campo
          label={t('campo.email')}
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            setErroCampo(null);
          }}
          erro={erroCampo ? t(erroCampo) : undefined}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          autoComplete="email"
          returnKeyType="send"
          onSubmitEditing={() => {
            void enviar();
          }}
        />
        {estado === 'enviado' && (
          <Aviso
            alerta
            tom="sucesso"
            icone={Mail}
            texto={t('esqueci.enviado', { email: enviadoPara })}
          />
        )}
        <Erro chave={erro} />
        <Botao
          titulo={t(estado === 'enviando' ? 'esqueci.enviando' : 'esqueci.enviar')}
          icone={Mail}
          carregando={estado === 'enviando'}
          variante={estado === 'enviado' ? 'secundario' : 'primario'}
          onPress={() => {
            void enviar();
          }}
        />
        <Botao
          titulo={t('esqueci.jaTenhoLink')}
          icone={KeyRound}
          variante="secundario"
          onPress={jaTenhoLink}
        />
      </Cartao>
      <Botao
        titulo={t('esqueci.voltar')}
        variante="fantasma"
        onPress={() => {
          voltar(email);
        }}
      />
    </View>
  );
}

function Redefinir({ ir }: { ir: (destino: 'concluido' | 'esqueci' | 'entrar') => void }) {
  const t = useT();
  const [link, setLink] = useState('');
  const [codigo, setCodigo] = useState<string | null>(null);
  const [conta, setConta] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [erros, setErros] = useState<{ link?: Chave; senha?: Chave; confirmacao?: Chave }>({});
  const [erro, setErro] = useState<Chave | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const linkInvalido = erro === 'erro.linkExpirado' || erro === 'erro.linkInvalido';

  async function verificar() {
    const c = codigoDoLink(link);
    if (!c) {
      setErros({ link: link.trim() ? 'erro.linkInvalido' : 'val.linkObrigatorio' });
      return;
    }
    setOcupado(true);
    setErro(null);
    try {
      setConta(await verificarCodigo(c));
      setCodigo(c);
    } catch (e) {
      setErro(chaveDoErro(e));
    } finally {
      setOcupado(false);
    }
  }

  async function salvar() {
    if (!codigo) return;
    const novos: typeof erros = {};
    if (senha.length < SENHA_MINIMA) novos.senha = 'val.senhaCurta';
    else if (confirmacao !== senha) novos.confirmacao = 'val.senhasDiferentes';
    setErros(novos);
    if (Object.keys(novos).length) return;
    setOcupado(true);
    setErro(null);
    try {
      await salvarNovaSenha(codigo, senha);
      ir('concluido');
    } catch (e) {
      setErro(chaveDoErro(e));
      setOcupado(false);
    }
  }

  return (
    <View style={estilos.tela}>
      <View style={estilos.cabecalho}>
        <Titulo>{t('redefinir.titulo')}</Titulo>
        <Texto cor="suave">
          {codigo ? t('redefinir.conta', { email: conta }) : t('redefinir.texto')}
        </Texto>
      </View>
      <Cartao>
        {!codigo ? (
          <>
            <Campo
              label={t('campo.link')}
              value={link}
              onChangeText={(v) => {
                setLink(v);
                setErros({});
                setErro(null);
              }}
              erro={erros.link && t(erros.link)}
              autoCapitalize="none"
              autoCorrect={false}
              multiline
            />
            <Erro chave={erro} />
            <Botao
              titulo={t(ocupado ? 'redefinir.verificando' : 'redefinir.continuar')}
              carregando={ocupado}
              onPress={() => {
                void verificar();
              }}
            />
          </>
        ) : (
          <>
            <Campo
              senha
              label={t('campo.novaSenha')}
              ajuda={t('senha.dica')}
              value={senha}
              onChangeText={(v) => {
                setSenha(v);
                setErros({});
              }}
              erro={erros.senha && t(erros.senha)}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
            />
            <Campo
              senha
              label={t('campo.confirmarNovaSenha')}
              value={confirmacao}
              onChangeText={(v) => {
                setConfirmacao(v);
                setErros({});
              }}
              erro={erros.confirmacao && t(erros.confirmacao)}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
            />
            <Erro chave={erro} />
            <Botao
              titulo={t(ocupado ? 'redefinir.salvando' : 'redefinir.salvar')}
              icone={KeyRound}
              carregando={ocupado}
              onPress={() => {
                void salvar();
              }}
            />
          </>
        )}
        {linkInvalido && (
          <Botao
            titulo={t('redefinir.pedirNovo')}
            icone={Mail}
            variante="secundario"
            onPress={() => {
              ir('esqueci');
            }}
          />
        )}
      </Cartao>
      <Botao
        titulo={t('esqueci.voltar')}
        variante="fantasma"
        onPress={() => {
          ir('entrar');
        }}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { gap: 18 },
  cabecalho: { gap: 6 },
  link: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  sublinhado: { textDecorationLine: 'underline' },
  ou: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  traco: { flex: 1, height: StyleSheet.hairlineWidth },
  google: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleIcone: { width: 18, height: 18 },
});
