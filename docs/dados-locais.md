# Dados locais do Android

| Dados                 | Criação e retenção                                                                                                              | Saída da conta                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Rascunhos e fila MMKV | Chave por UID e avaliação. O corpo e a chave precisam coincidir. Só remover após confirmação remota                             | Preservar para retomada pelo titular                           |
| WAV pendente          | Arquivo privado por conta. Regravar cria outro arquivo antes de atualizar a fila. A versão anterior só é descartada após salvar | Preservar com a fila                                           |
| Cópias de revisão     | Pasta por conta. Downloads parciais são validados antes de uso                                                                  | O app tenta remover a pasta e impede a leitura por outra conta |
| Figuras               | Cache do catálogo sem dados de paciente                                                                                         | Reutilizar                                                     |
| Firestore             | Cache do SDK e gravações pendentes independem do MMKV                                                                           | Sair do Auth não garante limpeza do cache                      |

Os rascunhos antigos continuam apontando para o arquivo original até regravação ou envio. Evitar limpar dados ou reinstalar antes de confirmar sincronização. A instalação nova não recupera gravações nunca enviadas.

A configuração do Expo desabilita backup e exclui arquivos, preferências e bancos da transferência e da cópia em nuvem. Testes com armazenamento simulado cobrem reinicialização do módulo, troca de usuário e erros na escrita do WAV e da fila.

## Pendências da #6

Antes da distribuição, validar transferência em aparelhos, expiração do cache e remoção por paciente. Implementar proteção em repouso com Android Keystore e migração recuperável. Testar perda de chave, encerramento abrupto e limpeza do Firestore sem perder gravações pendentes. O isolamento lógico atual não equivale a criptografia.
