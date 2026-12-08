import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  CarFront,
  Fish,
  KeyRound,
  LogIn,
  Play,
  ShieldCheck,
  WifiOff,
  type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import monogram from './assets/adaptive-icon.png';
import type { Chave } from './src/i18n-textos';
import { useT, useTema } from './src/tema';
import { Botao, Marca, Texto, Titulo, estilos as base } from './src/ui';

const figuras: { icone: LucideIcon; rotulo: Chave }[] = [
  { icone: CarFront, rotulo: 'demo.carro' },
  { icone: KeyRound, rotulo: 'demo.chave' },
  { icone: Fish, rotulo: 'demo.peixe' },
];

const recursos: { icone: LucideIcon; texto: Chave }[] = [
  { icone: WifiOff, texto: 'apres.recursoOffline' },
  { icone: AudioLines, texto: 'apres.recursoRevisao' },
  { icone: ShieldCheck, texto: 'apres.recursoDados' },
];

/** Larguras de referência: celular estreito, celular, tablet. */
function useLayout() {
  const { width, height } = useWindowDimensions();
  const estreito = width < 360;
  const largo = width >= 720;
  return {
    estreito,
    largo,
    margem: estreito ? 16 : largo ? 40 : 22,
    painel: largo ? Math.min(440, width * 0.42) : estreito ? 132 : Math.min(200, height * 0.24),
  };
}

function PainelMarca({ tamanho, largo }: { tamanho: number; largo: boolean }) {
  const { cores } = useTema();
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={[
        estilos.painel,
        { backgroundColor: cores.primario, height: tamanho },
        largo && { flex: 1, height: undefined, aspectRatio: 1, maxHeight: tamanho },
      ]}
    >
      <Image
        source={monogram}
        accessible={false}
        style={{ width: tamanho * 1.15, height: tamanho * 1.15, tintColor: cores.sobrePrimario }}
      />
    </View>
  );
}

function Apresentacao({ abrirDemo }: { abrirDemo: () => void }) {
  const t = useT();
  const { cores } = useTema();
  const { largo, estreito, painel } = useLayout();
  return (
    <View style={[estilos.hero, largo && estilos.heroLargo]}>
      {!largo && <PainelMarca tamanho={painel} largo={false} />}
      <View style={[estilos.texto, largo && estilos.textoLargo]}>
        <Titulo tipo={estreito ? 'titulo' : 'display'}>{t('apres.titulo')}</Titulo>
        <Texto cor="suave">{t('apres.descricao')}</Texto>
        <View style={estilos.recursos}>
          {recursos.map(({ icone: Icone, texto }) => (
            <View key={texto} style={estilos.recurso}>
              <View style={[estilos.recursoIcone, { backgroundColor: cores.superficieAlt }]}>
                <Icone size={18} color={cores.tinta} accessible={false} />
              </View>
              <Texto tipo="forte" style={base.flex}>
                {t(texto)}
              </Texto>
            </View>
          ))}
        </View>
        <View style={[estilos.acoes, largo && estilos.acoesLargo]}>
          <Botao
            titulo={t('apres.entrar')}
            icone={LogIn}
            onPress={() => {
              router.push('/aplicar');
            }}
          />
          <Botao titulo={t('apres.demo')} icone={Play} variante="secundario" onPress={abrirDemo} />
        </View>
      </View>
      {largo && <PainelMarca tamanho={painel} largo />}
    </View>
  );
}

function Demonstracao({ passo, irPara }: { passo: number; irPara: (p: number | null) => void }) {
  const t = useT();
  const { cores, tipos } = useTema();
  const figura = figuras[passo];
  const Figura = figura?.icone;
  return (
    <View style={[estilos.demo, { backgroundColor: cores.superficie, borderColor: cores.borda }]}>
      <Texto tipo="rotulo" cor="suave">
        {t('demo.rotulo')}
      </Texto>
      <Titulo accessibilityLiveRegion="polite">
        {t(figura ? 'demo.pergunta' : 'demo.concluida')}
      </Titulo>
      <Texto cor="suave">{t('demo.descricao')}</Texto>
      {figura && Figura && (
        <>
          <Text style={[tipos.rotulo, { color: cores.suave }]} accessibilityLiveRegion="polite">
            {t('demo.progresso', { atual: passo + 1, total: figuras.length })}
          </Text>
          <View
            style={estilos.figura}
            accessible
            accessibilityRole="image"
            accessibilityLabel={t(figura.rotulo)}
          >
            <Figura color="#141414" size={106} strokeWidth={1.25} />
          </View>
        </>
      )}
      <View style={estilos.demoAcoes}>
        <Botao
          style={base.flex}
          variante="secundario"
          icone={ArrowLeft}
          titulo={t(figura ? 'demo.voltar' : 'demo.voltarInicio')}
          onPress={() => {
            irPara(figura && passo > 0 ? passo - 1 : null);
          }}
        />
        <Botao
          style={base.flex}
          icone={ArrowRight}
          iconeNoFim
          titulo={t(
            figura
              ? passo === figuras.length - 1
                ? 'demo.concluir'
                : 'demo.proxima'
              : 'demo.rever',
          )}
          onPress={() => {
            irPara(figura ? passo + 1 : 0);
          }}
        />
      </View>
    </View>
  );
}

export default function App() {
  const t = useT();
  const { cores, escuro } = useTema();
  const { margem } = useLayout();
  const [passo, setPasso] = useState<number | null>(null);
  const scroll = useRef<ScrollView>(null);

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
    if (passo === null) return;
    const s = BackHandler.addEventListener('hardwareBackPress', () => {
      setPasso(passo > 0 && passo < figuras.length ? passo - 1 : null);
      return true;
    });
    return () => {
      s.remove();
    };
  }, [passo]);

  return (
    <SafeAreaView style={[base.flex, { backgroundColor: cores.fundo }]}>
      <StatusBar style={escuro ? 'light' : 'dark'} />
      <View style={[estilos.topo, { paddingHorizontal: margem }]}>
        <View style={estilos.topoInterno}>
          <Marca />
          {passo !== null && (
            <Botao
              titulo={t('demo.voltarInicio')}
              variante="fantasma"
              onPress={() => {
                setPasso(null);
              }}
            />
          )}
        </View>
      </View>
      <ScrollView
        ref={scroll}
        contentContainerStyle={[estilos.rolagem, { paddingHorizontal: margem }]}
      >
        {passo === null ? (
          <Apresentacao
            abrirDemo={() => {
              setPasso(0);
            }}
          />
        ) : (
          <Demonstracao passo={passo} irPara={setPasso} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  topo: { paddingTop: 4 },
  topoInterno: {
    width: '100%',
    maxWidth: 1080,
    alignSelf: 'center',
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rolagem: { flexGrow: 1, justifyContent: 'center', paddingTop: 8, paddingBottom: 24 },
  hero: { width: '100%', maxWidth: 1080, alignSelf: 'center', gap: 24 },
  heroLargo: { flexDirection: 'row', alignItems: 'center', gap: 48 },
  painel: {
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  texto: { gap: 14 },
  textoLargo: { flex: 1.1 },
  recursos: { gap: 10, marginTop: 4 },
  recurso: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  recursoIcone: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acoes: { gap: 10, marginTop: 10 },
  acoesLargo: { maxWidth: 420 },
  demo: {
    width: '100%',
    maxWidth: 650,
    alignSelf: 'center',
    padding: 20,
    borderWidth: 1,
    borderRadius: 24,
    gap: 12,
  },
  figura: {
    height: 190,
    backgroundColor: '#f2f2f2',
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoAcoes: { marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
