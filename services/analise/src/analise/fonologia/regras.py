"""Motor de regras: mapeia as diferenças do alinhamento para processos fonológicos.

As regras ficam em JSON versionado (analise/dados/regras/). Cada regra descreve, de forma
declarativa, o tipo de diferença, as classes de segmentos esperado/produzido, a posição
silábica e, quando preciso, uma condição nomeada implementada aqui.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from functools import cache
from importlib.resources import files
from typing import Literal

from pydantic import BaseModel, ConfigDict, model_validator
from pydantic.alias_generators import to_camel

from analise.fonologia.alinhamento import ParAlinhado
from analise.fonologia.silabas import PalavraSilabificada, PosicaoSilabica
from analise.processos import CodigoProcesso

TipoDiferenca = Literal["substituicao", "omissao", "acrescimo", "silaba_omitida"]
Condicao = Literal["produzido_presente_na_palavra", "epentese_em_encontro"]


class _Modelo(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, frozen=True, extra="forbid"
    )


class Quando(_Modelo):
    tipo: TipoDiferenca
    esperado: list[str] | None = None
    produzido: list[str] | None = None
    posicoes: list[PosicaoSilabica] | None = None
    em_encontro: bool | None = None
    condicao: Condicao | None = None


class Possibilidades(_Modelo):
    contar: Literal["segmentos", "encontros", "silabas_em_polissilabos"]
    classes: list[str] | None = None
    posicoes: list[PosicaoSilabica] | None = None


class Regra(_Modelo):
    processo: CodigoProcesso
    descricao: str = ""
    quando: Quando
    possibilidades: Possibilidades | None = None


class ConjuntoRegras(_Modelo):
    versao: str
    descricao: str = ""
    ignorar_diferencas_vocalicas: bool = True
    classes: dict[str, list[str]]
    regras: list[Regra]

    @model_validator(mode="after")
    def _classes_existem(self) -> ConjuntoRegras:
        usadas: set[str] = set()
        for r in self.regras:
            usadas.update(r.quando.esperado or [])
            usadas.update(r.quando.produzido or [])
            if r.possibilidades:
                usadas.update(r.possibilidades.classes or [])
        faltando = usadas - self.classes.keys()
        if faltando:
            raise ValueError(f"Classes não definidas: {sorted(faltando)}")
        return self

    def simbolos(self, classes: list[str]) -> frozenset[str]:
        return frozenset(s for c in classes for s in self.classes[c])


ARQUIVO_REGRAS = "processos.v1.json"


@cache
def carregar_regras(arquivo: str = ARQUIVO_REGRAS) -> ConjuntoRegras:
    texto = files("analise.dados.regras").joinpath(arquivo).read_text(encoding="utf-8")
    return ConjuntoRegras.model_validate(json.loads(texto))


# ---------- Classificação ----------


@dataclass(frozen=True)
class OcorrenciaDetectada:
    processo_codigo: CodigoProcesso
    posicao: PosicaoSilabica | None
    fonema_esperado: str | None
    fonema_produzido: str | None
    #: Índices em `pares` cobertos por esta ocorrência.
    pares: tuple[int, ...]


@dataclass(frozen=True)
class _Contexto:
    esperada: PalavraSilabificada
    produzida: PalavraSilabificada
    pares: list[ParAlinhado]


def classificar(
    esperada: PalavraSilabificada,
    produzida: PalavraSilabificada,
    pares: list[ParAlinhado],
    regras: ConjuntoRegras | None = None,
) -> list[OcorrenciaDetectada]:
    conj = regras or carregar_regras()
    ctx = _Contexto(esperada, produzida, pares)
    ocorrencias: list[OcorrenciaDetectada] = []

    # 1. Sílabas inteiramente omitidas (redução de sílaba).
    omitidos = {
        p.esperado: k for k, p in enumerate(pares) if p.tipo == "omissao" and p.esperado is not None
    }
    consumidos: set[int] = set()
    for idx, s in enumerate(esperada.silabas):
        indices = range(s.inicio, s.fim)
        if s.nucleo is None or not all(i in omitidos for i in indices):
            continue
        cobertos = tuple(omitidos[i] for i in indices)
        consumidos.update(cobertos)
        for regra in conj.regras:
            if regra.quando.tipo == "silaba_omitida":
                ocorrencias.append(
                    OcorrenciaDetectada(
                        regra.processo, None, esperada.texto_silaba(idx), None, cobertos
                    )
                )
                break

    # 2. Diferenças segmentais.
    for k, par in enumerate(pares):
        if par.tipo == "igual" or k in consumidos:
            continue
        processos: list[CodigoProcesso] = []
        for regra in conj.regras:
            if regra.processo not in processos and _corresponde(regra.quando, k, ctx, conj):
                processos.append(regra.processo)
        if not processos:
            if conj.ignorar_diferencas_vocalicas and _eh_vocalica(par, ctx):
                continue
            processos = ["outros"]
        e = esperada.segmentos[par.esperado].simbolo if par.esperado is not None else None
        p = produzida.segmentos[par.produzido].simbolo if par.produzido is not None else None
        posicao = _posicao(par, ctx)
        ocorrencias.extend(OcorrenciaDetectada(cod, posicao, e, p, (k,)) for cod in processos)

    return ocorrencias


def _posicao(par: ParAlinhado, ctx: _Contexto) -> PosicaoSilabica | None:
    if par.esperado is not None:
        return ctx.esperada.info[par.esperado].posicao
    if par.produzido is None:
        return None
    posicao = ctx.produzida.info[par.produzido].posicao
    if posicao is None:
        # Vogal acrescentada: usa a posição do segmento esperado seguinte (ex.: o encontro na
        # epêntese prato > parato).
        k = ctx.pares.index(par)
        seguinte = next((p.esperado for p in ctx.pares[k + 1 :] if p.esperado is not None), None)
        if seguinte is not None:
            return ctx.esperada.info[seguinte].posicao
    return posicao


def _eh_vocalica(par: ParAlinhado, ctx: _Contexto) -> bool:
    """Diferença só entre vogais/semivogais (ex.: o > u, peixe > pexe)."""
    segs = []
    if par.esperado is not None:
        segs.append(ctx.esperada.segmentos[par.esperado])
    if par.produzido is not None:
        segs.append(ctx.produzida.segmentos[par.produzido])
    return all(s.tipo in ("vogal", "semivogal") for s in segs)


def _corresponde(q: Quando, k: int, ctx: _Contexto, conj: ConjuntoRegras) -> bool:
    par = ctx.pares[k]
    if q.tipo != par.tipo:
        return False
    e = ctx.esperada.segmentos[par.esperado] if par.esperado is not None else None
    p = ctx.produzida.segmentos[par.produzido] if par.produzido is not None else None

    if q.esperado is not None and (e is None or e.simbolo not in conj.simbolos(q.esperado)):
        return False
    if q.produzido is not None and (p is None or p.simbolo not in conj.simbolos(q.produzido)):
        return False
    if q.posicoes is not None and _posicao(par, ctx) not in q.posicoes:
        return False
    if q.em_encontro is not None and (
        par.esperado is None or ctx.esperada.info[par.esperado].em_encontro != q.em_encontro
    ):
        return False
    if q.condicao == "produzido_presente_na_palavra":
        return _produzido_presente_na_palavra(par, ctx)
    if q.condicao == "epentese_em_encontro":
        return _epentese_em_encontro(k, ctx)
    return True


def _produzido_presente_na_palavra(par: ParAlinhado, ctx: _Contexto) -> bool:
    """Harmonia: o segmento produzido é igual a outra consoante da palavra esperada."""
    if par.esperado is None or par.produzido is None:
        return False
    produzido = ctx.produzida.segmentos[par.produzido]
    if produzido.tipo != "consoante":
        return False
    return any(
        s.simbolo == produzido.simbolo
        for i, s in enumerate(ctx.esperada.segmentos)
        if i != par.esperado
    )


def _epentese_em_encontro(k: int, ctx: _Contexto) -> bool:
    """Vogal acrescentada entre os dois elementos de um onset complexo esperado."""
    par = ctx.pares[k]
    if par.produzido is None or not ctx.produzida.segmentos[par.produzido].eh_vogal:
        return False
    antes = next((p.esperado for p in reversed(ctx.pares[:k]) if p.esperado is not None), None)
    depois = next((p.esperado for p in ctx.pares[k + 1 :] if p.esperado is not None), None)
    if antes is None or depois is None or depois != antes + 1:
        return False
    info_a, info_d = ctx.esperada.info[antes], ctx.esperada.info[depois]
    return info_a.em_encontro and info_d.em_encontro and info_a.silaba == info_d.silaba


# ---------- Possibilidades de ocorrência ----------


def contar_possibilidades(
    esperada: PalavraSilabificada, regras: ConjuntoRegras | None = None
) -> dict[CodigoProcesso, int]:
    """Quantas vezes cada processo poderia ocorrer na palavra esperada."""
    conj = regras or carregar_regras()
    resultado: dict[CodigoProcesso, int] = {}
    for regra in conj.regras:
        if regra.processo in resultado or regra.possibilidades is None:
            continue
        resultado[regra.processo] = _contar(regra.possibilidades, esperada, conj)
    return resultado


def _contar(poss: Possibilidades, palavra: PalavraSilabificada, conj: ConjuntoRegras) -> int:
    if poss.contar == "silabas_em_polissilabos":
        return len(palavra.silabas) if len(palavra.silabas) >= 2 else 0
    if poss.contar == "encontros":
        return sum(1 for s in palavra.silabas if s.nucleo is not None and s.nucleo - s.inicio >= 2)
    simbolos = conj.simbolos(poss.classes or [])
    return sum(
        1
        for seg, info in zip(palavra.segmentos, palavra.info, strict=True)
        if seg.simbolo in simbolos and (poss.posicoes is None or info.posicao in poss.posicoes)
    )
