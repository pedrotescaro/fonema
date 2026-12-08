import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  CircleCheck,
  CircleSlash,
  Mic,
  RotateCcw,
  Save,
  SkipForward,
  Square,
  type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { gravarResposta, salvarAplicacao } from '../aplicacoes';
import type { Aplicacao } from '../fila';
import { useGravacao } from '../gravar';
import type { Chave } from '../i18n-textos';
import { Player } from '../Player';
import { fontes, useT, useTema } from '../tema';
import { Aviso, Botao, Campo, Cartao, Selo, Texto, Titulo, estilos as base } from '../ui';

function BotaoRodape({
  icone: Icone,
  titulo,
  rotuloA11y,
  onPress,
  disabled,
  principal = false,
}: {
  icone: LucideIcon;
  titulo: string;
  rotuloA11y: string;
  onPress: () => void;
  disabled?: boolean;
  principal?: boolean;
}) {
  const { cores, tipos } = useTema();
  const cor = principal ? cores.sobrePrimario : cores.tinta;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotuloA11y}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        estilos.rodapeBotao,
        principal ? { backgroundColor: cores.primario } : { backgroundColor: cores.superficieAlt },
        pressed && base.pressionado,
        disabled && base.desativado,
      ]}
    >
      <Icone size={22} color={cor} accessible={false} />
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
        maxFontSizeMultiplier={1.4}
        style={[tipos.pequeno, estilos.rodapeRotulo, { color: cor }]}
      >
        {titulo}
      </Text>
    </Pressable>
  );
}

