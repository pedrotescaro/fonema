# fonema · avaliação fonológica infantil

Sistema de apoio à avaliação fonológica infantil para fonoaudiólogos. O tablet apresenta as
figuras de um teste e grava cada palavra; o sistema compara a produção com a transcrição
esperada, identifica processos fonológicos e gera um relatório que o fonoaudiólogo revisa e
confirma. **A decisão final é sempre do profissional: o sistema não faz diagnóstico.**

## Aplicativo Android

[Baixe o APK do Fonema na página de releases](https://github.com/pedrotescaro/fonema/releases/latest).
A versão 0.5.1 tem navegação fixa durante a avaliação, sessão com 1 a 30 figuras e
gravação que pode ser ouvida antes de avançar ou pelo histórico após sincronizar.

## Estrutura

| Pasta              | Conteúdo                                                         | Etapa |
| ------------------ | ---------------------------------------------------------------- | ----- |
| `packages/shared`  | Tipos, schemas Zod, constantes, processos e helper de converter  | 1 ✅  |
| `firebase/`        | `firebase.json`, Security Rules, índices, seed e testes          | 1 ✅  |
| `services/analise` | Serviço Python (FastAPI): alinhamento e motor de regras          | 2 ✅  |
| `functions/`       | [Cloud Functions de 2ª geração](functions/README.md)             | 3     |
| `apps/tablet`      | [Aplicação Android (React Native e Expo)](apps/tablet/README.md) | 3     |
| `apps/painel`      | [Painel de revisão (React e Vite)](apps/painel/README.md)        | 3     |

## Pré-requisitos

- Node.js 24 (o CI usa a versão do `.nvmrc`)
- pnpm (`npm install -g pnpm`)
- **Java 21 ou superior** (exigido pelos emuladores do Firestore e do Storage)
- uv (gerencia o Python 3.12 do serviço de análise)

O `firebase-tools` vem como dependência de desenvolvimento de `firebase/`, então não é preciso
instalá-lo globalmente.

## Rodando localmente

```powershell
pnpm install
pnpm build
pnpm emulators        # Auth, Firestore, Storage, Functions e UI em http://127.0.0.1:4000
```

Em outro terminal, com os emuladores rodando:

```powershell
pnpm seed
```

O seed cria, só no emulador (projeto `demo-fono`):

- 3 usuários: 1 admin e 2 profissionais, com custom claim `role`. Os e-mails e a senha de
  teste estão em [`firebase/scripts/seed-dados.ts`](firebase/scripts/seed-dados.ts);
- `config/processos` (15 processos) e `config/normasIdade` (**valores provisórios**, marcados
  com `provisorio: true`, a validar pela equipe);
- um teste de exemplo com 30 palavras, transcrições em IPA e
  [figuras do OpenMoji](firebase/scripts/figuras/README.md);
- um paciente fictício do profissional 1, com consentimento registrado.

Para o serviço de análise (porta 8090, aceita os tokens do emulador de Auth):

```powershell
pnpm analise:dev
```

Abra o painel em outro terminal com `pnpm --filter @fono/painel dev` e acesse
`/painel` no endereço mostrado pelo Vite. O app Android usa os mesmos
emuladores. Entre com `fono1@exemplo.test` e `senha-teste-123` para usar Lia, a
paciente fictícia. O painel também permite cadastrar uma nova conta profissional.

No tablet, selecione um paciente com consentimento, baixe as figuras e aplique
o teste. Após a sincronização, abra a avaliação no painel, ouça os áudios, digite
as transcrições em IPA, confirme a revisão e gere o PDF.

Os dados do emulador são salvos em `firebase/emulator-data/` ao encerrar (Ctrl+C) e
recarregados na próxima execução. Para começar do zero, use
`pnpm --filter @fono/firebase emulators:limpo` ou apague a pasta.

## Testes

```powershell
pnpm test         # testes unitários (Vitest)
pnpm test:rules   # Security Rules do Firestore e do Storage no Emulator Suite
pnpm test:functions # cadastro, resumo, revisão, exportação e exclusão nos emuladores
pnpm lint
pnpm typecheck
pnpm format:check
pnpm analise:test       # pytest do serviço Python
pnpm analise:lint       # Ruff
pnpm analise:typecheck  # mypy
```

`test:rules` e `test:functions` sobem emuladores próprios. Encerre `pnpm emulators`
para liberar as portas. O teste de Functions usa o serviço Python local quando
ele está ativo e uma resposta controlada no CI.

## Convenções de transcrição

Transcrição fonológica ampla, definida em
[`packages/shared/src/fonemas.ts`](packages/shared/src/fonemas.ts):

- `R` é o R forte (carro `ˈka.Ro`) e `ɾ` é o tepe (prato `ˈpɾa.to`) e o R em coda (flor `ˈfloɾ`);
- `ˈ` marca a sílaba tônica e `.` separa as sílabas. O separador é obrigatório na transcrição
  esperada e opcional na produzida;
- vogais átonas finais ficam na forma fonológica (`o`, `e`).

## Segurança e LGPD (o que as regras garantem)

- Cada profissional só lê e escreve os próprios pacientes, consentimentos, avaliações,
  respostas e áudios. Nem o admin acessa dados clínicos de outros profissionais.
- Uma avaliação só pode ser criada se apontar para um consentimento existente do paciente
  (`consentimentoId`).
- Consentimentos são imutáveis (só é possível anexar o termo digitalizado uma vez).
- `resumo`, `transcricaoSugerida` e `confianca` só são gravados pelo servidor.
  A transcrição final pode ser confirmada manualmente pelo dono no app.
- Nada é apagado pelo cliente: a exclusão completa de um paciente é feita pela função callable.
- A resposta usa o ID do item, e o `audioPath` precisa ser
  `audios/{uid}/{avaliacaoId}/{itemId}.wav`.

## Projeto real no Firebase (quando for publicar)

O desenvolvimento local usa o projeto fictício `demo-fono`. O alias `prod`
aponta para o projeto dedicado
[`fonema-16471`](https://console.firebase.google.com/project/fonema-16471/overview).
Nele, o Firebase Authentication oferece Google e e-mail/senha, e o Firestore foi
criado em **southamerica-east1**. Veja a [configuração do APK](apps/tablet/README.md).

O APK permite trabalhar no plano Spark com cadastro, consentimento,
figuras, gravação offline, sincronização pelo Firestore, reprodução de áudio
e revisão manual dentro do app. O perfil profissional é criado no primeiro
login sem conceder privilégios de administrador. Veja a descrição dos blocos
de áudio e das figuras no [README Android](apps/tablet/README.md).

Para disponibilizar o cálculo automático do resumo, a análise Python e
as funções de exportação e exclusão em nuvem:

1. Ative o plano **Blaze** para provisionar o Cloud Storage e implantar as Cloud Functions.
2. Crie o bucket do Storage em **southamerica-east1**.
3. Ative o Identity Platform para o cadastro com função de bloqueio.
4. Configure o App Check na web e no Android e exija a validação nos serviços usados pelos clientes.
5. Configure `ANALISE_URL` com a origem HTTPS do serviço no Cloud Run em
   `southamerica-east1`. Configure os clientes conforme seus READMEs.
6. Ao publicar o Storage, autorize a integração das regras com o Firestore.
   Configure o CORS do bucket com a origem do painel para áudio e imagens.
7. Compile o painel com a configuração de produção. Publique as regras, Functions
   e Hosting com `pnpm --filter @fono/firebase exec firebase deploy --only firestore,storage,functions,hosting --project prod`.
