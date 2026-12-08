"""Demais processos, possibilidades e consistência das regras."""

import re
from pathlib import Path

import pytest

from analise.fonologia.analise import analisar_transcricao
from analise.fonologia.regras import ConjuntoRegras, carregar_regras
from analise.processos import CODIGOS_PROCESSOS


def processos(esperada: str, produzida: str) -> list[str]:
    return [o.processo_codigo for o in analisar_transcricao(esperada, produzida).ocorrencias]


@pytest.mark.parametrize(
    ("esperada", "produzida", "esperado"),
    [
        ("te.le.ˈfɔ.ne", "teˈfɔne", ["reducao_silaba"]),
        ("te.le.ˈfɔ.ne", "ˈfɔne", ["reducao_silaba", "reducao_silaba"]),
        ("sa.ˈpa.to", "paˈpato", ["harmonia_consonantal", "plosivacao_fricativas"]),
        ("ˈta.tu", "ˈkatu", ["posteriorizacao_velar"]),
        ("ˈsa.po", "ˈʃapo", ["posteriorizacao_palatal"]),
        ("ˈga.to", "ˈdato", ["frontalizacao_velares"]),
        ("ˈka.Ro", "ˈkalo", ["simplificacao_liquida"]),
        ("ˈbɔ.la", "ˈbɔa", ["simplificacao_liquida"]),
        ("ˈpɾa.to", "ˈplato", ["simplificacao_liquida"]),
        ("ˈpɾa.to", "paˈɾato", ["simplificacao_encontro_consonantal"]),
        ("ˈfloɾ", "ˈfo", ["simplificacao_encontro_consonantal", "simplificacao_consoante_final"]),
        ("ˈpɔɾ.ta", "ˈpɔta", ["simplificacao_consoante_final"]),
        ("ˈkɾus", "ˈkɾu", ["simplificacao_consoante_final"]),
        ("ˈpa.to", "ˈbato", ["sonorizacao_plosivas"]),
        ("ˈfa.ka", "ˈvaka", ["sonorizacao_fricativas"]),
        ("ˈde.do", "ˈteto", ["ensurdecimento_plosivas", "ensurdecimento_plosivas"]),
        ("ˈva.ka", "ˈfaka", ["ensurdecimento_fricativas"]),
        ("ˈka.za", "ˈgaza", ["sonorizacao_plosivas"]),
        ("ʒa.ka.ˈɾɛ", "dakaˈlɛ", ["plosivacao_fricativas", "simplificacao_liquida"]),
        ("ˈsa.po", "ˈlapo", ["outros"]),
        ("ˈsa.po", "ˈsapos", ["outros"]),
    ],
)
def test_processos(esperada: str, produzida: str, esperado: list[str]) -> None:
    assert processos(esperada, produzida) == esperado


def test_diferenca_que_combina_dois_processos() -> None:
    """k > d: frontalização de velares e sonorização de plosivas na mesma posição."""
    assert processos("ˈka.za", "ˈdaza") == ["frontalizacao_velares", "sonorizacao_plosivas"]


@pytest.mark.parametrize(
    ("esperada", "produzida"),
    [
        ("ˈka.Ro", "ˈkaRu"),  # vogal átona final reduzida
        ("ˈpej.ʃe", "ˈpeʃe"),  # monotongação
        ("ˈka.Ro", "ˈkaʁʊ"),  # IPA fonético normalizado
        ("ˈti.a", "ˈtʃia"),  # palatalização alofônica
    ],
)
def test_diferencas_vocalicas_e_alofonicas_sao_ignoradas(esperada: str, produzida: str) -> None:
    assert processos(esperada, produzida) == []


def test_reducao_de_silaba_informa_a_silaba() -> None:
    [o] = analisar_transcricao("te.le.ˈfɔ.ne", "teˈfɔne").ocorrencias
    assert (o.posicao, o.fonema_esperado, o.fonema_produzido) == (None, "le", None)


def test_epentese_usa_posicao_do_encontro() -> None:
    [o] = analisar_transcricao("ˈpɾa.to", "paˈɾato").ocorrencias
    assert (o.posicao, o.fonema_esperado, o.fonema_produzido) == ("onset_inicial", None, "a")


def test_possibilidades() -> None:
    p = analisar_transcricao("ˈkɾus", "ˈkus").possibilidades
    assert p["frontalizacao_velares"] == 1
    assert p["simplificacao_encontro_consonantal"] == 1
    assert p["simplificacao_consoante_final"] == 1
    assert p["reducao_silaba"] == 0  # monossílabo
    assert p["simplificacao_liquida"] == 1
    assert "outros" not in p

    p = analisar_transcricao("te.le.ˈfɔ.ne", "te.le.ˈfɔ.ne").possibilidades
    assert p["reducao_silaba"] == 4


def test_regras_usam_apenas_processos_conhecidos() -> None:
    regras = carregar_regras()
    assert {r.processo for r in regras.regras} <= set(CODIGOS_PROCESSOS)


def test_codigos_iguais_aos_do_pacote_shared() -> None:
    """Os códigos em Python batem com packages/shared/src/processos.ts."""
    raiz = Path(__file__).resolve().parents[3]
    ts = (raiz / "packages" / "shared" / "src" / "processos.ts").read_text(encoding="utf-8")
    bloco = ts.split("CODIGOS_PROCESSOS = [", 1)[1].split("]", 1)[0]
    assert tuple(re.findall(r"'([a-z_]+)'", bloco)) == CODIGOS_PROCESSOS


def test_regras_com_classe_inexistente_sao_rejeitadas() -> None:
    with pytest.raises(ValueError, match="Classes não definidas"):
        ConjuntoRegras.model_validate(
            {
                "versao": "x",
                "classes": {},
                "regras": [
                    {"processo": "outros", "quando": {"tipo": "substituicao", "esperado": ["nada"]}}
                ],
            }
        )
