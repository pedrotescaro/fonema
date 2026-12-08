import unicodedata

import pytest

from analise.fonologia.alinhamento import alinhar
from analise.fonologia.segmentacao import SimboloDesconhecidoError, segmentar
from analise.fonologia.silabas import silabificar
from analise.fonologia.tracos import distancia_padrao


@pytest.mark.parametrize(
    ("entrada", "simbolos"),
    [
        ("ˈka.Ro", ["k", "a", "R", "o"]),
        ("ˈkaʁu", ["k", "a", "R", "u"]),
        ("ˈkaxu", ["k", "a", "R", "u"]),
        ("ˈkahu", ["k", "a", "R", "u"]),
        ("pa'yaso", ["p", "a", "j", "a", "s", "o"]),
        ("ˈɡato", ["g", "a", "t", "o"]),
        ("ˈt͡ʃa", ["tʃ", "a"]),
        ("ˈtʃa", ["tʃ", "a"]),
        ("ˈtʃia", ["t", "i", "a"]),
        ("ˈpɐ̃w̃", ["p", "ɐ̃", "w̃"]),
        ("/ˈkaːRo/", ["k", "a", "R", "o"]),
    ],
)
def test_normalizacao(entrada: str, simbolos: list[str]) -> None:
    assert segmentar(entrada).simbolos == simbolos


def test_forma_composta_e_decomposta_sao_iguais() -> None:
    composta = unicodedata.normalize("NFC", "ãˈʒo")
    decomposta = unicodedata.normalize("NFD", "ãˈʒo")
    assert composta != decomposta
    assert segmentar(composta).simbolos == segmentar(decomposta).simbolos == ["ã", "ʒ", "o"]


def test_simbolo_desconhecido() -> None:
    with pytest.raises(SimboloDesconhecidoError) as erro:
        segmentar("ˈkaQo")
    assert erro.value.simbolos == ["Q"]


@pytest.mark.parametrize(
    ("entrada", "silabada"),
    [
        ("ˈkaRo", "ˈka.Ro"),
        ("ˈpɾato", "ˈpɾa.to"),
        ("ˈpejʃe", "ˈpej.ʃe"),
        ("ˈpɔɾta", "ˈpɔɾ.ta"),
        ("paˈʎaso", "pa.ˈʎa.so"),
        ("teleˈfɔne", "te.le.ˈfɔ.ne"),
        ("ˈagwa", "ˈa.gwa"),
        ("ˈkɾus", "ˈkɾus"),
        ("ˈli.vɾo", "ˈli.vɾo"),
    ],
)
def test_silabificacao(entrada: str, silabada: str) -> None:
    assert silabificar(segmentar(entrada)).silabada() == silabada


def test_posicoes() -> None:
    p = silabificar(segmentar("ˈpɔɾ.ta"))
    assert [i.posicao for i in p.info] == [
        "onset_inicial",
        None,
        "coda_medial",
        "onset_medial",
        None,
    ]

    p = silabificar(segmentar("ˈfloɾ"))
    assert [(i.posicao, i.em_encontro) for i in p.info] == [
        ("onset_inicial", True),
        ("onset_inicial", True),
        (None, False),
        ("coda_final", False),
    ]


def test_distancia_de_tracos() -> None:
    d = distancia_padrao()
    assert d("k", "k") == 0
    assert d("k", "t") == d("t", "k")
    assert d("k", "g") < d("k", "s") < d("k", "a")
    assert 0 < d("R", "ɾ") < 1  # R usa o equivalente IPA do panphon


def test_alinhamento_omite_silaba_inteira() -> None:
    e = silabificar(segmentar("te.le.ˈfɔ.ne"))
    p = silabificar(segmentar("teˈfɔne"))
    omitidos = [par.esperado for par in alinhar(e, p) if par.tipo == "omissao"]
    assert [e.segmentos[i].simbolo for i in omitidos if i is not None] == ["l", "e"]
    assert omitidos == [2, 3]
