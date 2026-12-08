import {
  CODIGOS_PROCESSOS,
  POSICOES_SILABICAS,
  codigoProcessoSchema,
  ocorrenciaSchema,
  posicaoSilabicaSchema,
  transcricaoSchema,
  type Avaliacao,
  type ConfigNormasIdade,
  type Resposta,
  type ResumoAvaliacao,
  type TimestampLike,
} from '@fono/shared';
import { z } from 'zod';

export const analiseSchema = z.object({
  produzida: z.object({
    normalizada: transcricaoSchema,
    segmentos: z.array(
      z.object({ simbolo: z.string(), posicao: posicaoSilabicaSchema.nullable() }),
    ),
  }),
  ocorrencias: z.array(ocorrenciaSchema),
  possibilidades: z.partialRecord(codigoProcessoSchema, z.number().int().nonnegative()),
});

export type Analise = z.infer<typeof analiseSchema>;

export function calcularResumo(
  avaliacao: Avaliacao,
  itens: readonly string[],
  respostas: ReadonlyMap<string, Resposta>,
  analises: ReadonlyMap<string, Analise>,
  normas: ConfigNormasIdade | undefined,
  agora: TimestampLike,
): ResumoAvaliacao {
  const ocorrencias = new Map<string, number>();
  const possibilidades = new Map<string, number>();
  const inventario = {
    onset_inicial: new Set<string>(),
    onset_medial: new Set<string>(),
    coda_medial: new Set<string>(),
    coda_final: new Set<string>(),
  };
  let itensPulados = 0;
  let itensRespondidos = 0;
  for (const id of itens) {
    const resposta = respostas.get(id);
    if (!resposta) continue;
    if (resposta.pulado) {
      itensPulados += 1;
      continue;
    }
    // O total de respostas reporta a aplicação, enquanto o quadro usa só o material revisado.
    if (resposta.audioPath || resposta.transcricaoFinal) itensRespondidos += 1;
    if (!resposta.revisado || !resposta.transcricaoFinal) continue;
    for (const { processoCodigo } of resposta.ocorrencias) {
      ocorrencias.set(processoCodigo, (ocorrencias.get(processoCodigo) ?? 0) + 1);
    }
    const analise = analises.get(id);
    if (analise?.produzida.normalizada !== resposta.transcricaoFinal) continue;
    for (const codigo of CODIGOS_PROCESSOS) {
      possibilidades.set(
        codigo,
        (possibilidades.get(codigo) ?? 0) + (analise.possibilidades[codigo] ?? 0),
      );
    }
    for (const segmento of analise.produzida.segmentos) {
      if (segmento.posicao) inventario[segmento.posicao].add(segmento.simbolo);
    }
  }
  return {
    calculadoEm: agora,
    totalItens: itens.length,
    itensRespondidos,
    itensPulados,
    processos: CODIGOS_PROCESSOS.map((codigo) => {
      const total = ocorrencias.get(codigo) ?? 0;
      const possiveis = possibilidades.get(codigo) ?? 0;
      const limite =
        normas?.normas.find((norma) => norma.processoCodigo === codigo)?.idadeSuperacaoMeses ??
        null;
      return {
        processoCodigo: codigo,
        ocorrencias: total,
        possibilidades: possiveis,
        produtividade: possiveis ? Math.min(100, (total / possiveis) * 100) : 0,
        idadeSuperacaoMeses: limite,
        acimaDaIdadeEsperada:
          limite === null || normas?.provisorio
            ? null
            : total > 0 && avaliacao.idadeNaAvaliacaoMeses > limite,
      };
    }),
    inventario: Object.fromEntries(
      POSICOES_SILABICAS.map((posicao) => [posicao, [...inventario[posicao]].sort()]),
    ) as ResumoAvaliacao['inventario'],
  };
}
