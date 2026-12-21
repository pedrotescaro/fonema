# Próximas fases do Fonema

Este documento acompanha a versão Android 0.6.0. Ele registra o estado do fluxo manual
e os planos de reconhecimento assistido e de medição de concordância.

> **A fase de reconhecimento fonético assistido não foi iniciada.** O plano abaixo
> descreve requisitos e decisões. A implementação depende de autorização específica.

## 1. Fluxo manual: auditoria

Fluxo auditado: consentimento → gravação → sincronização → revisão IPA → cálculo dos
processos → resumo → PDF. A auditoria combina leitura do código do Android, do painel,
das Functions e do serviço Python com os testes descritos na entrega da versão 0.6.0.

| Etapa                        | Onde acontece                                                           | Spark (projeto real)                                               | Só no emulador                         | Precisa de infraestrutura extra                     |
| ---------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------- | --------------------------------------------------- |
| Cadastro e ficha do paciente | Android e painel → Firestore                                            | Funciona                                                           | —                                      | —                                                   |
| Perfil profissional          | Android cria `profissionais/{uid}` no primeiro login                    | Funciona: as regras aceitam o perfil como prova de acesso          | A claim `role` via `beforeUserCreated` | Identity Platform (Blaze) para a função de bloqueio |
| Consentimento                | Android e painel → `pacientes/{id}/consentimentos`                      | Funciona (exige conexão)                                           | —                                      | —                                                   |
| Figuras                      | `figuras/{itemId}` em base64 (Spark) ou Storage (emulador)              | Funciona                                                           | Download pelo Storage                  | —                                                   |
| Gravação offline             | Android (MMKV + arquivo local)                                          | Funciona sem rede                                                  | —                                      | —                                                   |
| Sincronização do áudio       | Android → blocos base64 em `avaliacoes/{id}/audios/{item}/blocos`       | Funciona (até 30 s por palavra)                                    | Envio pelo Storage (`putFile`)         | Storage para áudios maiores e para o painel         |
| Ouvir o áudio                | Android lê os blocos ou a cópia local; painel usa `getBlob` do Storage  | Android funciona; **painel não toca áudio no Spark**               | Painel toca pelo Storage               | Bucket do Storage (Blaze) para o painel             |
| Revisão IPA manual           | Android grava `transcricaoFinal` e `revisado` (regras permitem ao dono) | Funciona                                                           | —                                      | —                                                   |
| Revisão pelo painel          | Callable `revisarResposta` → serviço Python `/analisar-transcricao`     | Não funciona                                                       | Functions + Python local               | Blaze + Cloud Run (`ANALISE_URL`)                   |
| Cálculo dos processos        | Serviço Python (alinhamento + regras) chamado pela Function             | Não funciona                                                       | Funciona com o serviço local           | Cloud Run em southamerica-east1                     |
| Resumo da avaliação          | Triggers `recalcularAoRevisar` e `recalcularAoReceberAplicacao`         | Não funciona: `resumo` fica nulo                                   | Funciona                               | Blaze (Functions)                                   |
| PDF                          | Painel gera com `@react-pdf/renderer` a partir do `resumo`              | Painel pode ser publicado no Hosting, mas sem resumo não há quadro | Funciona                               | Depende do resumo (Functions)                       |
| Conclusão da avaliação       | Callable `concluirAvaliacao`                                            | Não funciona                                                       | Funciona                               | Blaze                                               |
| Exportação e exclusão (LGPD) | Callables `exportarPaciente` e `excluirPaciente`                        | Não funciona                                                       | Funciona                               | Blaze + Storage                                     |
| Registro textual             | Android compartilha as transcrições revisadas                           | Funciona                                                           | —                                      | —                                                   |

### Pendências encontradas

1. **Painel sem áudio no Spark.** O app Android grava os áudios em blocos do Firestore,
   mas o painel só lê do Storage. Ou o painel passa a ler os blocos (como o Android),
   ou o projeto real migra para Blaze com Storage.
2. **Resumo e PDF dependem das Functions.** No Spark, a revisão manual fica salva,
   mas o quadro de processos não é calculado. Uma opção sem Blaze seria calcular o resumo
   no cliente, mas isso duplicaria a lógica e enfraqueceria a garantia de que só o
   servidor grava `resumo` (hoje protegida pelas regras).
3. **Exclusão e exportação LGPD** só existem como callables. No Spark, o atendimento
   a pedidos de acesso ou exclusão precisa ser manual pelo console, o que não é adequado
   para produção.
4. **App Check** está configurado no Android com Play Integrity. A exigência
   (enforcement) nos serviços deve ser ligada só depois de registrar a impressão SHA-256
   da chave de assinatura do APK no console.

## 2. Reconhecimento fonético assistido (plano, aguardando autorização)

### Objetivo

Sugerir a transcrição de cada palavra (`transcricaoSugerida`) com uma confiança
(`confianca`, 0–1), sempre confirmada ou corrigida pelo profissional. A sugestão nunca
substitui a revisão: o resumo continua calculado só sobre `transcricaoFinal`.

### Infraestrutura e cobrança

