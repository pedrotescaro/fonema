"""Inventário de fonemas do PB e tabela de normalização, lidos de JSON versionado."""

from __future__ import annotations

import json
import unicodedata
from functools import cache, cached_property
from importlib.resources import files
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

TipoSegmento = Literal["consoante", "semivogal", "vogal"]


def nfc(texto: str) -> str:
    return unicodedata.normalize("NFC", texto)


def nfd(texto: str) -> str:
    return unicodedata.normalize("NFD", texto)


class _Modelo(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, frozen=True)


class RegraContextual(_Modelo):
    de: str
    para: str
    antes_de: list[str]
    motivo: str = ""


class Normalizacao(_Modelo):
    substituicoes: dict[str, str] = Field(default_factory=dict)
    ignorar: list[str] = Field(default_factory=list)
    tonica: list[str] = Field(default_factory=list)
    separadores_silaba: list[str] = Field(default_factory=list)
    contextuais: list[RegraContextual] = Field(default_factory=list)


class Inventario(_Modelo):
    versao: str
    descricao: str = ""
    consoantes: list[str]
    semivogais: list[str]
    vogais: list[str]
    equivalentes_panphon: dict[str, str] = Field(default_factory=dict)
    normalizacao: Normalizacao

    @cached_property
    def tipos_por_simbolo(self) -> dict[str, TipoSegmento]:
        tipos: dict[str, TipoSegmento] = {}
        for s in self.consoantes:
            tipos[nfc(s)] = "consoante"
        for s in self.semivogais:
            tipos[nfc(s)] = "semivogal"
        for s in self.vogais:
            tipos[nfc(s)] = "vogal"
        return tipos

    def tipo(self, simbolo: str) -> TipoSegmento | None:
        return self.tipos_por_simbolo.get(nfc(simbolo))

    @cached_property
    def simbolos_multiplos(self) -> list[str]:
        """Símbolos com mais de uma letra-base (ex.: "tʃ"), em NFD, do maior para o menor."""
        todos = [nfd(x) for x in (*self.consoantes, *self.semivogais, *self.vogais)]
        bases = [s for s in todos if sum(not unicodedata.combining(c) for c in s) > 1]
        return sorted(bases, key=len, reverse=True)


ARQUIVO_INVENTARIO = "inventario_pb.v1.json"


@cache
def carregar_inventario(arquivo: str = ARQUIVO_INVENTARIO) -> Inventario:
    texto = files("analise.dados").joinpath(arquivo).read_text(encoding="utf-8")
    return Inventario.model_validate(json.loads(texto))
