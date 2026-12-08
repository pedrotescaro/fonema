from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from analise import auth
from analise.main import app


@pytest.fixture
def cliente(monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    monkeypatch.setattr(auth, "iniciar_firebase", lambda _config: None)
    monkeypatch.setattr("analise.main.iniciar_firebase", lambda _config: None)

    tokens: dict[str, dict[str, Any]] = {
        "token-fono": {"uid": "fono1", "role": "profissional"},
        "token-admin": {"uid": "admin1", "role": "admin"},
        "token-sem-papel": {"uid": "novato"},
    }

    def verificar(token: str) -> dict[str, Any]:
        if token not in tokens:
            raise ValueError("token inválido")
        return tokens[token]

    monkeypatch.setattr(auth, "_verificar_token", verificar)
    with TestClient(app) as c:
        yield c


def cabecalho(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


CARRO = {"esperada": "ˈka.Ro", "produzida": "ˈtaRo"}


def test_health(cliente: TestClient) -> None:
    r = cliente.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"
    assert r.json()["versaoRegras"] == "1.0.0"


def test_exige_token(cliente: TestClient) -> None:
    assert cliente.post("/analisar-transcricao", json=CARRO).status_code == 401
    r = cliente.post("/analisar-transcricao", json=CARRO, headers=cabecalho("falso"))
    assert r.status_code == 401


def test_exige_papel_de_profissional(cliente: TestClient) -> None:
    r = cliente.post("/analisar-transcricao", json=CARRO, headers=cabecalho("token-sem-papel"))
    assert r.status_code == 403


def test_analisa_transcricao(cliente: TestClient) -> None:
    r = cliente.post("/analisar-transcricao", json=CARRO, headers=cabecalho("token-fono"))
    assert r.status_code == 200
    corpo = r.json()
    assert corpo["ocorrencias"] == [
        {
            "processoCodigo": "frontalizacao_velares",
            "posicao": "onset_inicial",
            "fonemaEsperado": "k",
            "fonemaProduzido": "t",
            "origem": "sistema",
        }
    ]
    assert corpo["esperada"]["normalizada"] == "ˈka.Ro"
    assert corpo["produzida"]["normalizada"] == "ˈta.Ro"
    assert corpo["alinhamento"][0] == {
        "esperado": "k",
        "produzido": "t",
        "tipo": "substituicao",
        "posicao": "onset_inicial",
        "processos": ["frontalizacao_velares"],
    }
    assert corpo["possibilidades"]["frontalizacao_velares"] == 1
    assert corpo["esperada"]["segmentos"][0]["emEncontro"] is False


def test_admin_tambem_pode_analisar(cliente: TestClient) -> None:
    r = cliente.post("/analisar-transcricao", json=CARRO, headers=cabecalho("token-admin"))
    assert r.status_code == 200


def test_simbolo_desconhecido_indica_o_campo(cliente: TestClient) -> None:
    r = cliente.post(
        "/analisar-transcricao",
        json={"esperada": "ˈka.Ro", "produzida": "ˈkaQo"},
        headers=cabecalho("token-fono"),
    )
    assert r.status_code == 422
    assert r.json()["campo"] == "produzida"
    assert r.json()["simbolos"] == ["Q"]


def test_valida_tamanho(cliente: TestClient) -> None:
    r = cliente.post(
        "/analisar-transcricao",
        json={"esperada": "", "produzida": "a"},
        headers=cabecalho("token-fono"),
    )
    assert r.status_code == 422
