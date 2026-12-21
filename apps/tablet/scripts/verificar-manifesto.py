"""Valida o XML mesclado de release ou a saída de bundletool dump manifest."""

import argparse
from xml.etree import ElementTree

ANDROID = "{http://schemas.android.com/apk/res/android}"
PACOTE = "br.com.fonema.app"
PERMITIDAS = {
    "android.permission.INTERNET",
    "android.permission.RECORD_AUDIO",
    "android.permission.MODIFY_AUDIO_SETTINGS",
    "android.permission.ACCESS_NETWORK_STATE",
    "android.permission.ACCESS_WIFI_STATE",
    "android.permission.WAKE_LOCK",
    "android.permission.VIBRATE",
    "com.google.android.providers.gsf.permission.READ_GSERVICES",
    f"{PACOTE}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION",
}


def verificar(manifesto):
    if manifesto.get("package") != PACOTE:
        raise SystemExit("Pacote inesperado para o Fonema.")
    app = manifesto.find("application")
    if app is None:
        raise SystemExit("Manifesto sem application.")
    permissoes = {
        elemento.attrib[ANDROID + "name"]
        for elemento in manifesto
        if elemento.tag.startswith("uses-permission")
    }
    erros = []
    for nome in sorted(permissoes - PERMITIDAS):
        erros.append(f"Permissão sem aprovação: {nome}")
    for nome in ("android.permission.RECORD_AUDIO", "android.permission.INTERNET"):
        if nome not in permissoes:
            erros.append(f"Permissão necessária ausente: {nome}")
    for flag in ("allowBackup", "usesCleartextTraffic", "debuggable", "testOnly"):
        padrao = "false" if flag in ("debuggable", "testOnly") else None
        if app.get(ANDROID + flag, padrao) != "false":
            erros.append(f"Configuração insegura ou indefinida: {flag}")
    for componente in app:
        if componente.get(ANDROID + "exported") == "true":
            print("Exportado:", componente.tag, componente.get(ANDROID + "name"))
            for dado in componente.findall("intent-filter/data"):
                print("  Esquema:", dado.get(ANDROID + "scheme"))
    print("Permissões:", *sorted(permissoes), sep="\n  ")
    if erros:
        raise SystemExit("\n".join(erros))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifesto", help="AndroidManifest.xml de produção")
    verificar(ElementTree.parse(parser.parse_args().manifesto).getroot())
