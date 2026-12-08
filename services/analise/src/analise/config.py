"""Configuração por variáveis de ambiente (segredos nunca ficam no código)."""

from functools import cache
from typing import Annotated

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Configuracao(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="ANALISE_", extra="ignore")

    #: Projeto do Firebase/Google Cloud. No Cloud Run vem de GOOGLE_CLOUD_PROJECT.
    projeto: str = Field(default="demo-fono", validation_alias="GOOGLE_CLOUD_PROJECT")
    #: Origens do painel autorizadas a chamar a API pelo navegador, separadas por vírgula.
    cors_origens: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: ["http://localhost:5173", "http://127.0.0.1:5173"]
    )
    #: Papéis aceitos em /analisar-transcricao.
    papeis_permitidos: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: ["profissional", "admin"]
    )
    nivel_log: str = "INFO"

    @field_validator("cors_origens", "papeis_permitidos", mode="before")
    @classmethod
    def _separar_virgulas(cls, valor: object) -> object:
        if isinstance(valor, str):
            return [v.strip() for v in valor.split(",") if v.strip()]
        return valor


@cache
def obter_configuracao() -> Configuracao:
    return Configuracao()