| Item                                  | Por que                                                                                    | Observação                                                                                                                      |
| ------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| Plano Blaze                           | Functions, Storage, Cloud Tasks e Cloud Run são cobrados por uso                           | Definir orçamento e alertas de faturamento antes de ativar                                                                      |
| Cloud Storage em southamerica-east1   | O modelo lê o WAV do Storage; os blocos do Firestore não servem para processamento em lote | Migrar o envio do app dos blocos para o Storage                                                                                 |
| Cloud Run (CPU) em southamerica-east1 | Serviço de reconhecimento separado do serviço de análise                                   | Escala a zero; 2 vCPU / 4 GiB para modelos de fonemas do tipo wav2vec2. GPU não é necessária para palavras isoladas de até 30 s |
| Cloud Tasks                           | Fila com repetição e limite de concorrência                                                | Evita picos e protege o orçamento                                                                                               |
| Secret Manager                        | Chaves e configuração do serviço                                                           | Nada de segredo no app                                                                                                          |
| Modelo                                | Reconhecimento de fonemas com saída em IPA, executado no próprio Cloud Run                 | Não enviar áudio de crianças a APIs de terceiros sem contrato de operador (LGPD)                                                |

### Fila e repetições

1. O app envia a resposta com `audioPath` no Storage e `analiseStatus: 'pendente'`.
2. Uma Function (gatilho de criação da resposta) cria uma tarefa no Cloud Tasks com o
   identificador da resposta. A tarefa é idempotente: o nome da tarefa é derivado de
   `avaliacaoId/itemId/versãoDoModelo`.
3. O worker no Cloud Run marca `processando`, baixa o áudio, roda o modelo e grava
   `transcricaoSugerida`, `confianca` e `analiseStatus: 'concluida'` numa transação que
   não sobrescreve uma `transcricaoFinal` já revisada.
4. Falhas temporárias: repetição com espera exponencial (10 s, 30 s, 2 min, 10 min,
   30 min; até 5 tentativas). Falha definitiva ou áudio inválido: `analiseStatus: 'erro'`
   com motivo em código, sem dados pessoais nos logs.
5. Reprocessamento manual por avaliação, para quando o modelo for atualizado.

### Confiança por palavra e confirmação

- A confiança vem da probabilidade média dos fonemas decodificados, calibrada com
  dados revisados (fase 3). Abaixo de um limiar (por exemplo 0,6) a sugestão aparece
  como "baixa confiança" e o campo IPA começa vazio.
- Na revisão, a sugestão aparece ao lado do áudio com dois botões: **Confirmar** (copia
  a sugestão para a transcrição final) e **Corrigir** (abre o campo já preenchido).
- As regras já impedem o cliente de gravar `transcricaoSugerida` e `confianca`.
- Cada confirmação ou correção fica registrada (quem, quando, sugestão original), o que
  alimenta a fase 3.

### Riscos

- Sotaques e fala infantil: o modelo genérico tende a "corrigir" para a forma adulta,
  justamente o que a avaliação precisa detectar. A sugestão deve ser tratada como apoio.
- Custo: cada palavra gera uma execução. Uma avaliação de 30 palavras é um lote pequeno,
  mas o orçamento precisa de limites e alertas.

## 3. Medição de concordância (plano)

### Métricas

Por palavra, comparando a sugestão do sistema com a transcrição final do profissional:

- concordância exata (strings IPA iguais, ignorando o separador de sílabas opcional);
- taxa de erro de fonemas (distância de edição entre as sequências de segmentos,
  dividida pelo tamanho da transcrição final);
- concordância por posição silábica (onset inicial, onset medial, coda medial, coda final).

Por processo fonológico, rodando o mesmo serviço de análise sobre a sugestão e sobre a
transcrição final:

- presença do processo por palavra: precisão, sensibilidade e F1 do sistema em relação
  ao profissional;
- kappa de Cohen por processo, quando houver ocorrências suficientes;
- diferença na produtividade (%) por avaliação.

Os resultados são agregados por faixa etária e por item do teste, para mostrar onde a
sugestão falha mais.

### Exportação anonimizada e validação antes de qualquer treino

Nenhum dado será usado para treinar ou ajustar modelos sem:

1. **Base legal e consentimento específico.** O termo atual (`registro-v1`) autoriza a
   gravação para avaliação, não para pesquisa ou treino. É necessária uma nova versão
   do termo, com aceite separado e revogável.
2. **Exportação mínima.** Campos permitidos: identificador pseudônimo da avaliação
   (HMAC com chave no Secret Manager), faixa etária em meses (blocos de 6 meses),
   identificador do item, transcrição esperada, sugerida e final, confiança, versão do
   modelo e códigos de processos. Ficam fora: apelido, responsável, contato, uid do
   profissional, datas exatas e áudio (o áudio só com consentimento próprio).
3. **Validação automática.** Um schema estrito (Zod) rejeita qualquer campo extra; um
   verificador confirma k-anonimato (k ≥ 5) na combinação faixa etária × teste e
   procura nomes e telefones em texto livre (anotações não são exportadas).
4. **Revisão humana de amostra** por quem responde pelo tratamento de dados, com registro
   da aprovação, antes de liberar o lote.
5. **Retenção e revogação.** O lote tem prazo de guarda e é refeito quando um
   responsável revoga o consentimento.

## Situação em 0.6.0

- Fluxo manual no Android: consentimento, gravação offline, sincronização, áudio pelo
  histórico e revisão IPA validados no Android Emulator contra os emuladores do
  Firebase. No Spark ele vai até a revisão IPA, sem resumo nem PDF.
- Revisão pelo servidor, resumo, conclusão, exportação e exclusão: cobertos pelo teste
  integrado das Functions nos emuladores (`pnpm test:functions`); o cálculo dos
  processos, pelos testes do serviço Python (`pnpm analise:test`). No projeto real
  dependem do Blaze (itens 2 e 3 das pendências).
- Painel (áudio pelo Storage e PDF): implementado, mas não validado de ponta a ponta
  nesta versão; os testes automáticos do painel não cobrem o PDF.
- Reconhecimento assistido: só planejado. Aguarda autorização.
