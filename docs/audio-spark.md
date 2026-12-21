# Áudio da primeira versão

O fluxo manual oferecido no Spark é o Android. A resposta identifica o arquivo lógico, e os dados ficam em avaliacoes/{avaliacao}/audios/{item}/blocos/{indice}. O painel e o emulador do app usam Storage e não oferecem reprodução de gravações Spark. O serviço de análise não é necessário para gravar ou revisar manualmente. Não houve migração nem contratação de outro plano.

O gravador gera WAV PCM mono a 16 kHz e 16 bits. Cada envio agrupa resposta e até três blocos Base64 de 500.000 caracteres em um lote. A chave é determinística para permitir nova tentativa. A fila mantém o original até a confirmação. O leitor ordena índices numéricos, verifica contagem e formato, confere o cabeçalho e o comprimento do WAV antes de promover o arquivo temporário. Isso detecta truncamento e inconsistências estruturais. Não autentica o conteúdo das amostras.

Registros anteriores sem seleção explícita usam o catálogo do teste. O caminho dos arquivos e o formato dos blocos permanecem compatíveis. A exclusão recursiva foi exercitada no emulador de Functions. O fluxo de exclusão pelo usuário no Spark depende de #17.

## Medição reproduzível

Executar pnpm test:rules. O cenário de medição cria uma avaliação e envia um segundo de áudio sintético por figura. A tabela contabiliza os documentos escritos pelo lote de resposta e os documentos de áudio relidos pelo cliente, sem cache anterior.

| Figuras | Escritas de resposta e áudio | Leituras de blocos | Bytes Base64 |
| ------- | ---------------------------- | ------------------ | ------------ |
| 1       | 2                            | 1                  | 42.728       |
| 30      | 60                           | 30                 | 1.281.840    |

A medição não inclui cadastro, inicialização e conclusão da avaliação, consultas auxiliares das regras, índices, metadados e transporte. Não equivale ao faturamento. Um WAV de 30 segundos ocupa 960.044 bytes antes da codificação e exige três blocos. Em 30 figuras dessa duração seriam 120 escritas, 90 leituras de blocos e 38.401.800 bytes Base64. Essa última linha é uma projeção.

A suíte do tablet simula indisponibilidade e cota esgotada após um item confirmado. A fila só retoma o restante. A cota real do projeto permanece intocada.