export function AplicarItem({
  a,
  indice,
  paciente,
  atualizar,
  avancar,
  anterior,
  fechar,
}: {
  a: Aplicacao;
  indice: number;
  paciente: string;
  atualizar: (a: Aplicacao) => void;
  avancar: (a: Aplicacao) => void;
  anterior: () => void;
  fechar: () => void;
}) {
  const { cores } = useTema();
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const item = a.itens[indice];
  const [anotacao, setAnotacao] = useState(item ? (a.respostas[item.id]?.anotacao ?? '') : '');
  const [erro, setErro] = useState<Chave | null>(null);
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
      <View style={[estilos.tela, { padding: 20 }]}>
        <Titulo>{t('aplicar.indisponivel')}</Titulo>
        <Botao titulo={t('comum.voltar')} onPress={fechar} />
      </View>
    );

  const resposta = a.respostas[item.id];
  const ultima = indice === a.itens.length - 1;
  const progresso = (100 * (indice + 1)) / a.itens.length;

  async function capturar() {
    if (bloqueada.current) return;
    bloqueada.current = true;
    setIniciando(true);
    setErro(null);
    try {
      await gravacao.iniciar();
    } catch {
      setErro('grav.microfone');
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
      setErro('erro.item');
    }
  }

  function guardarAnotacao() {
    if (!resposta || !item) return a;
    const atual = {
      ...a,
      respostas: { ...a.respostas, [item.id]: { ...resposta, anotacao: anotacao.trim() || null } },
    };
    salvarAplicacao(atual);
    return atual;
  }

  const alerta = erro ?? gravacao.alerta;

  return (
    <View style={[estilos.tela, { backgroundColor: cores.fundo }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[estilos.scroll, { paddingHorizontal: width < 360 ? 12 : 18 }]}
      >
        <View style={estilos.coluna}>
          <View style={estilos.topo}>
            <Texto tipo="pequeno" cor="suave" numberOfLines={1}>
              {t('aplicar.de', { paciente })}
            </Texto>
            <Titulo tipo="subtitulo" accessibilityLiveRegion="polite">
              {t('aplicar.figura', { atual: indice + 1, total: a.itens.length })}
            </Titulo>
            <View
              style={[estilos.medidor, { backgroundColor: cores.superficieAlt }]}
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: 100, now: Math.round(progresso) }}
            >
              <View
                style={[estilos.nivel, { width: `${progresso}%`, backgroundColor: cores.primario }]}
              />
            </View>
          </View>
          <View
            style={[
              estilos.figura,
              { minHeight: width >= 600 ? 380 : 250 },
              // A figura do catálogo é desenhada para fundo branco, também no tema escuro.
              { borderColor: cores.borda },
            ]}
          >
            <Image
              source={{ uri: item.imagem }}
              style={estilos.imagem}
              resizeMode="contain"
              accessibilityLabel={t('aplicar.figuraA11y', { n: indice + 1 })}
            />
          </View>
          <Cartao style={estilos.controles}>
            {gravacao.isStreaming && (
              <View style={estilos.gravando}>
                <Selo tom="erro" icone={Mic} texto={t('aplicar.gravando')} />
                <View
                  accessibilityRole="progressbar"
                  accessibilityLabel={t('aplicar.nivel')}
                  accessibilityValue={{ min: 0, max: 100, now: gravacao.nivel }}
                  style={[estilos.medidor, base.flex, { backgroundColor: cores.superficieAlt }]}
                >
                  <View
                    style={[
                      estilos.nivel,
                      { width: `${gravacao.nivel}%`, backgroundColor: cores.tinta },
                    ]}
                  />
                </View>
              </View>
            )}
            {resposta && !gravacao.isStreaming && (
              <Selo
                tom={resposta.pulado ? 'neutro' : 'sucesso'}
                icone={resposta.pulado ? CircleSlash : CircleCheck}
                texto={t(resposta.pulado ? 'aplicar.pulada' : 'aplicar.audioSalvo')}
              />
            )}
            {resposta?.arquivo && !ocupado && (
              <Player key={resposta.arquivo} uri={resposta.arquivo} />
            )}
            {alerta && <Aviso alerta tom="atencao" icone={CircleAlert} texto={t(alerta)} />}
            {gravacao.isStreaming ? (
              <Botao titulo={t('aplicar.parar')} icone={Square} onPress={gravacao.parar} />
            ) : (
              <Botao
                titulo={t(
                  iniciando
                    ? 'aplicar.abrindo'
                    : resposta?.arquivo
                      ? 'aplicar.regravar'
                      : 'aplicar.gravar',
                )}
                icone={resposta?.arquivo ? RotateCcw : Mic}
                variante={resposta?.arquivo ? 'secundario' : 'primario'}
                carregando={iniciando}
                onPress={() => {
                  void capturar();
                }}
              />
            )}
            <Campo
              label={t('campo.anotacao')}
              value={anotacao}
              onChangeText={setAnotacao}
              maxLength={500}
              editable={!ocupado}
              multiline
            />
          </Cartao>
        </View>
      </ScrollView>
      <View
        style={[
          estilos.rodape,
          {
            backgroundColor: cores.superficie,
            borderTopColor: cores.borda,
            paddingBottom: Math.max(insets.bottom, 10),
          },
        ]}
      >
        <View style={estilos.rodapeLinha}>
          <BotaoRodape
            icone={ArrowLeft}
            titulo={t('aplicar.voltar')}
            rotuloA11y={t('aplicar.voltarA11y')}
            disabled={ocupado || indice === 0}
            onPress={() => {
              guardarAnotacao();
              anterior();
            }}
          />
          <BotaoRodape
            icone={SkipForward}
            titulo={t('aplicar.pular')}
            rotuloA11y={t('aplicar.pularA11y')}
            disabled={ocupado}
            onPress={pular}
          />
          <BotaoRodape
            icone={Save}
            titulo={t('aplicar.salvar')}
            rotuloA11y={t('aplicar.salvarA11y')}
            disabled={ocupado}
            onPress={() => {
              guardarAnotacao();
              fechar();
            }}
          />
          <BotaoRodape
            principal
            icone={ultima ? Check : ArrowRight}
            titulo={t(ultima ? 'aplicar.finalizar' : 'aplicar.avancar')}
            rotuloA11y={t(ultima ? 'aplicar.finalizarA11y' : 'aplicar.avancarA11y')}
            disabled={ocupado || !resposta}
            onPress={() => {
              avancar(guardarAnotacao());
            }}
          />
        </View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1 },
  scroll: { flexGrow: 1, paddingTop: 12, paddingBottom: 18 },
  coluna: { width: '100%', maxWidth: 720, alignSelf: 'center', gap: 14 },
  topo: { gap: 6 },
  medidor: { height: 8, borderRadius: 4, overflow: 'hidden' },
  nivel: { height: 8, borderRadius: 4 },
  figura: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderRadius: 22,
    padding: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imagem: { width: '100%', flex: 1, minHeight: 200 },
  controles: { gap: 12 },
  gravando: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rodape: { borderTopWidth: 1, paddingTop: 10, paddingHorizontal: 12 },
  rodapeLinha: { flexDirection: 'row', gap: 8, width: '100%', maxWidth: 720, alignSelf: 'center' },
  rodapeBotao: {
    flex: 1,
    minHeight: 60,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 4,
    paddingVertical: 8,
  },
  rodapeRotulo: { fontFamily: fontes.forte, textAlign: 'center' },
});
