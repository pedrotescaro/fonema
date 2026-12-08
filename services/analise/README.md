# services/analise

Serviço Python (FastAPI) que compara a transcrição esperada com a produzida pela criança e
identifica os processos fonológicos. Fase 1: alinhamento e motor de regras, sem reconhecimento
de fala. **É apoio ao fonoaudiólogo: o resultado sempre passa pela revisão dele.**

## Pipeline

```
transcrição IPA ──► segmentação + normalização ──► silabificação ──► alinhamento ──► regras
                    (inventario_pb.v1.json)         (posições)        (panphon + NW)   (processos.v1.json)
```

| Módulo                     | Função                                                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `fonologia/segmentacao.py` | Divide o IPA em segmentos e normaliza para o inventário do PB (ʁ/x/h → R, ɡ → g, y → j, t͡ʃ → tʃ, tʃi → ti etc.)                                 |
| `fonologia/silabas.py`     | Usa os `.` e `ˈ` da transcrição ou silabifica pelas regras do PB; dá a posição de cada segmento (OI, OM, CM, CF) e se ele faz parte de encontro |
| `fonologia/tracos.py`      | Distância ponderada de traços com a tabela e os pesos do panphon                                                                                |
| `fonologia/alinhamento.py` | Needleman-Wunsch; desloca omissões para coincidir com sílabas inteiras quando o custo é o mesmo                                                 |
| `fonologia/regras.py`      | Motor de regras declarativas e cálculo das possibilidades de ocorrência                                                                         |

### Dados versionados

- [`dados/inventario_pb.v1.json`](src/analise/dados/inventario_pb.v1.json): inventário e tabela
  de normalização do IPA. Na Fase 2 ela recebe o mapeamento da saída do modelo.
- [`dados/regras/processos.v1.json`](src/analise/dados/regras/processos.v1.json): classes de
  segmentos e regras de cada processo. Para mudar uma regra, crie uma nova versão do arquivo;
  a versão em uso vai em toda resposta (`versaoRegras`).

### Decisões das regras (v1.0.0)

- Uma diferença pode gerar **mais de um processo** (ex.: k > d = frontalização de velares +
  sonorização de plosivas). Diferença consonantal sem regra correspondente vira `outros`.
- **Diferenças só vocálicas são ignoradas** (vogal átona reduzida, monotongação de ditongo).
  Para desligar, use `ignorarDiferencasVocalicas: false`.
- **Encontro consonantal:** omissão de um dos elementos ou epêntese (prato > parato). A
  substituição da líquida dentro do encontro (prato > plato) conta como simplificação de líquida.
- **Consoante final:** omissão da consoante em coda.
- **Redução de sílaba:** a sílaba esperada foi inteiramente omitida. Uma ocorrência por sílaba.
- **Harmonia consonantal:** o segmento produzido é idêntico a outra consoante da palavra.
  Pode aparecer junto com outro processo (sapato > papato = harmonia + plosivação).

## API

| Método | Rota                    | Autenticação                                           |
| ------ | ----------------------- | ------------------------------------------------------ |
| GET    | `/health`               | nenhuma                                                |
| POST   | `/analisar-transcricao` | `Authorization: Bearer <Firebase ID token>` com `role` |

```json
// POST /analisar-transcricao
{ "esperada": "ˈka.Ro", "produzida": "ˈtaRo" }
```

A resposta traz as duas transcrições normalizadas e silabadas, o alinhamento (com os processos
de cada ponto, para destacar no painel), as `ocorrencias` no formato do `ocorrenciaSchema` de
`packages/shared` (`origem: "sistema"`) e as `possibilidades` de cada processo na palavra.
Quando há um símbolo fora do inventário, a resposta é 422 com `campo` e `simbolos`.

O endpoint `/tarefas/analisar-audio` (Cloud Tasks) entra na Fase 2.

## Rodando localmente

Requer [uv](https://docs.astral.sh/uv/). A partir da raiz do monorepo:

```powershell
pnpm analise:dev        # http://127.0.0.1:8090/docs, validando tokens do emulador de Auth
pnpm analise:test
pnpm analise:lint
pnpm analise:typecheck
```

`analise:dev` usa as variáveis de [`emulador.env`](emulador.env). Deixe `pnpm emulators`
rodando para que os tokens dos usuários do seed sejam aceitos.

No Windows o serviço precisa de `PYTHONUTF8=1` só se você usar o `FeatureTable` do panphon
diretamente. O código do serviço lê os dados do panphon com UTF-8 explícito.

## Deploy (Cloud Run)

```powershell
gcloud run deploy analise --source services/analise --region southamerica-east1 `
  --memory 4Gi --cpu 2 --min-instances 0 --allow-unauthenticated `
  --set-env-vars ANALISE_CORS_ORIGENS=https://SEU-PAINEL.web.app
```

`--allow-unauthenticated` libera só a camada de rede. A autorização é feita na aplicação com o
Firebase ID token. Se a política da organização bloquear `allUsers`, o painel pode chamar o
serviço por um rewrite do Firebase Hosting.
