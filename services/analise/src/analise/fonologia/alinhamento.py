"""Alinhamento Needleman-Wunsch entre transcrição esperada e produzida.

Custo de substituição = distância de traços (panphon) + penalidade quando as classes
(vogal, semivogal, consoante) diferem. Depois do alinhamento, sequências de omissões são
deslocadas, entre alinhamentos de mesmo custo, para coincidir com sílabas inteiras
(ex.: telefone > tefone omite "le", não "el").
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

from analise.fonologia.segmentacao import Segmento
from analise.fonologia.silabas import PalavraSilabificada
from analise.fonologia.tracos import DistanciaTracos, distancia_padrao

TipoPar = Literal["igual", "substituicao", "omissao", "acrescimo"]

CUSTO_LACUNA = 0.5
PENALIDADE_CLASSE = {
    frozenset({"vogal", "consoante"}): 1.5,
    frozenset({"vogal", "semivogal"}): 0.15,
    frozenset({"semivogal", "consoante"}): 0.2,
}


@dataclass(frozen=True)
class ParAlinhado:
    #: Índice do segmento na transcrição esperada (None em acréscimo).
    esperado: int | None
    #: Índice do segmento na transcrição produzida (None em omissão).
    produzido: int | None
    tipo: TipoPar


def custo_substituicao(a: Segmento, b: Segmento, distancia: DistanciaTracos) -> float:
    if a.simbolo == b.simbolo:
        return 0.0
    penalidade = 0.0 if a.tipo == b.tipo else PENALIDADE_CLASSE[frozenset({a.tipo, b.tipo})]
    return distancia(a.simbolo, b.simbolo) + penalidade


def alinhar(
    esperada: PalavraSilabificada,
    produzida: PalavraSilabificada,
    distancia: DistanciaTracos | None = None,
) -> list[ParAlinhado]:
    dist = distancia or distancia_padrao()
    e, p = esperada.segmentos, produzida.segmentos
    n, m = len(e), len(p)

    custo = [[0.0] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        custo[i][0] = i * CUSTO_LACUNA
    for j in range(1, m + 1):
        custo[0][j] = j * CUSTO_LACUNA
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            custo[i][j] = min(
                custo[i - 1][j - 1] + custo_substituicao(e[i - 1], p[j - 1], dist),
                custo[i - 1][j] + CUSTO_LACUNA,
                custo[i][j - 1] + CUSTO_LACUNA,
            )

    # Retrocesso: diagonal tem preferência em empates.
    pares: list[ParAlinhado] = []
    i, j = n, m
    eps = 1e-9
    while i > 0 or j > 0:
        if i > 0 and j > 0:
            c = custo_substituicao(e[i - 1], p[j - 1], dist)
            if abs(custo[i][j] - (custo[i - 1][j - 1] + c)) < eps:
                tipo: TipoPar = "igual" if e[i - 1].simbolo == p[j - 1].simbolo else "substituicao"
                pares.append(ParAlinhado(i - 1, j - 1, tipo))
                i, j = i - 1, j - 1
                continue
        if i > 0 and abs(custo[i][j] - (custo[i - 1][j] + CUSTO_LACUNA)) < eps:
            pares.append(ParAlinhado(i - 1, None, "omissao"))
            i -= 1
        else:
            pares.append(ParAlinhado(None, j - 1, "acrescimo"))
            j -= 1
    pares.reverse()
    return _ajustar_omissoes_a_silabas(pares, esperada)


def _ajustar_omissoes_a_silabas(
    pares: list[ParAlinhado], esperada: PalavraSilabificada
) -> list[ParAlinhado]:
    """Desloca blocos de omissões para a direita sobre segmentos idênticos (custo igual).

    Bloco omitido E[a..b] seguido de E[c] alinhado com P[y], com E[a] == E[c]: alinhar E[a] com
    P[y] e omitir E[a+1..b] e E[c] tem o mesmo custo. Entre as opções, fica a que cobre mais
    sílabas inteiras da palavra esperada.
    """
    simbolos = [s.simbolo for s in esperada.segmentos]
    k = 0
    while k < len(pares):
        if pares[k].tipo != "omissao":
            k += 1
            continue
        ini = k
        fim = k
        while fim + 1 < len(pares) and pares[fim + 1].tipo == "omissao":
            fim += 1

        candidatos: list[tuple[list[ParAlinhado], int]] = [(pares, 0)]
        atual, a, b = pares, ini, fim
        while b + 1 < len(atual) and atual[b + 1].tipo == "igual":
            primeiro, proximo = atual[a], atual[b + 1]
            if primeiro.esperado is None or proximo.esperado is None:
                break
            if simbolos[primeiro.esperado] != simbolos[proximo.esperado]:
                break
            atual = [
                *atual[:a],
                ParAlinhado(primeiro.esperado, proximo.produzido, "igual"),
                *atual[a + 1 : b + 1],
                ParAlinhado(proximo.esperado, None, "omissao"),
                *atual[b + 2 :],
            ]
            a, b = a + 1, b + 1
            candidatos.append((atual, a - ini))

        pares, deslocamento = max(candidatos, key=lambda c: _pontuar_silabas(c[0], esperada))
        k = fim + deslocamento + 1
    return pares


def _pontuar_silabas(pares: list[ParAlinhado], esperada: PalavraSilabificada) -> tuple[int, int]:
    """Mais sílabas inteiramente omitidas e omissões concentradas em menos sílabas."""
    omitidos = {p.esperado for p in pares if p.tipo == "omissao" and p.esperado is not None}
    inteiras = sum(
        1
        for s in esperada.silabas
        if s.fim > s.inicio and all(i in omitidos for i in range(s.inicio, s.fim))
    )
    tocadas = {esperada.info[i].silaba for i in omitidos}
    return inteiras, -len(tocadas)
