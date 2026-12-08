# Fonema · painel web

Painel em React e Vite com pacientes, revisão de transcrições, conclusão de
avaliações, exportação de relatório e administração do catálogo.

Na raiz do monorepo, execute:

```powershell
pnpm --filter @fono/painel dev
pnpm --filter @fono/painel build
```

Com os emuladores e o serviço Python ativos, acesse `/painel` e entre com uma
conta do seed, cadastre uma conta profissional ou use o seletor Google simulado.
Em produção, entre com a mesma conta Google usada no Android para revisar as
avaliações sincronizadas por essa conta.

A compilação estática é criada em `apps/painel/dist`. Para produção, configure
`VITE_FIREBASE_EMULATOR=false`, `VITE_FIREBASE_API_KEY`,
`VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_AUTH_DOMAIN`,
`VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_STORAGE_BUCKET` e
`VITE_APP_CHECK_SITE_KEY` (reCAPTCHA Enterprise). Essas variáveis são a
configuração pública do cliente. O Hosting reescreve as rotas do painel para o Vite.
Obtenha a configuração do app web **Fonema Painel** no projeto
[`fonema-16471`](https://console.firebase.google.com/project/fonema-16471/settings/general)
e inclua o domínio do painel nos domínios autorizados do Firebase Authentication.
