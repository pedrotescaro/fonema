# Fonema · tablet Android

Aplicação do teste em React Native e Expo para Android em modo retrato. Na área
profissional é possível cadastrar pacientes, registrar consentimento, baixar as
figuras e gravar um WAV PCM de 16 kHz por palavra. Uma aplicação iniciada pode
ser retomada offline. Ao finalizar, a fila local sincroniza com o Firebase e
libera a revisão no painel.

Na versão 0.4, o cadastro com Google ou e-mail cria o perfil profissional no
primeiro acesso. O app permite cadastrar pacientes e registrar consentimento.
No APK 0.5, o catálogo de exemplo oferece 30 figuras. A quantidade é escolhida
antes de cada aplicação, e a gravação pode ser conferida na própria figura
antes de avançar. O app grava offline e sincroniza as respostas ao reconectar.
Em **Avaliações e gravações**, o profissional ouve cada áudio, digita a
transcrição IPA, salva a revisão e compartilha um registro textual da avaliação.

No projeto Spark, as figuras são lidas da coleção `figuras` e os WAV são
divididos em blocos privados em
`avaliacoes/{avaliacaoId}/audios/{itemId}/blocos/{indice}`.
Cada bloco tem até 500.000 caracteres base64, com até três blocos por palavra.
O dono da avaliação é validado nas regras de leitura e escrita. A fila só
descarta o arquivo local após confirmar o envio de todas as respostas.
A interpretação e a transcrição nesta versão são feitas pelo profissional.

O ícone padrão e as camadas adaptativa e monocromática do Android usam o
monograma de Fonema. A configuração da tela de abertura também usa esse símbolo.

Com Node 24, JDK 21 e o Android SDK configurados, execute na raiz do monorepo:

```powershell
pnpm --filter @fono/tablet prebuild:android
Set-Location apps/tablet/android
.\gradlew.bat :app:assembleRelease '-PreactNativeArchitectures=arm64-v8a,x86_64'
```

O APK de prévia, compilado com assinatura de teste padrão do projeto Expo, fica
em `app/build/outputs/apk/release/app-release.apk`.

No Windows, use uma cópia nova do monorepo em um caminho curto para a
compilação nativa. Nessa cópia, instale com `pnpm install --node-linker=hoisted`
para evitar caminhos longos no Ninja.

O APK local usa `demo-fono` e acessa os emuladores em `10.0.2.2` no Android
Emulator. Para um dispositivo físico via USB, configure
`EXPO_PUBLIC_FIREBASE_EMULATOR_HOST=127.0.0.1` antes de compilar e use
`adb reverse tcp:9099 tcp:9099`, `adb reverse tcp:8080 tcp:8080` e
`adb reverse tcp:9199 tcp:9199`. Os emuladores e o seed precisam estar ativos.

Os perfis EAS `development` e `preview` geram APK, e `production` gera AAB.

## Build conectado ao Firebase

O app Android `br.com.fonema.app` foi registrado no projeto
[`fonema-16471`](https://console.firebase.google.com/project/fonema-16471/overview),
com os provedores Google e e-mail/senha. Registre as impressões SHA-1 e SHA-256 do
certificado que vai assinar o APK instalado. Para distribuição pela Play Store,
registre também as impressões do certificado do Play App Signing.

Após configurar o provedor e as impressões, baixe `google-services.json` nos
ajustes do app Android e salve-o em `apps/tablet/google-services.json` ou aponte
`FONEMA_GOOGLE_SERVICES_JSON` para esse arquivo. O Expo lê dele o ID OAuth do
cliente web. Use `EXPO_PUBLIC_FIREBASE_EMULATOR=false` tanto no prebuild quanto
no empacotamento da versão conectada.

Em um build assinado fora do EAS, use o mesmo certificado cadastrado no projeto
Firebase. As builds locais de demonstração podem continuar usando a assinatura
de teste. No plano Spark, o app cria o perfil profissional após o login e envia
as gravações da fila local para o Firestore quando a conexão volta. O usuário
pode ouvir o áudio assim que gravar e pelo histórico após a sincronização. O
catálogo publicado contém 30 figuras, e a quantidade é escolhida antes de cada
aplicação.
