import type { LucideIcon } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutRectangle,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fontes, useMovimentoReduzido, useT, useTema } from './tema';

export interface Aba<T extends string> {
  id: T;
  titulo: string;
  icone: LucideIcon;
}

// A borda que lidera o movimento é mais rápida que a que segue: a cápsula
// estica no caminho e volta ao tamanho da aba, inclusive em saltos longos.
const lider = { damping: 22, stiffness: 360, mass: 0.7 };
const seguidor = { damping: 24, stiffness: 210, mass: 0.9 };

// Rótulos da barra acompanham a fonte do Android só até aqui, como na navegação do sistema.
const MAXIMO_FONTE_ROTULO = 1.15;
const LARGURA_MAXIMA = 520;

/**
 * Um único tamanho para todos os rótulos, calculado pelo rótulo mais longo e pelo
 * espaço de cada aba: assim nenhum rótulo fica maior ou menor que os outros.
 */
function tamanhoDoRotulo(larguraTela: number, escalaFonte: number, titulos: string[]) {
  const capsula = Math.min(larguraTela - 24, LARGURA_MAXIMA) - 12;
  const porAba = capsula / titulos.length - 8;
  const maior = Math.max(...titulos.map((x) => x.length));
  const multiplicador = Math.min(Math.max(escalaFonte, 1), MAXIMO_FONTE_ROTULO);
  return Math.max(9, Math.min(13, porAba / (maior * 0.6 * multiplicador)));
}

/**
 * Barra flutuante em cápsula com um único indicador que desliza entre as abas.
 * A posição vem do espaço real medido de cada aba (onLayout), então acompanha
 * mudanças de largura, de fonte e de idioma.
 */
export function BarraAbas<T extends string>({
  abas,
  ativa,
  aoEscolher,
  aoMedirAltura,
}: {
  abas: Aba<T>[];
  ativa: T;
  aoEscolher: (id: T) => void;
  aoMedirAltura: (altura: number) => void;
}) {
  const { cores, escuro } = useTema();
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const tamanho = tamanhoDoRotulo(
    width,
    fontScale,
    abas.map((a) => a.titulo),
  );
  const reduzido = useMovimentoReduzido();
  const [medidas, setMedidas] = useState<Partial<Record<T, LayoutRectangle>>>({});
  const [teclado, setTeclado] = useState(false);
  const esquerda = useSharedValue(0);
  const direita = useSharedValue(0);
  const opacidade = useSharedValue(0);
  const ultimaAtiva = useRef<T | null>(null);
  const alvo = medidas[ativa];

  useEffect(() => {
    const mostrar = Keyboard.addListener('keyboardDidShow', () => {
      setTeclado(true);
    });
    const esconder = Keyboard.addListener('keyboardDidHide', () => {
      setTeclado(false);
    });
    return () => {
      mostrar.remove();
      esconder.remove();
    };
  }, []);

  useEffect(() => {
    if (!alvo) return;
    const l = alvo.x;
    const r = alvo.x + alvo.width;
    const trocouDeAba = ultimaAtiva.current !== null && ultimaAtiva.current !== ativa;
    ultimaAtiva.current = ativa;
    // Primeira medida, redimensionamento ou "Remover animações": posiciona direto.
    if (!trocouDeAba || reduzido) {
      esquerda.value = l;
      direita.value = r;
      opacidade.value = 1;
      return;
    }
    const paraDireita = l > esquerda.value;
    esquerda.value = withSpring(l, paraDireita ? seguidor : lider);
    direita.value = withSpring(r, paraDireita ? lider : seguidor);
  }, [alvo, ativa, reduzido, esquerda, direita, opacidade]);

  const indicador = useAnimatedStyle(() => ({
    left: esquerda.value,
    width: Math.max(0, direita.value - esquerda.value),
    opacity: opacidade.value,
  }));

  if (teclado) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[estilos.posicao, { bottom: Math.max(insets.bottom, 8) + 8 }]}
      onLayout={({ nativeEvent }) => {
        aoMedirAltura(nativeEvent.layout.height + Math.max(insets.bottom, 8) + 8);
      }}
    >
      <View
        accessibilityRole="tablist"
        accessibilityLabel={t('aba.navegacao')}
        style={[
          estilos.capsula,
          {
            backgroundColor: cores.superficie,
            borderColor: cores.borda,
            shadowColor: cores.sombra,
            elevation: escuro ? 0 : 10,
          },
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[estilos.indicador, { backgroundColor: cores.primario }, indicador]}
        />
        {abas.map(({ id, titulo, icone: Icone }, i) => {
          const selecionada = id === ativa;
          const cor = selecionada ? cores.sobrePrimario : cores.suave;
          return (
            <Pressable
              key={id}
              accessibilityRole="tab"
              accessibilityLabel={titulo}
              accessibilityState={{ selected: selecionada }}
              accessibilityValue={{ text: `${i + 1}/${abas.length}` }}
              onLayout={({ nativeEvent }) => {
                const { layout } = nativeEvent;
                setMedidas((m) => {
                  const atual = m[id];
                  if (atual && atual.x === layout.x && atual.width === layout.width) return m;
                  return { ...m, [id]: layout };
                });
              }}
              onPress={() => {
                aoEscolher(id);
              }}
              style={estilos.aba}
            >
              <Icone size={21} color={cor} strokeWidth={selecionada ? 2.3 : 2} accessible={false} />
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                maxFontSizeMultiplier={MAXIMO_FONTE_ROTULO}
                style={[
                  estilos.rotulo,
                  { color: cor, fontSize: tamanho, lineHeight: Math.round(tamanho * 1.3) },
                ]}
              >
                {titulo}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  posicao: { position: 'absolute', left: 12, right: 12, alignItems: 'center' },
  capsula: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: LARGURA_MAXIMA,
    borderRadius: 999,
    borderWidth: 1,
    padding: 6,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 18,
  },
  indicador: { position: 'absolute', top: 6, bottom: 6, borderRadius: 999 },
  aba: {
    flex: 1,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 4,
    paddingVertical: 6,
    borderRadius: 999,
  },
  rotulo: { fontFamily: fontes.forte, textAlign: 'center' },
});
