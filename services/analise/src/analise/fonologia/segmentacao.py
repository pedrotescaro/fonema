"""Segmentação e normalização de transcrições em IPA para o inventário do sistema."""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field

from analise.fonologia.inventario import Inventario, TipoSegmento, carregar_inventario, nfc, nfd


class SimboloDesconhecidoError(ValueError):
    """A transcrição tem símbolos fora do inventário (depois da normalização)."""

    def __init__(self, transcricao: str, simbolos: list[str]) -> None:
        self.transcricao = transcricao
        self.simbolos = simbolos
        super().__init__(f"Símbolos não reconhecidos: {', '.join(simbolos)}")


class TranscricaoVaziaError(ValueError):
    """A transcrição não tem nenhum segmento."""


@dataclass(frozen=True)
class Segmento:
    simbolo: str
    tipo: TipoSegmento

    @property
    def eh_vogal(self) -> bool:
        return self.tipo == "vogal"


@dataclass(frozen=True)
class TranscricaoSegmentada:
    original: str
    segmentos: tuple[Segmento, ...]
    #: Índices de segmentos que iniciam sílaba, marcados com "." ou "ˈ" na transcrição.
    fronteiras: frozenset[int] = field(default_factory=frozenset)
    #: Índices de segmentos que iniciam a sílaba tônica.
    tonicas: frozenset[int] = field(default_factory=frozenset)

    @property
    def simbolos(self) -> list[str]:
        return [s.simbolo for s in self.segmentos]

    def __str__(self) -> str:
        return "".join(self.simbolos)


def _aplicar_substituicoes(texto: str, substituicoes: dict[str, str]) -> str:
    if not substituicoes:
        return texto
    mapa = {nfd(k): nfd(v) for k, v in substituicoes.items()}
    padrao = re.compile("|".join(re.escape(k) for k in sorted(mapa, key=len, reverse=True)))
    return padrao.sub(lambda m: mapa[m.group(0)], texto)


@dataclass
class _Tokens:
    brutos: list[str] = field(default_factory=list)
    fronteiras: set[int] = field(default_factory=set)
    tonicas: set[int] = field(default_factory=set)
    desconhecidos: list[str] = field(default_factory=list)


def _tokenizar(texto: str, inv: Inventario) -> _Tokens:
    """Divide o texto (NFD, já substituído) em segmentos brutos e marcas de sílaba."""
    norm = inv.normalizacao
    tonicas_chars = {nfd(c) for c in norm.tonica}
    separadores = {nfd(c) for c in norm.separadores_silaba}
    ignorar = {nfd(c) for c in norm.ignorar}
    t = _Tokens()
    i = 0
    while i < len(texto):
        c = texto[i]
        i += 1
        if c in tonicas_chars:
            t.fronteiras.add(len(t.brutos))
            t.tonicas.add(len(t.brutos))
        elif c in separadores:
            t.fronteiras.add(len(t.brutos))
        elif c in ignorar or c.isspace():
            continue
        elif unicodedata.combining(c):
            if t.brutos:
                t.brutos[-1] += c
            else:
                t.desconhecidos.append(nfc(c))
        else:
            multiplo = next((m for m in inv.simbolos_multiplos if texto.startswith(m, i - 1)), c)
            t.brutos.append(multiplo)
            i += len(multiplo) - 1
    return t


def segmentar(transcricao: str, inventario: Inventario | None = None) -> TranscricaoSegmentada:
    """Normaliza a transcrição e divide em segmentos do inventário.

    Aceita forma composta ou decomposta (NFC/NFD), marcas de tonicidade (ˈ ou ') e
    separador de sílaba ("."). Lança SimboloDesconhecidoError com os símbolos fora do inventário.
    """
    inv = inventario or carregar_inventario()
    texto = _aplicar_substituicoes(nfd(transcricao.strip()), inv.normalizacao.substituicoes)
    tokens = _tokenizar(texto, inv)

    segmentos: list[Segmento] = []
    for bruto in tokens.brutos:
        simbolo = nfc(bruto)
        tipo = inv.tipo(simbolo)
        if tipo is None:
            tokens.desconhecidos.append(simbolo)
        else:
            segmentos.append(Segmento(simbolo, tipo))

    if tokens.desconhecidos:
        raise SimboloDesconhecidoError(transcricao, sorted(set(tokens.desconhecidos)))
    if not segmentos:
        raise TranscricaoVaziaError(f"Transcrição vazia: {transcricao!r}")

    segmentos = _aplicar_contextuais(segmentos, inv)
    n = len(segmentos)
    return TranscricaoSegmentada(
        transcricao,
        tuple(segmentos),
        frozenset(f for f in tokens.fronteiras if 0 < f < n),
        frozenset(t for t in tokens.tonicas if t < n),
    )


def _aplicar_contextuais(segmentos: list[Segmento], inv: Inventario) -> list[Segmento]:
    resultado = list(segmentos)
    for regra in inv.normalizacao.contextuais:
        de, para = nfc(regra.de), nfc(regra.para)
        antes = {nfc(s) for s in regra.antes_de}
        tipo_para = inv.tipo(para)
        if tipo_para is None:
            continue
        for idx, seg in enumerate(resultado[:-1]):
            if seg.simbolo == de and resultado[idx + 1].simbolo in antes:
                resultado[idx] = Segmento(para, tipo_para)
    return resultado
