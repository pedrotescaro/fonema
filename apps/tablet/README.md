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

## Versão 0.6

- **Apresentação:** a marca fica integrada à superfície, sem faixa escura no topo.
  "Entrar na área profissional" é a ação principal e "Ver demonstração" é secundária.
  O layout usa uma coluna no celular e duas no tablet (a partir de 720 dp).
- **Área profissional:** quatro abas numa barra flutuante em cápsula, com um único
  indicador que desliza entre elas e respeita "Remover animações" do Android
  (`src/BarraAbas.tsx`). O cabeçalho mostra Online, Sem conexão, Sincronizando ou
  Envio pendente conforme a rede e a fila.
- **Início:** Nova avaliação, Retomar aplicação e Avaliações recentes.
- **Pacientes:** ficha com idade, data de nascimento, responsável, contato,
  consentimento (com os passos para regularizar quando pendente) e histórico.
  Ao cadastrar, a ficha do novo paciente abre direto. A aplicação continua com 1 a 30
  figuras, gravação offline e fila de envio. Com conexão, o app deixa as primeiras 30
  figuras de cada teste salvas no aparelho; sem conexão, só oferece as que já estão
  salvas e explica como prepará-las.
- **Avaliações:** paciente, data, progresso, gravações e estado (rascunho, envio
  pendente, em revisão, concluída) com ícone e texto. Cada avaliação lista as
  palavras (com busca quando passam de seis), áudio e revisão IPA com "Salvar e ir
  para a próxima".
  Depois do envio, a gravação fica guardada no aparelho para ser ouvida sem
  conexão; as cópias são apagadas ao sair da conta.
- **Conta:** Perfil, Aparência (Claro, Escuro, Sistema e tamanho de títulos e
  textos, com prévia), Idioma (🇧🇷 Português (Brasil) e 🇺🇸 English (United States))
  e Segurança (alterar senha por link; contas Google mostram que a senha é do
  Google). As escolhas ficam salvas no MMKV e valem para o app inteiro.
- **Entrada:** Entrar, Criar conta (com confirmação), Entrar com Google, mostrar
  senha e Esqueci minha senha. O pedido de redefinição usa o link do Firebase e
  mostra a mesma mensagem exista ou não a conta. O link pode ser aberto no
  navegador ou colado no app ("Já recebi o link"), que trata link expirado ou já usado.
  Sem rede, as ações de conta avisam na hora, sem esperar o tempo limite do Firebase.
- **Sair da conta:** encerra a sessão; rascunhos e envios pendentes ficam no
  aparelho sob o identificador da conta e só reabrem quando ela entrar de novo.

Os textos dos dois idiomas estão em `src/i18n-textos.ts`, e as regras puras
(datas, idade, estados da fila) em `src/modelo.ts`, testadas com Vitest.

### Assinatura para atualizar a versão instalada

O Gradle assina o release com a chave de teste. Para que o APK atualize a 0.5.1
instalada, assine com a mesma chave (CN=Fonema) usando o script, que confere a
impressão SHA-256 antes de aceitar o resultado:

```powershell
.\scripts\assinar-apk.ps1 -Apk C:\fn3601\apps\tablet\android\app\build\outputs\apk\release\app-release.apk
```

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

## Verificação do manifesto de produção

Antes de enviar o AAB à Play, extraia o manifesto do módulo base com o
bundletool e rode a verificação na raiz do projeto com Python 3.

```powershell
java -jar bundletool.jar dump manifest --bundle=fonema.aab --module=base | Set-Content -Encoding utf8 manifesto.xml
python apps/tablet/scripts/verificar-manifesto.py manifesto.xml
```

O comando rejeita permissões fora da lista revisada, ausência de microfone ou
internet e configurações de backup, depuração, teste ou tráfego em claro.
Confira os componentes exportados e os esquemas impressos antes da distribuição.
