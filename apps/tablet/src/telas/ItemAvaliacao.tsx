import {
  CircleCheck,
  CloudUpload,
  Hourglass,
  PencilLine,
  RefreshCw,
  ScanEye,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useContagem } from '../dados';
import { rotuloSituacao, type LinhaAvaliacao, type SituacaoAvaliacao } from '../modelo';
import { useT, useTema } from '../tema';
import { Selo, Texto, estilos as base, type Tom } from '../ui';

export const visualSituacao: Record<SituacaoAvaliacao, { icone: LucideIcon; tom: Tom }> = {
  rascunho: { icone: PencilLine, tom: 'neutro' },
  pendente: { icone: CloudUpload, tom: 'atencao' },
  enviando: { icone: RefreshCw, tom: 'info' },
  emAndamento: { icone: TriangleAlert, tom: 'atencao' },
  aguardando: { icone: Hourglass, tom: 'info' },
  emRevisao: { icone: ScanEye, tom: 'info' },
  concluida: { icone: CircleCheck, tom: 'sucesso' },
};

export function SeloSituacao({ situacao }: { situacao: SituacaoAvaliacao }) {
  const t = useT();
  const { icone, tom } = visualSituacao[situacao];
  return <Selo tom={tom} icone={icone} texto={t(rotuloSituacao[situacao])} />;
}

/** Linha de uma avaliação: de quem é, quando foi, progresso, gravações e estado. */
export function ItemAvaliacao({
  linha,
  paciente,
  conectado,
  onPress,
  semPaciente = false,
}: {
  linha: LinhaAvaliacao;
  paciente: string;
  conectado: boolean;
  onPress: () => void;
  semPaciente?: boolean;
}) {
  const { cores } = useTema();
  const t = useT();
  const contagem = useContagem(linha.id, !linha.local && conectado);
  const feitas = linha.feitas ?? contagem?.respondidas ?? null;
  const gravacoes = linha.gravacoes ?? contagem?.gravacoes ?? null;
  const detalhes = [
    t.data(linha.data),
    feitas === null
      ? t.plural('preparar.figuras', linha.total)
      : t('aval.progresso', { feitas, total: linha.total }),
    gravacoes === null ? null : t.plural('aval.gravacoes', gravacoes),
  ].filter(Boolean);
  const titulo = semPaciente ? t.data(linha.data) : paciente;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        t('aval.de', { paciente }),
        t(rotuloSituacao[linha.situacao]),
        ...detalhes,
      ].join(', ')}
      onPress={onPress}
      style={({ pressed }) => [
        estilos.item,
        { backgroundColor: cores.superficie, borderColor: cores.borda },
        pressed && base.pressionado,
      ]}
    >
      <View style={estilos.topo}>
        <Texto tipo="forte" style={base.flex} numberOfLines={2}>
          {titulo}
        </Texto>
        <SeloSituacao situacao={linha.situacao} />
      </View>
      <Texto tipo="pequeno" cor="suave">
        {(semPaciente ? detalhes.slice(1) : detalhes).join(' · ')}
      </Texto>
      {feitas !== null && linha.total > 0 && (
        <View style={[estilos.barra, { backgroundColor: cores.superficieAlt }]}>
          <View
            style={[
              estilos.preenchido,
              {
                width: `${Math.min(100, (100 * feitas) / linha.total)}%`,
                backgroundColor: cores.tinta,
              },
            ]}
          />
        </View>
      )}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  item: { borderWidth: 1, borderRadius: 18, padding: 14, gap: 8 },
  topo: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', flexWrap: 'wrap' },
  barra: { height: 5, borderRadius: 3, overflow: 'hidden' },
  preenchido: { height: 5, borderRadius: 3 },
});
