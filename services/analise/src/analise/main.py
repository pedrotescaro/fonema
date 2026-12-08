"""API do serviço de análise (FastAPI)."""

from __future__ import annotations

import logging
import time
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import Depends, FastAPI, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from analise.auth import Usuario, iniciar_firebase, profissional_autenticado
from analise.config import obter_configuracao
from analise.fonologia.analise import TranscricaoInvalidaError, analisar_transcricao
from analise.fonologia.inventario import carregar_inventario
from analise.fonologia.regras import carregar_regras
from analise.fonologia.tracos import distancia_padrao
from analise.modelos import (
    EntradaAnaliseTranscricao,
    ErroSimbolos,
    SaidaAnaliseTranscricao,
    Saude,
)

log = logging.getLogger("analise")


@asynccontextmanager
async def ciclo_de_vida(_app: FastAPI) -> AsyncIterator[None]:
    config = obter_configuracao()
    logging.basicConfig(level=config.nivel_log, format="%(levelname)s %(name)s %(message)s")
    iniciar_firebase(config)
    # Carrega regras, inventário e tabela de traços na inicialização (falha cedo se inválidos).
    carregar_regras()
    carregar_inventario()
    distancia_padrao()
    yield


app = FastAPI(
    title="Análise fonológica",
    version="0.1.0",
    description="Alinhamento e identificação de processos fonológicos (apoio ao fonoaudiólogo).",
    lifespan=ciclo_de_vida,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=obter_configuracao().cors_origens,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type", "X-Firebase-AppCheck"],
)


@app.middleware("http")
async def registrar_requisicao(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    """Log sem dados pessoais: só método, rota, status e duração."""
    inicio = time.perf_counter()
    resposta = await call_next(request)
    duracao_ms = (time.perf_counter() - inicio) * 1000
    log.info("%s %s %d %.1fms", request.method, request.url.path, resposta.status_code, duracao_ms)
    return resposta


@app.get("/health", response_model=Saude, response_model_by_alias=True)
def saude() -> Saude:
    return Saude(
        versao_regras=carregar_regras().versao, versao_inventario=carregar_inventario().versao
    )


@app.post(
    "/analisar-transcricao",
    response_model=SaidaAnaliseTranscricao,
    response_model_by_alias=True,
    responses={422: {"model": ErroSimbolos}},
)
def analisar(
    entrada: EntradaAnaliseTranscricao,
    _usuario: Annotated[Usuario, Depends(profissional_autenticado)],
) -> SaidaAnaliseTranscricao | JSONResponse:
    try:
        resultado = analisar_transcricao(entrada.esperada, entrada.produzida)
    except TranscricaoInvalidaError as erro:
        corpo = ErroSimbolos(mensagem=str(erro), campo=erro.campo, simbolos=erro.simbolos)
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            content=corpo.model_dump(by_alias=True),
        )
    return SaidaAnaliseTranscricao.de_resultado(resultado)
