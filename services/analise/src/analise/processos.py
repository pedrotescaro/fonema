"""Códigos dos processos fonológicos (espelho de packages/shared/src/processos.ts)."""

from typing import Literal, get_args

CodigoProcesso = Literal[
    "reducao_silaba",
    "harmonia_consonantal",
    "plosivacao_fricativas",
    "posteriorizacao_velar",
    "posteriorizacao_palatal",
    "frontalizacao_velares",
    "frontalizacao_palatal",
    "simplificacao_liquida",
    "simplificacao_encontro_consonantal",
    "simplificacao_consoante_final",
    "sonorizacao_plosivas",
    "sonorizacao_fricativas",
    "ensurdecimento_plosivas",
    "ensurdecimento_fricativas",
    "outros",
]

CODIGOS_PROCESSOS: tuple[CodigoProcesso, ...] = get_args(CodigoProcesso)
