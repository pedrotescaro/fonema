"""Modelos da API (JSON em camelCase, como em packages/shared)."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

from analise.fonologia.analise import ResultadoAnalise
from analise.fonologia.inventario import TipoSegmento
from analise.fonologia.silabas import PalavraSilabificada, PosicaoSilabica
from analise.processos import CodigoProcesso

LIMITE_TRANSCRICAO = 64


class ModeloApi(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class EntradaAnaliseTranscricao(ModeloApi):
    esperada: str = Field(min_length=1, max_length=LIMITE_TRANSCRICAO, examples=["ˈka.Ro"])
    produzida: str = Field(min_length=1, max_length=LIMITE_TRANSCRICAO, examples=["ˈta.Ro"])


class SegmentoSaida(ModeloApi):
    simbolo: str
    tipo: TipoSegmento
    silaba: int
    posicao: PosicaoSilabica | None
    em_encontro: bool


class TranscricaoSaida(ModeloApi):
    #: Transcrição normalizada e silabada (ex.: "ˈka.Ro").
    normalizada: str
    silabas: list[str]
    segmentos: list[SegmentoSaida]


class ParAlinhadoSaida(ModeloApi):
    esperado: str | None
    produzido: str | None
    tipo: Literal["igual", "substituicao", "omissao", "acrescimo"]
    posicao: PosicaoSilabica | None
    #: Processos detectados neste ponto do alinhamento (para destacar no painel).
    processos: list[CodigoProcesso]


class OcorrenciaSaida(ModeloApi):
    """Mesmo formato de `ocorrenciaSchema` em packages/shared."""

    processo_codigo: CodigoProcesso
    posicao: PosicaoSilabica | None
    fonema_esperado: str | None
    fonema_produzido: str | None
    origem: Literal["sistema"] = "sistema"


class SaidaAnaliseTranscricao(ModeloApi):
    versao_regras: str
    versao_inventario: str
    esperada: TranscricaoSaida
    produzida: TranscricaoSaida
    alinhamento: list[ParAlinhadoSaida]
    ocorrencias: list[OcorrenciaSaida]
    possibilidades: dict[CodigoProcesso, int]

    @classmethod
    def de_resultado(cls, r: ResultadoAnalise) -> SaidaAnaliseTranscricao:
        processos_por_par: dict[int, list[CodigoProcesso]] = {}
        for o in r.ocorrencias:
            for k in o.pares:
                processos_por_par.setdefault(k, []).append(o.processo_codigo)

        alinhamento: list[ParAlinhadoSaida] = []
        for k, par in enumerate(r.pares):
            e = r.esperada.segmentos[par.esperado] if par.esperado is not None else None
            p = r.produzida.segmentos[par.produzido] if par.produzido is not None else None
            if par.esperado is not None:
                posicao = r.esperada.info[par.esperado].posicao
            elif par.produzido is not None:
                posicao = r.produzida.info[par.produzido].posicao
            else:
                posicao = None
            alinhamento.append(
                ParAlinhadoSaida(
                    esperado=e.simbolo if e else None,
                    produzido=p.simbolo if p else None,
                    tipo=par.tipo,
                    posicao=posicao,
                    processos=processos_por_par.get(k, []),
                )
            )

        return cls(
            versao_regras=r.versao_regras,
            versao_inventario=r.versao_inventario,
            esperada=_transcricao(r.esperada),
            produzida=_transcricao(r.produzida),
            alinhamento=alinhamento,
            ocorrencias=[
                OcorrenciaSaida(
                    processo_codigo=o.processo_codigo,
                    posicao=o.posicao,
                    fonema_esperado=o.fonema_esperado,
                    fonema_produzido=o.fonema_produzido,
                )
                for o in r.ocorrencias
            ],
            possibilidades=r.possibilidades,
        )


def _transcricao(p: PalavraSilabificada) -> TranscricaoSaida:
    return TranscricaoSaida(
        normalizada=p.silabada(),
        silabas=[p.texto_silaba(i) for i in range(len(p.silabas))],
        segmentos=[
            SegmentoSaida(
                simbolo=s.simbolo,
                tipo=s.tipo,
                silaba=info.silaba,
                posicao=info.posicao,
                em_encontro=info.em_encontro,
            )
            for s, info in zip(p.segmentos, p.info, strict=True)
        ],
    )


class ErroSimbolos(ModeloApi):
    mensagem: str
    campo: Literal["esperada", "produzida"]
    simbolos: list[str]


class Saude(ModeloApi):
    status: Literal["ok"] = "ok"
    versao_regras: str
    versao_inventario: str
