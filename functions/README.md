# Fonema · Cloud Functions

Cloud Functions de 2ª geração em TypeScript e Node 24, na região
`southamerica-east1`.

- `criarProfissional` provisiona o perfil e retorna o papel no primeiro token.
- `revisarResposta` consulta o FastAPI com o token do profissional e salva a revisão confirmada.
- Os gatilhos atualizam o quadro resumo. A conclusão verifica todos os itens e grava o resumo na mesma transação.
- `exportarPaciente` retorna os registros e caminhos privados para o painel montar o ZIP.
- `excluirPaciente` bloqueia novas gravações enquanto remove documentos e mídia.

Na raiz, rode `pnpm emulators` e `pnpm analise:dev`. Para produção, configure
`ANALISE_URL` com o serviço de análise. Se a descoberta das Functions exceder
o tempo no Windows, configure `$env:FIREBASE_FUNCTIONS_DISCOVERY_OUTPUT_PATH='true'`
antes de iniciar os emuladores.
