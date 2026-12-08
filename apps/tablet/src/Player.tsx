import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Pause, Play } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useT, useTema } from './tema';

function tempo(segundos: number) {
  const n = Math.max(0, Math.floor(segundos));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
}

/** Player escuro com o botão branco e redondo de reproduzir/pausar. */
export function Player({ uri, titulo }: { uri: string; titulo?: string }) {
  const { cores, tipos } = useTema();
  const t = useT();
  const player = useAudioPlayer(uri);
  const audio = useAudioPlayerStatus(player);
  const final = audio.duration > 0 && audio.currentTime >= audio.duration - 0.1;
  const posicao =
    audio.duration > 0 ? Math.min(100, (100 * audio.currentTime) / audio.duration) : 0;
  return (
    <View style={[estilos.player, { backgroundColor: cores.player }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(audio.playing ? 'player.pausar' : 'player.ouvir')}
        accessibilityState={{ disabled: !audio.isLoaded }}
        disabled={!audio.isLoaded}
        hitSlop={4}
        style={({ pressed }) => [estilos.botao, (pressed || !audio.isLoaded) && estilos.esmaecido]}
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
          <Play color="#141414" fill="#141414" size={22} style={estilos.play} />
        )}
      </Pressable>
      <View style={estilos.faixa}>
        <Text style={[tipos.forte, { color: cores.sobrePlayer }]} numberOfLines={2}>
          {titulo ?? t('player.titulo')}
        </Text>
        <View
          style={[estilos.trilho, { backgroundColor: cores.trilhoPlayer }]}
          accessibilityRole="progressbar"
          accessibilityLabel={t('player.progresso')}
          accessibilityValue={{ min: 0, max: 100, now: Math.round(posicao) }}
        >
          <View
            style={[
              estilos.progresso,
              { width: `${posicao}%`, backgroundColor: cores.sobrePlayer },
            ]}
          />
        </View>
        <View style={estilos.tempos}>
          <Text style={[tipos.pequeno, estilos.tempo, { color: cores.suavePlayer }]}>
            {tempo(audio.currentTime)}
          </Text>
          <Text style={[tipos.pequeno, estilos.tempo, { color: cores.suavePlayer }]}>
            {tempo(audio.duration)}
          </Text>
        </View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  player: { borderRadius: 18, flexDirection: 'row', gap: 14, padding: 14, alignItems: 'center' },
  botao: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  play: { marginLeft: 3 },
  esmaecido: { opacity: 0.55 },
  faixa: { flex: 1, gap: 7 },
  trilho: { height: 4, borderRadius: 2, overflow: 'hidden' },
  progresso: { height: '100%' },
  tempos: { flexDirection: 'row', justifyContent: 'space-between' },
  tempo: { fontVariant: ['tabular-nums'] },
});
