import {
  ArrowLeft,
  ChevronRight,
  CircleAlert,
  Eye,
  EyeOff,
  type LucideIcon,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import logo from '../assets/adaptive-icon.png';
import { fontes, useT, useTema, type Cores, type Tipos } from './tema';

type TomCor = keyof Pick<Cores, 'tinta' | 'suave' | 'sobrePrimario' | 'erro' | 'atencao'>;

export function Texto({
  tipo = 'corpo',
  cor = 'tinta',
  style,
  ...props
}: TextProps & { tipo?: keyof Tipos; cor?: TomCor }) {
  const { cores, tipos } = useTema();
  return <Text {...props} style={[tipos[tipo], { color: cores[cor] }, style]} />;
}

export function Titulo({
  tipo = 'titulo',
  ...props
}: TextProps & { tipo?: 'display' | 'titulo' | 'subtitulo' }) {
  return <Texto accessibilityRole="header" tipo={tipo} {...props} />;
}

export type Variante = 'primario' | 'secundario' | 'fantasma';

export function Botao({
  titulo,
  onPress,
  variante = 'primario',
  icone: Icone,
  iconeNoFim = false,
  disabled = false,
  carregando = false,
  rotuloA11y,
  dica,
  style,
}: {
  titulo: string;
  onPress: () => void;
  variante?: Variante;
  icone?: LucideIcon;
  iconeNoFim?: boolean;
  disabled?: boolean;
  carregando?: boolean;
  rotuloA11y?: string;
  dica?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { cores, tipos } = useTema();
  const cor = variante === 'primario' ? cores.sobrePrimario : cores.tinta;
  const bloqueado = disabled || carregando;
  const icone = carregando ? (
    <ActivityIndicator color={cor} size="small" />
  ) : (
    Icone && <Icone size={19} color={cor} accessible={false} />
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotuloA11y ?? titulo}
      accessibilityHint={dica}
      accessibilityState={{ disabled: bloqueado, busy: carregando }}
      disabled={bloqueado}
      onPress={onPress}
      style={({ pressed }) => [
        estilos.botao,
        variante === 'primario' && { backgroundColor: cores.primario, borderColor: cores.primario },
        variante === 'secundario' && {
          backgroundColor: cores.superficie,
          borderColor: cores.bordaForte,
        },
        variante === 'fantasma' && estilos.fantasma,
        pressed && estilos.pressionado,
        bloqueado && estilos.desativado,
        style,
      ]}
    >
      {!iconeNoFim && icone}
      <Text style={[tipos.rotulo, estilos.rotuloBotao, { color: cor }]}>{titulo}</Text>
      {iconeNoFim && icone}
    </Pressable>
  );
}

export function Campo({
  label,
  ajuda,
  erro,
  senha = false,
  style,
  ...props
}: TextInputProps & { label: string; ajuda?: string; erro?: string; senha?: boolean }) {
  const { cores, tipos } = useTema();
  const t = useT();
  const [visivel, setVisivel] = useState(false);
  const [foco, setFoco] = useState(false);
  return (
    <View style={estilos.campo}>
      <Texto tipo="rotulo">{label}</Texto>
      <View
        style={[
          estilos.entrada,
          {
            backgroundColor: cores.superficie,
            borderColor: erro ? cores.erro : foco ? cores.tinta : cores.bordaForte,
          },
          foco && estilos.entradaFoco,
        ]}
      >
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={erro ?? ajuda}
          placeholderTextColor={cores.suave}
          selectionColor={cores.tinta}
          cursorColor={cores.tinta}
          secureTextEntry={senha && !visivel}
          {...props}
          onFocus={(e) => {
            setFoco(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFoco(false);
            props.onBlur?.(e);
          }}
          style={[tipos.corpo, estilos.input, { color: cores.tinta }, style]}
        />
        {senha && (
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel={t(visivel ? 'senha.ocultar' : 'senha.mostrar')}
            accessibilityState={{ checked: visivel }}
            hitSlop={6}
            onPress={() => {
              setVisivel(!visivel);
            }}
            style={estilos.olho}
          >
            {visivel ? (
              <EyeOff size={20} color={cores.suave} />
            ) : (
              <Eye size={20} color={cores.suave} />
            )}
          </Pressable>
        )}
      </View>
      {erro ? (
        <View style={estilos.linhaErro} accessibilityLiveRegion="polite">
          <CircleAlert size={16} color={cores.erro} accessible={false} />
          <Texto tipo="pequeno" cor="erro" style={estilos.flex}>
            {erro}
          </Texto>
        </View>
      ) : (
        ajuda && (
          <Texto tipo="pequeno" cor="suave">
            {ajuda}
          </Texto>
        )
      )}
    </View>
  );
}

export function Cartao({
  children,
  style,
  plano = false,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  plano?: boolean;
}) {
  const { cores } = useTema();
  return (
    <View
      style={[
        estilos.cartao,
        plano
          ? { backgroundColor: cores.superficieAlt, borderColor: cores.superficieAlt }
          : { backgroundColor: cores.superficie, borderColor: cores.borda },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export type Tom = 'neutro' | 'atencao' | 'erro' | 'sucesso' | 'info';

export function coresDoTom(cores: Cores, tom: Tom) {
  switch (tom) {
    case 'atencao':
      return { texto: cores.atencao, fundo: cores.atencaoFundo };
    case 'erro':
      return { texto: cores.erro, fundo: cores.erroFundo };
    case 'sucesso':
      return { texto: cores.sucesso, fundo: cores.sucessoFundo };
    case 'info':
      return { texto: cores.info, fundo: cores.infoFundo };
    default:
      return { texto: cores.tinta, fundo: cores.superficieAlt };
  }
}

/** Selo de estado: cor sempre acompanhada de ícone e texto. */
export function Selo({
  tom = 'neutro',
  icone: Icone,
  texto,
  rotuloA11y,
}: {
  tom?: Tom;
  icone: LucideIcon;
  texto: string;
  rotuloA11y?: string;
}) {
  const { cores, tipos } = useTema();
  const c = coresDoTom(cores, tom);
  return (
    <View
      accessible
      accessibilityLabel={rotuloA11y ?? texto}
      style={[estilos.selo, { backgroundColor: c.fundo }]}
    >
      <Icone size={14} color={c.texto} accessible={false} />
      <Text style={[tipos.pequeno, estilos.seloTexto, { color: c.texto }]} numberOfLines={1}>
        {texto}
      </Text>
    </View>
  );
}

export function Aviso({
  tom = 'neutro',
  icone: Icone,
  titulo,
  texto,
  children,
  alerta = false,
}: {
  tom?: Tom;
  icone: LucideIcon;
  titulo?: string;
  texto?: string;
  children?: ReactNode;
  alerta?: boolean;
}) {
  const { cores, tipos } = useTema();
  const c = coresDoTom(cores, tom);
  return (
    <View
      accessibilityRole={alerta ? 'alert' : undefined}
      accessibilityLiveRegion={alerta ? 'polite' : undefined}
      style={[estilos.aviso, { backgroundColor: c.fundo }]}
    >
      <Icone size={20} color={c.texto} accessible={false} />
      <View style={[estilos.flex, estilos.avisoCorpo]}>
        {titulo && <Text style={[tipos.forte, { color: c.texto }]}>{titulo}</Text>}
        {texto && (
          <Text style={[tipos.corpo, { color: tom === 'neutro' ? cores.suave : c.texto }]}>
            {texto}
          </Text>
        )}
        {children}
      </View>
    </View>
  );
}

export function Linha({
  icone: Icone,
  titulo,
  descricao,
  valor,
  onPress,
  rotuloA11y,
  final,
  destaque = false,
}: {
  icone?: LucideIcon;
  titulo: string;
  descricao?: string;
  valor?: string;
  onPress?: () => void;
  rotuloA11y?: string;
  final?: ReactNode;
  destaque?: boolean;
}) {
  const { cores, tipos } = useTema();
  const { width, fontScale } = useWindowDimensions();
  // Em tela estreita ou com fonte grande, o valor desce para baixo do título
  // em vez de espremer o título numa coluna estreita.
  const empilhar = Boolean(valor) && width / (fontScale * (tipos.forte.fontSize / 15)) < 400;
  const conteudo = (
    <>
      {Icone && (
        <View
          style={[
            estilos.linhaIcone,
            { backgroundColor: destaque ? cores.primario : cores.superficieAlt },
          ]}
        >
          <Icone
            size={20}
            color={destaque ? cores.sobrePrimario : cores.tinta}
            accessible={false}
          />
        </View>
      )}
      <View style={[estilos.flex, estilos.linhaTextos]}>
        <Text style={[tipos.forte, { color: cores.tinta }]}>{titulo}</Text>
        {empilhar && <Text style={[tipos.pequeno, { color: cores.suave }]}>{valor}</Text>}
        {descricao && <Text style={[tipos.pequeno, { color: cores.suave }]}>{descricao}</Text>}
      </View>
      {valor && !empilhar && (
        <Text style={[tipos.pequeno, estilos.linhaValor, { color: cores.suave }]}>{valor}</Text>
      )}
      {final}
      {onPress && <ChevronRight size={20} color={cores.suave} accessible={false} />}
    </>
  );
  if (!onPress) return <View style={estilos.linha}>{conteudo}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotuloA11y ?? [titulo, descricao, valor].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => [estilos.linha, pressed && estilos.pressionado]}
    >
      {conteudo}
    </Pressable>
  );
}

export function Divisor() {
  const { cores } = useTema();
  return <View style={[estilos.divisor, { backgroundColor: cores.borda }]} />;
}

export function Secao({
  titulo,
  children,
  acao,
}: {
  titulo: string;
  children: ReactNode;
  acao?: ReactNode;
}) {
  return (
    <View style={estilos.secao}>
      <View style={estilos.secaoTopo}>
        <Texto tipo="secao" cor="suave" accessibilityRole="header" style={estilos.flex}>
          {titulo.toUpperCase()}
        </Texto>
        {acao}
      </View>
      {children}
    </View>
  );
}

export function Segmentado<T extends string | number>({
  opcoes,
  valor,
  aoMudar,
  rotuloA11y,
  rolagem = false,
}: {
  opcoes: { valor: T; rotulo: string; icone?: LucideIcon }[];
  valor: T;
  aoMudar: (v: T) => void;
  rotuloA11y: string;
  rolagem?: boolean;
}) {
  const { cores, tipos } = useTema();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={rotuloA11y}
      style={[estilos.segmentado, rolagem && estilos.segmentadoQuebra]}
    >
      {opcoes.map(({ valor: v, rotulo, icone: Icone }) => {
        const ativo = v === valor;
        return (
          <Pressable
            key={String(v)}
            accessibilityRole="radio"
            accessibilityState={{ checked: ativo }}
            accessibilityLabel={rotulo}
            onPress={() => {
              aoMudar(v);
            }}
            style={({ pressed }) => [
              estilos.segmento,
              rolagem && estilos.segmentoLivre,
              {
                backgroundColor: ativo ? cores.primario : cores.superficie,
                borderColor: ativo ? cores.primario : cores.bordaForte,
              },
              pressed && estilos.pressionado,
            ]}
          >
            {Icone && (
              <Icone
                size={17}
                color={ativo ? cores.sobrePrimario : cores.tinta}
                accessible={false}
              />
            )}
            <Text
              style={[
                tipos.rotulo,
                estilos.rotuloBotao,
                { color: ativo ? cores.sobrePrimario : cores.tinta },
              ]}
            >
              {rotulo}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Voltar({ titulo, onPress }: { titulo: string; onPress: () => void }) {
  const { cores, tipos } = useTema();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={titulo}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [estilos.voltar, pressed && estilos.pressionado]}
    >
      <ArrowLeft size={20} color={cores.tinta} accessible={false} />
      <Text style={[tipos.rotulo, { color: cores.tinta }]}>{titulo}</Text>
    </Pressable>
  );
}

/** Monograma do Fonema com o nome, integrado à superfície (sem moldura escura). */
export function Marca({ tamanho = 34 }: { tamanho?: number }) {
  const { cores } = useTema();
  const t = useT();
  return (
    <View
      style={estilos.marca}
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('comum.marca')}
    >
      {/* O PNG tem margem transparente: a figura ocupa ~55% do quadro. */}
      <Image
        source={logo}
        style={{
          width: tamanho * 1.8,
          height: tamanho * 1.8,
          margin: -tamanho * 0.4,
          tintColor: cores.tinta,
        }}
        accessible={false}
      />
      <Text
        style={[estilos.wordmark, { color: cores.tinta, fontSize: tamanho * 0.7 }]}
        maxFontSizeMultiplier={1.3}
      >
        fonema
      </Text>
    </View>
  );
}

export function Carregando({ texto }: { texto: string }) {
  const { cores } = useTema();
  return (
    <View style={estilos.carregando} accessibilityLiveRegion="polite">
      <ActivityIndicator color={cores.tinta} />
      <Texto cor="suave">{texto}</Texto>
    </View>
  );
}

export const estilos = StyleSheet.create({
  flex: { flex: 1 },
  pressionado: { opacity: 0.7 },
  desativado: { opacity: 0.45 },
  botao: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  fantasma: { backgroundColor: 'transparent', borderColor: 'transparent' },
  rotuloBotao: { textAlign: 'center', flexShrink: 1 },
  campo: { gap: 6 },
  entrada: {
    minHeight: 50,
    borderWidth: 1,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  entradaFoco: { borderWidth: 2 },
  input: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontFamily: fontes.regular,
  },
  olho: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  linhaErro: { flexDirection: 'row', gap: 6, alignItems: 'flex-start' },
  cartao: { borderWidth: 1, borderRadius: 22, padding: 18, gap: 14 },
  selo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  seloTexto: { fontFamily: fontes.forte, flexShrink: 1 },
  aviso: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 16, alignItems: 'flex-start' },
  avisoCorpo: { gap: 4 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 },
  linhaIcone: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linhaTextos: { gap: 2 },
  linhaValor: { maxWidth: '45%', textAlign: 'right' },
  divisor: { height: StyleSheet.hairlineWidth },
  secao: { gap: 10 },
  secaoTopo: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 24 },
  segmentado: { flexDirection: 'row', gap: 8 },
  segmentadoQuebra: { flexWrap: 'wrap' },
  segmento: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentoLivre: { flexGrow: 1, flexBasis: 'auto', flex: 0 },
  voltar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    alignSelf: 'flex-start',
    paddingRight: 8,
  },
  marca: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  wordmark: { fontFamily: fontes.marca, letterSpacing: -0.6 },
  carregando: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
});
