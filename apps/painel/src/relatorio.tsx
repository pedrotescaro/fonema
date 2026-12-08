import { Document, Font, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer';
import { POSICOES_SILABICAS, formatarIdade, type Avaliacao, type Paciente } from '@fono/shared';
import ipaFont from './assets/ipa-regular.ttf?url';
import { nomeProcesso } from './revisao';

Font.register({ family: 'Relatorio', src: ipaFont });
Font.registerHyphenationCallback((word) => [word]);
const estilo = StyleSheet.create({
  page: { padding: 44, color: '#141414', fontSize: 10, fontFamily: 'Relatorio' },
  marca: { fontSize: 13, marginBottom: 10 },
  titulo: { fontSize: 23, marginBottom: 12 },
  secao: { fontSize: 14, marginTop: 18, marginBottom: 7 },
  linha: {
    flexDirection: 'row',
    borderBottomColor: '#dedede',
    borderBottomWidth: 1,
    paddingVertical: 5,
  },
  processo: { width: '49%' },
  valores: { width: '51%' },
  rodape: { marginTop: 20, color: '#555' },
});

export async function gerarRelatorio(
  a: Avaliacao,
  paciente: Paciente | undefined,
  provisoria: boolean,
) {
  const r = a.resumo;
  if (!r || a.status !== 'concluida') throw new Error('Avaliação ainda não concluída.');
  const blob = await pdf(
    <Document title="Fonema · relatório de avaliação">
      <Page size="A4" style={estilo.page}>
        <Text style={estilo.marca}>fonema</Text>
        <Text style={estilo.titulo}>Relatório de avaliação fonológica</Text>
        <Text>Paciente: {paciente?.apelido ?? '—'}</Text>
        <Text>Aplicação: {a.aplicadaEm.toDate().toLocaleDateString('pt-BR')}</Text>
        <Text>Idade na aplicação: {formatarIdade(a.idadeNaAvaliacaoMeses)} anos;meses</Text>
        <Text>
          Respostas registradas: {r.itensRespondidos} de {r.totalItens} · Itens pulados:{' '}
          {r.itensPulados}
        </Text>
        <Text style={estilo.secao}>Processos fonológicos</Text>
        <View style={estilo.linha}>
          <Text style={estilo.processo}>Processo</Text>
          <Text style={estilo.valores}>Ocorrências / possibilidades · produtividade</Text>
        </View>
        {r.processos.map((p) => (
          <View key={p.processoCodigo} style={estilo.linha} wrap={false}>
            <Text style={estilo.processo}>{nomeProcesso(p.processoCodigo)}</Text>
            <Text style={estilo.valores}>
              {p.ocorrencias} / {p.possibilidades} ·{' '}
              {p.possibilidades
                ? `${p.produtividade.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
                : '—'}
              {!provisoria && p.acimaDaIdadeEsperada
                ? ` · acima da referência (${p.idadeSuperacaoMeses ?? '—'} meses)`
                : ''}
            </Text>
          </View>
        ))}
        {provisoria && (
          <Text style={estilo.rodape}>
            Referências etárias provisórias. Comparação por idade desativada.
          </Text>
        )}
        <Text style={estilo.secao}>Inventário produzido</Text>
        {POSICOES_SILABICAS.map((p) => (
          <Text key={p}>
            {p.replace('_', ' ')}: {r.inventario[p].join(', ') || '—'}
          </Text>
        ))}
        <Text style={estilo.rodape}>
          Ferramenta de apoio. A interpretação clínica cabe ao fonoaudiólogo.
        </Text>
      </Page>
    </Document>,
  ).toBlob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'relatorio-fonema.pdf';
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 30_000);
}
