"""Pipeline da análise de uma transcrição: segmentar, silabificar, alinhar, classificar."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

from analise.fonologia.alinhamento import ParAlinhado, alinhar
from analise.fonologia.inventario import carregar_inventario
from analise.fonologia.regras import (
    OcorrenciaDetectada,
    carregar_regras,
    classificar,
    contar_possibilidades,
)
from analise.fonologia.segmentacao import (
    SimboloDesconhecidoError,
    TranscricaoSegmentada,
    TranscricaoVaziaError,
    segmentar,
)
from analise.fonologia.silabas import PalavraSilabificada, silabificar
from analise.processos import CodigoProcesso

CampoTranscricao = Literal["esperada", "produzida"]


class TranscricaoInvalidaError(ValueError):
    """Uma das transcrições não pôde ser segmentada."""

    def __init__(self, campo: CampoTranscricao, mensagem: str, simbolos: list[str]) -> None:
        self.campo = campo
        self.simbolos = simbolos
        super().__init__(mensagem)


def _segmentar_campo(campo: CampoTranscricao, texto: str) -> TranscricaoSegmentada:
    try:
        return segmentar(texto, carregar_inventario())
    except SimboloDesconhecidoError as erro:
        raise TranscricaoInvalidaError(campo, str(erro), erro.simbolos) from erro
    except TranscricaoVaziaError as erro:
        raise TranscricaoInvalidaError(campo, str(erro), []) from erro


@dataclass(frozen=True)
class ResultadoAnalise:
    esperada: PalavraSilabificada
    produzida: PalavraSilabificada
    pares: list[ParAlinhado]
    ocorrencias: list[OcorrenciaDetectada]
    possibilidades: dict[CodigoProcesso, int]
    versao_regras: str
    versao_inventario: str

    @property
    def processos(self) -> list[CodigoProcesso]:
        return [o.processo_codigo for o in self.ocorrencias]


def analisar_transcricao(esperada: str, produzida: str) -> ResultadoAnalise:
    """Compara a transcrição esperada com a produzida (ambas em IPA).

    Lança TranscricaoInvalidaError indicando o campo com símbolos fora do inventário.
    """
    regras = carregar_regras()
    inventario = carregar_inventario()
    pal_esperada = silabificar(_segmentar_campo("esperada", esperada))
    pal_produzida = silabificar(_segmentar_campo("produzida", produzida))
    pares = alinhar(pal_esperada, pal_produzida)
    return ResultadoAnalise(
        esperada=pal_esperada,
        produzida=pal_produzida,
        pares=pares,
        ocorrencias=classificar(pal_esperada, pal_produzida, pares, regras),
        possibilidades=contar_possibilidades(pal_esperada, regras),
        versao_regras=regras.versao,
        versao_inventario=inventario.versao,
    )
