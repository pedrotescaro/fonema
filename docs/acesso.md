# Acesso por conta

| Conta                                   | Firestore no Android                                                    | Painel, Storage e serviços         | Catálogo                             |
| --------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------- | ------------------------------------ |
| Sem autenticação                        | Negado                                                                  | Negado                             | Negado                               |
| Cadastro por e-mail ou Google sem papel | Criar perfil próprio. Com perfil, usar fluxo manual para seus pacientes | Negado                             | Leitura pelo Firestore após cadastro |
| Profissional                            | Registros próprios                                                      | Registros próprios onde disponível | Leitura                              |
| Administrador                           | Registros próprios                                                      | Registros próprios                 | Mantém catálogo e configuração       |
| Papel inválido ou revogado no token     | Negado                                                                  | Negado                             | Negado                               |

O perfil, o CRFa declarado e o papel de profissional atribuído no cadastro são cadastrais. Se uma implantação exigir comprovação profissional, validar a habilitação separadamente antes de liberar o acesso.

## Migração e sessão

Contas Spark com e-mail e perfil próprio continuam no fluxo manual, sem migração de documentos. A ausência de papel identifica também esses cadastros. Para bloquear uma conta, definir o papel explícito revogado, desativar no Auth e revogar os refresh tokens pelo Admin SDK. Para restaurar, conferir identidade e papel anterior antes de reativar e exigir novo login.

Functions e análise consultam a revogação no servidor. As regras usam as credenciais apresentadas. Um ID token emitido antes da mudança pode continuar válido até expirar. O bloqueio não apaga cópias offline. Rastrear esse risco em #6. O painel limpa o cache de consultas e ambas as interfaces desmontam a sessão anterior antes de carregar outra.

## Verificação

Usar o projeto demo-fono com pnpm test:rules e pnpm test:functions para validar perfil anterior, mudança de papel, contas distintas, anônimo, consultas, gravação, exportação e exclusão de dados sintéticos. Executar pnpm analise:test para o serviço Python. A implantação das regras é separada.
