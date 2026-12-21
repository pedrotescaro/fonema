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


EXPORTADOS = {
    ("activity", PACOTE + ".MainActivity"): ("fonema", None),
    ("activity", "com.google.firebase.auth.internal.GenericIdpActivity"): ("genericidp", None),
    ("activity", "com.google.firebase.auth.internal.RecaptchaActivity"): ("recaptcha", None),
    ("service", "com.google.android.gms.auth.api.signin.RevocationBoundService"): (
        None, "com.google.android.gms.auth.api.signin.permission.REVOCATION_NOTIFICATION"
    ),
    ("receiver", "androidx.profileinstaller.ProfileInstallReceiver"): (None, "android.permission.DUMP"),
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
    encontrados = set()
    for componente in app:
        if componente.get(ANDROID + "exported") == "true":
            nome = componente.get(ANDROID + "name")
            chave = componente.tag, nome
            encontrados.add(chave)
            print("Exportado:", *chave)
            if chave not in EXPORTADOS:
                erros.append(f"Componente exportado sem aprovação: {nome}")
                continue
            esquema, permissao = EXPORTADOS[chave]
            esquemas = {d.get(ANDROID + "scheme") for d in componente.findall("intent-filter/data")}
            if esquemas != ({esquema} if esquema else set()):
                erros.append(f"Esquema inesperado: {nome}")
            if componente.get(ANDROID + "permission") != permissao:
                erros.append(f"Proteção alterada: {nome}")
            # O bundletool imprime o valor numérico de SCREEN_ORIENTATION_PORTRAIT.
            if nome == PACOTE + ".MainActivity" and componente.get(
                ANDROID + "screenOrientation"
            ) not in ("portrait", "1"):
                erros.append("Orientação da tela inicial diferente de retrato.")
            for dado in componente.findall("intent-filter/data"):
                print("  Esquema:", dado.get(ANDROID + "scheme"))
    if ("activity", PACOTE + ".MainActivity") not in encontrados:
        erros.append("Atividade principal ausente.")
    print("Permissões:", *sorted(permissoes), sep="\n  ")
    if erros:
        raise SystemExit("\n".join(erros))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifesto", help="AndroidManifest.xml de produção")
    verificar(ElementTree.parse(parser.parse_args().manifesto).getroot())
