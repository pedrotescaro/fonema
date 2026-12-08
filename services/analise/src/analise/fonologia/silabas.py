"""Silabificação de transcrições do PB e posição silábica de cada segmento."""

from __future__ import annotations

from dataclasses import dataclass
from itertools import pairwise
from typing import Literal

from analise.fonologia.segmentacao import Segmento, TranscricaoSegmentada

PosicaoSilabica = Literal["onset_inicial", "onset_medial", "coda_medial", "coda_final"]

#: Primeiro elemento possível de um onset complexo (obstruinte).
OBSTRUINTES_ENCONTRO = frozenset({"p", "b", "t", "d", "k", "g", "f", "v"})
#: Segundo elemento de onset complexo: líquidas l e ɾ, ou w depois de velar (água, quatro).
SEGUNDO_ELEMENTO = frozenset({"l", "ɾ"})
VELARES_COM_W = frozenset({"k", "g"})


@dataclass(frozen=True)
class Silaba:
    inicio: int
    fim: int  # exclusivo
    nucleo: int | None  # índice do segmento vocálico
    tonica: bool


@dataclass(frozen=True)
class InfoSegmento:
    """Posição de um segmento na palavra."""

    silaba: int
    posicao: PosicaoSilabica | None  # None para o núcleo vocálico
    em_encontro: bool  # elemento de onset complexo


@dataclass(frozen=True)
class PalavraSilabificada:
    transcricao: TranscricaoSegmentada
    silabas: tuple[Silaba, ...]
    info: tuple[InfoSegmento, ...]

    @property
    def segmentos(self) -> tuple[Segmento, ...]:
        return self.transcricao.segmentos

    def texto_silaba(self, indice: int) -> str:
        s = self.silabas[indice]
        return "".join(seg.simbolo for seg in self.segmentos[s.inicio : s.fim])

    def silabada(self) -> str:
        """Ex.: "ˈka.Ro"."""
        partes = [
            ("ˈ" if s.tonica else "") + self.texto_silaba(i) for i, s in enumerate(self.silabas)
        ]
        return ".".join(partes)


def eh_onset_complexo(primeiro: str, segundo: str) -> bool:
    if primeiro in OBSTRUINTES_ENCONTRO and segundo in SEGUNDO_ELEMENTO:
        return True
    return primeiro in VELARES_COM_W and segundo == "w"


def _fronteiras_automaticas(segs: tuple[Segmento, ...]) -> list[int]:
    """Início de cada sílaba pela máxima atribuição ao onset válido."""
    nucleos = [i for i, s in enumerate(segs) if s.eh_vogal]
    if not nucleos:
        return [0]
    inicios = [0]
    for anterior, seguinte in pairwise(nucleos):
        meio = list(range(anterior + 1, seguinte))  # consoantes/semivogais entre vogais
        if not meio:
            inicios.append(seguinte)  # hiato
        elif len(meio) >= 2 and eh_onset_complexo(segs[meio[-2]].simbolo, segs[meio[-1]].simbolo):
            inicios.append(meio[-2])
        else:
            inicios.append(meio[-1])
    return inicios


def silabificar(transcricao: TranscricaoSegmentada) -> PalavraSilabificada:
    """Usa as fronteiras marcadas na transcrição ("." e "ˈ"); sem elas, silabifica pelas regras.

    Se as marcas não deixarem exatamente uma vogal por sílaba, as regras automáticas prevalecem.
    """
    segs = transcricao.segmentos
    marcadas = sorted({0, *transcricao.fronteiras})
    inicios = marcadas if _uma_vogal_por_silaba(segs, marcadas) else _fronteiras_automaticas(segs)

    silabas: list[Silaba] = []
    for n, inicio in enumerate(inicios):
        fim = inicios[n + 1] if n + 1 < len(inicios) else len(segs)
        nucleo = next((i for i in range(inicio, fim) if segs[i].eh_vogal), None)
        tonica = any(inicio <= t < fim for t in transcricao.tonicas)
        silabas.append(Silaba(inicio, fim, nucleo, tonica))

    if len(silabas) == 1 and not transcricao.tonicas:
        silabas[0] = Silaba(silabas[0].inicio, silabas[0].fim, silabas[0].nucleo, True)

    info: list[InfoSegmento] = []
    ultima = len(silabas) - 1
    for idx_silaba, s in enumerate(silabas):
        nucleo = s.nucleo if s.nucleo is not None else s.fim
        onset = list(range(s.inicio, min(nucleo, s.fim)))
        for i in range(s.inicio, s.fim):
            if i == s.nucleo:
                info.append(InfoSegmento(idx_silaba, None, False))
            elif i < nucleo:
                posicao: PosicaoSilabica = "onset_inicial" if idx_silaba == 0 else "onset_medial"
                info.append(InfoSegmento(idx_silaba, posicao, len(onset) >= 2))
            else:
                posicao = "coda_final" if idx_silaba == ultima else "coda_medial"
                info.append(InfoSegmento(idx_silaba, posicao, False))

    return PalavraSilabificada(transcricao, tuple(silabas), tuple(info))


def _uma_vogal_por_silaba(segs: tuple[Segmento, ...], inicios: list[int]) -> bool:
    if len(inicios) < 2:
        return False
    for n, inicio in enumerate(inicios):
        fim = inicios[n + 1] if n + 1 < len(inicios) else len(segs)
        if sum(1 for s in segs[inicio:fim] if s.eh_vogal) != 1:
            return False
    return True
