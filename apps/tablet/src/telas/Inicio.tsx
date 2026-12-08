import {
  AudioLines,
  ChevronRight,
  CircleCheck,
  CloudUpload,
  PencilLine,
} from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Aplicacao } from '../fila';
import type { LinhaAvaliacao } from '../modelo';
import { useT, useTema } from '../tema';
import { Aviso, Botao, Cartao, Divisor, Linha, Secao, Texto, Titulo, estilos as base } from '../ui';
import { ItemAvaliacao } from './ItemAvaliacao';

export function Inicio({
  nome,
  rascunhos,
  recentes,
  nomePaciente,
  pendentes,
  conectado,
  aviso,
  novaAvaliacao,
  retomar,
  abrirAvaliacao,
  verTodas,
}: {
  nome: string | null;
  rascunhos: Aplicacao[];
  recentes: LinhaAvaliacao[];
  nomePaciente: (id: string) => string;
  pendentes: number;
  conectado: boolean;
  aviso: 'salvaLocal' | 'enviada' | null;
  novaAvaliacao: () => void;
  retomar: (a: Aplicacao) => void;
  abrirAvaliacao: (id: string) => void;
  verTodas: () => void;
}) {
  const { cores, tipos } = useTema();
  const t = useT();
  return (
    <View style={estilos.tela}>
      <View style={estilos.saudacao}>
        <Titulo>{nome ? t('inicio.ola', { nome }) : t('inicio.olaSemNome')}</Titulo>
        <Texto cor="suave">{t('inicio.subtitulo')}</Texto>
      </View>

      {aviso && (
        <Aviso
          alerta
          tom={aviso === 'enviada' ? 'sucesso' : 'neutro'}
          icone={aviso === 'enviada' ? CircleCheck : CloudUpload}
          texto={t(aviso === 'enviada' ? 'inicio.enviada' : 'inicio.salvaLocal')}
        />
      )}

      <View style={[estilos.nova, { backgroundColor: cores.primario }]}>
        <AudioLines color={cores.sobrePrimario} size={28} accessible={false} />
        <Text accessibilityRole="header" style={[tipos.subtitulo, { color: cores.sobrePrimario }]}>
          {t('inicio.nova')}
        </Text>
        <Text style={[tipos.corpo, { color: cores.sobrePrimario, opacity: 0.82 }]}>
          {t('inicio.novaTexto')}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={novaAvaliacao}
          style={({ pressed }) => [
            estilos.novaBotao,
            { backgroundColor: cores.sobrePrimario },
            pressed && base.pressionado,
          ]}
        >
          <Text style={[tipos.rotulo, base.flex, { color: cores.primario }]}>
            {t('inicio.escolherPaciente')}
          </Text>
          <ChevronRight color={cores.primario} size={20} accessible={false} />
        </Pressable>
      </View>

      {pendentes > 0 && (
        <Aviso
          tom="atencao"
          icone={CloudUpload}
          titulo={t.plural('fila.aguardando', pendentes)}
          texto={t(conectado ? 'fila.retentar' : 'fila.offline')}
        />
      )}

      <Secao titulo={t('inicio.retomar')}>
        <Cartao>
          {rascunhos.length === 0 ? (
            <Texto cor="suave">{t('inicio.retomarVazio')}</Texto>
          ) : (
            rascunhos.map((a, i) => (
              <View key={a.id}>
                {i > 0 && <Divisor />}
                <Linha
                  icone={PencilLine}
                  destaque
                  titulo={nomePaciente(a.pacienteId)}
                  descricao={t('inicio.retomarItem', {
                    feitas: Object.keys(a.respostas).length,
                    total: a.itens.length,
                    data: t.data(a.iniciada),
                  })}
                  rotuloA11y={`${t('inicio.retomar')}: ${nomePaciente(a.pacienteId)}`}
                  onPress={() => {
                    retomar(a);
                  }}
                />
              </View>
            ))
          )}
        </Cartao>
      </Secao>

      <Secao titulo={t('inicio.recentes')}>
        {recentes.length === 0 ? (
          <Cartao>
            <Texto cor="suave">{t('inicio.recentesVazio')}</Texto>
          </Cartao>
        ) : (
          <>
            {recentes.map((linha) => (
              <ItemAvaliacao
                key={linha.id}
                linha={linha}
                conectado={conectado}
                paciente={nomePaciente(linha.pacienteId)}
                onPress={() => {
                  abrirAvaliacao(linha.id);
                }}
              />
            ))}
            <Botao titulo={t('inicio.verTodas')} variante="secundario" onPress={verTodas} />
          </>
        )}
      </Secao>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { gap: 20 },
  saudacao: { gap: 4 },
  nova: { borderRadius: 24, padding: 20, gap: 10 },
  novaBotao: {
    marginTop: 6,
    minHeight: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 8,
  },
});
