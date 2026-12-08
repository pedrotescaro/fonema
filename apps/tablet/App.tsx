import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { ArrowLeft, ArrowRight, CarFront, Fish, KeyRound, Play } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  BackHandler,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import monogram from './assets/adaptive-icon.png';

const colors = {
  background: '#fafafa',
  surface: '#ffffff',
  ink: '#141414',
  muted: '#5c5c5c',
  border: '#e4e4e4',
  soft: '#f2f2f2',
};

const figures = [
  { icon: CarFront, label: 'Carro' },
  { icon: KeyRound, label: 'Chave' },
  { icon: Fish, label: 'Peixe' },
] as const;

interface ActionProps {
  children: string;
  onPress: () => void;
  secondary?: boolean;
  icon?: ReactNode;
  trailing?: ReactNode;
}

function Action({ children, onPress, secondary = false, icon, trailing }: ActionProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondaryButton,
        pressed && styles.pressed,
      ]}
    >
      {icon}
      <Text style={[styles.buttonLabel, secondary && styles.secondaryLabel]}>{children}</Text>
      {trailing}
    </Pressable>
  );
}

function Home() {
  const { width } = useWindowDimensions();
  const wide = width >= 760;
  const [step, setStep] = useState<number | null>(null);
  const scroll = useRef<ScrollView>(null);
  const figure = step === null ? undefined : figures[step];
  const Figure = figure?.icon;

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
    if (step === null) return;

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setStep(step > 0 && step < figures.length ? step - 1 : null);
      return true;
    });
    return () => {
      subscription.remove();
    };
  }, [step]);

  function closeDemo() {
    setStep(null);
  }

  function openDemo() {
    setStep(0);
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View style={styles.headerInner}>
          <View style={styles.brand}>
            <View style={styles.brandTile}>
              <Image source={monogram} style={styles.headerMark} accessible={false} />
            </View>
            <Text style={styles.wordmark} accessibilityLabel="Fonema">
              fonema
            </Text>
          </View>
          {step !== null && (
            <Pressable accessibilityRole="button" onPress={closeDemo} style={styles.back}>
              <Text style={styles.backLabel}>Voltar ao início</Text>
            </Pressable>
          )}
        </View>
      </View>

      <ScrollView ref={scroll} contentContainerStyle={styles.scrollContent}>
        {step === null ? (
          <View style={[styles.hero, wide && styles.heroWide]}>
            <View style={[styles.content, wide && styles.wideContent]}>
              <Text accessibilityRole="header" style={[styles.heading, wide && styles.headingWide]}>
                Avaliação fonológica infantil
              </Text>
              <Text style={styles.description}>
                Apresente uma figura por vez durante o teste de nomeação.
              </Text>
              <View style={styles.primaryAction}>
                <Action
                  onPress={() => {
                    router.push('/aplicar');
                  }}
                >
                  Abrir área profissional
                </Action>
                <Action onPress={openDemo} icon={<Play color={colors.surface} size={17} />}>
                  Ver demonstração
                </Action>
              </View>
            </View>
            <View
              style={[styles.brandPanel, wide && styles.wideBrandPanel]}
              importantForAccessibility="no-hide-descendants"
            >
              <Image
                source={monogram}
                style={[styles.heroMark, wide && styles.wideHeroMark]}
                accessible={false}
              />
            </View>
          </View>
        ) : (
          <View style={styles.demo}>
            <Text style={styles.demoLabel}>Demonstração de nomeação</Text>
            <Text
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
              style={styles.demoHeading}
            >
              {figure ? 'Que figura é esta?' : 'Demonstração concluída'}
            </Text>
            <Text style={styles.description}>
              Prévia com figuras de exemplo, sem gravação de áudio.
            </Text>
            {figure && Figure && (
              <>
                <Text style={styles.progress} accessibilityLiveRegion="polite">
                  Figura {step + 1} de {figures.length}
                </Text>
                <View
                  style={styles.figure}
                  accessible
                  accessibilityRole="image"
                  accessibilityLabel={figure.label}
                >
                  <Figure color={colors.ink} size={106} strokeWidth={1.25} />
                </View>
              </>
            )}
            <View style={styles.demoActions}>
              <Action
                secondary
                icon={<ArrowLeft color={colors.ink} size={17} />}
                onPress={() => {
                  setStep(figure && step > 0 ? step - 1 : null);
                }}
              >
                {figure ? 'Voltar' : 'Voltar ao início'}
              </Action>
              <Action
                trailing={<ArrowRight color={colors.surface} size={17} />}
                onPress={() => {
                  setStep(figure ? step + 1 : 0);
                }}
              >
                {figure
                  ? step === figures.length - 1
                    ? 'Concluir'
                    : 'Próxima figura'
                  : 'Rever figuras'}
              </Action>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Home />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.background, flex: 1 },
  header: { borderBottomWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  headerInner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 1080,
    alignSelf: 'center',
    minHeight: 65,
    paddingHorizontal: 20,
    gap: 8,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandTile: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.ink,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  headerMark: { width: 47, height: 47, tintColor: colors.surface },
  wordmark: {
    color: colors.ink,
    fontFamily: 'Comfortaa_700Bold',
    fontSize: 24,
    letterSpacing: -0.8,
  },
  back: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 2 },
  backLabel: { color: colors.ink, fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  scrollContent: { padding: 18, flexGrow: 1, justifyContent: 'center' },
  hero: {
    width: '100%',
    maxWidth: 1040,
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 28,
    backgroundColor: colors.surface,
    padding: 9,
    gap: 12,
  },
  heroWide: { flexDirection: 'row', padding: 12, gap: 24 },
  content: { paddingHorizontal: 16, paddingTop: 23, paddingBottom: 12 },
  wideContent: { flex: 1, alignSelf: 'center', padding: 30 },
  heading: {
    color: colors.ink,
    fontFamily: 'Comfortaa_700Bold',
    fontSize: 35,
    letterSpacing: -1.1,
  },
  headingWide: { fontSize: 53, letterSpacing: -1.6 },
  description: { marginTop: 13, color: colors.muted, fontFamily: 'Inter_400Regular', fontSize: 15 },
  primaryAction: { alignItems: 'flex-start', marginTop: 22, gap: 8 },
  brandPanel: {
    height: 218,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: colors.ink,
    justifyContent: 'center',
    alignItems: 'center',
  },
  wideBrandPanel: { flex: 1, height: 360, borderRadius: 23 },
  heroMark: { width: 239, height: 239, tintColor: colors.surface },
  wideHeroMark: { width: 332, height: 332 },
  button: {
    minHeight: 50,
    maxWidth: '100%',
    paddingVertical: 10,
    paddingHorizontal: 15,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.ink,
  },
  buttonLabel: {
    color: colors.surface,
    flexShrink: 1,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
  },
  secondaryButton: { backgroundColor: colors.surface, borderColor: '#ccc' },
  secondaryLabel: { color: colors.ink },
  pressed: { opacity: 0.75 },
  demo: {
    width: '100%',
    maxWidth: 650,
    alignSelf: 'center',
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 22,
    backgroundColor: colors.surface,
  },
  demoLabel: {
    marginBottom: 9,
    color: colors.muted,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  demoHeading: {
    color: colors.ink,
    fontFamily: 'Comfortaa_700Bold',
    fontSize: 30,
    letterSpacing: -0.8,
  },
  progress: { marginTop: 20, color: colors.muted, fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  figure: {
    marginTop: 10,
    height: 190,
    backgroundColor: colors.soft,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoActions: {
    marginTop: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
});
