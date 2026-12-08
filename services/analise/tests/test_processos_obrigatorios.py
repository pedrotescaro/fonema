"""Casos obrigatórios da especificação: cada par deve gerar exatamente estes processos."""

import pytest

from analise.fonologia.analise import analisar_transcricao

CASOS = [
    # (palavra, esperada, produzida, [(processo, posição, esperado, produzido)])
    ("carro > tarro", "ˈka.Ro", "ˈta.Ro", [("frontalizacao_velares", "onset_inicial", "k", "t")]),
    ("sapo > tapo", "ˈsa.po", "ˈta.po", [("plosivacao_fricativas", "onset_inicial", "s", "t")]),
    (
        "prato > pato",
        "ˈpɾa.to",
        "ˈpa.to",
        [("simplificacao_encontro_consonantal", "onset_inicial", "ɾ", None)],
    ),
    ("chave > save", "ˈʃa.ve", "ˈsa.ve", [("frontalizacao_palatal", "onset_inicial", "ʃ", "s")]),
    (
        "palhaço > payaso",
        "pa.ˈʎa.so",
        "pa.ˈja.so",
        [("simplificacao_liquida", "onset_medial", "ʎ", "j")],
    ),
    (
        "cruz > cus",
        "ˈkɾus",
        "ˈkus",
        [("simplificacao_encontro_consonantal", "onset_inicial", "ɾ", None)],
    ),
    (
        "zebra > zeba",
        "ˈze.bɾa",
        "ˈze.ba",
        [("simplificacao_encontro_consonantal", "onset_medial", "ɾ", None)],
    ),
]


@pytest.mark.parametrize(
    ("nome", "esperada", "produzida", "esperado"), CASOS, ids=[c[0] for c in CASOS]
)
def test_processos_obrigatorios(
    nome: str, esperada: str, produzida: str, esperado: list[tuple[str, str, str, str | None]]
) -> None:
    resultado = analisar_transcricao(esperada, produzida)
    obtido = [
        (o.processo_codigo, o.posicao, o.fonema_esperado, o.fonema_produzido)
        for o in resultado.ocorrencias
    ]
    assert obtido == esperado, nome


@pytest.mark.parametrize(
    ("nome", "esperada", "produzida", "esperado"), CASOS, ids=[c[0] for c in CASOS]
)
def test_mesmo_resultado_sem_separar_silabas(
    nome: str, esperada: str, produzida: str, esperado: list[tuple[str, str, str, str | None]]
) -> None:
    """A produzida digitada sem pontos (como o fono costuma digitar) dá o mesmo resultado."""
    resultado = analisar_transcricao(esperada, produzida.replace(".", ""))
    assert [o.processo_codigo for o in resultado.ocorrencias] == [e[0] for e in esperado], nome


def test_producao_correta_nao_gera_ocorrencias() -> None:
    for esperada in ["ˈka.Ro", "ˈsa.po", "ˈpɾa.to", "ˈʃa.ve", "pa.ˈʎa.so", "ˈkɾus", "ˈze.bɾa"]:
        assert analisar_transcricao(esperada, esperada).ocorrencias == []
