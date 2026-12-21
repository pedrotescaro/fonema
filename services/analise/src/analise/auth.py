"""Autenticação: Firebase ID token de um profissional (custom claim "role")."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Annotated, Any

import firebase_admin
from fastapi import Depends, Header, HTTPException, status
from firebase_admin import auth as firebase_auth

from analise.config import Configuracao, obter_configuracao

log = logging.getLogger(__name__)


@dataclass(frozen=True)
class Usuario:
    uid: str
    role: str


def iniciar_firebase(config: Configuracao) -> None:
    """Inicia o Admin SDK uma vez. Usa as credenciais padrão do ambiente (conta de serviço do
    Cloud Run); com FIREBASE_AUTH_EMULATOR_HOST definido, valida tokens do emulador."""
    if not firebase_admin._apps:
        firebase_admin.initialize_app(options={"projectId": config.projeto})


def _verificar_token(token: str) -> dict[str, Any]:
    resultado: dict[str, Any] = firebase_auth.verify_id_token(token, check_revoked=True)
    return resultado


def profissional_autenticado(
    config: Annotated[Configuracao, Depends(obter_configuracao)],
    authorization: Annotated[str | None, Header()] = None,
) -> Usuario:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Envie o Firebase ID token no cabeçalho Authorization: Bearer <token>.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    token = authorization[7:].strip()
    try:
        claims = _verificar_token(token)
    except (
        ValueError,
        firebase_auth.InvalidIdTokenError,
        firebase_auth.ExpiredIdTokenError,
        firebase_auth.UserDisabledError,
    ) as erro:
        log.info("token rejeitado: %s", type(erro).__name__)
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Token inválido ou expirado.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from erro

    role = claims.get("role")
    if role not in config.papeis_permitidos:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Acesso restrito a profissionais.")
    return Usuario(uid=str(claims["uid"]), role=str(role))
