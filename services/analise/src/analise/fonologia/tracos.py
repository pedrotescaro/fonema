"""Distância entre segmentos pelos traços fonéticos do panphon.

Lê diretamente a tabela de traços (ipa_all.csv) e os pesos (feature_weights.csv) distribuídos
com o panphon, com encoding UTF-8 explícito. O FeatureTable do panphon abre esses arquivos com
o encoding do sistema, o que falha no Windows (cp1252); os dados e os pesos são os mesmos.
"""

from __future__ import annotations

import csv
from functools import cache
from importlib.resources import files

from analise.fonologia.inventario import Inventario, carregar_inventario, nfd

_VALOR = {"+": 1, "-": -1, "0": 0}


@cache
def _tabela_panphon() -> tuple[list[str], dict[str, tuple[int, ...]], tuple[float, ...]]:
    dados = files("panphon").joinpath("data")
    with dados.joinpath("ipa_all.csv").open(encoding="utf-8") as f:
        linhas = list(csv.reader(f))
    nomes = linhas[0][1:]
    tabela = {nfd(lin[0]): tuple(_VALOR[v] for v in lin[1:]) for lin in linhas[1:] if lin}

    with dados.joinpath("feature_weights.csv").open(encoding="utf-8") as f:
        cabecalho, valores = list(csv.reader(f))[:2]
    peso_por_nome = dict(zip(cabecalho, (float(v) for v in valores), strict=True))
    pesos = tuple(peso_por_nome.get(n, 0.0) for n in nomes)
    return nomes, tabela, pesos


class SegmentoSemTracosError(KeyError):
    pass


class DistanciaTracos:
    """Distância ponderada de traços, normalizada em [0, 1]."""

    def __init__(self, inventario: Inventario | None = None) -> None:
        self._inv = inventario or carregar_inventario()
        _, self._tabela, self._pesos = _tabela_panphon()
        self._total = 2 * sum(self._pesos)
        self._cache: dict[tuple[str, str], float] = {}

    def vetor(self, simbolo: str) -> tuple[int, ...]:
        ipa = self._inv.equivalentes_panphon.get(simbolo, simbolo)
        try:
            return self._tabela[nfd(ipa)]
        except KeyError as erro:
            raise SegmentoSemTracosError(simbolo) from erro

    def __call__(self, a: str, b: str) -> float:
        if a == b:
            return 0.0
        chave = (a, b) if a < b else (b, a)
        if chave not in self._cache:
            va, vb = self.vetor(a), self.vetor(b)
            soma = sum(p * abs(x - y) for p, x, y in zip(self._pesos, va, vb, strict=True))
            self._cache[chave] = soma / self._total
        return self._cache[chave]


@cache
def distancia_padrao() -> DistanciaTracos:
    return DistanciaTracos()
