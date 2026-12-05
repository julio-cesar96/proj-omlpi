# Plano de Implementação — Envio de Planos (R2) + Aprovação no Painel + Mapa

> Documento consolidado para execução em sessão limpa. Todas as decisões de produto e infraestrutura abaixo já foram aprovadas pelo cliente e pelo desenvolvedor.

## Decisões fechadas

1. **Limite máximo de PDF:** **50 MB** (upload direto do navegador para o Cloudflare R2 via URL pré-assinada, sem passar o arquivo pela Vercel Function).
2. **Efeito da aprovação:** atualiza **apenas** `locales.plan` no Strapi (e define `plano_origem: null`, igual ao upload manual em `LocaleDrawer`). **Não** cria registro em `planos` (PNIPI).
3. **Notificações por e-mail:** **sem e-mails** nesta etapa. A equipe acompanha os envios pendentes pelo badge no menu do `painel-cms`.
4. **Atualização do mapa após aprovação:** **imediata**, via rota `/api/revalidate` no Next.js (protegida por token secreto) chamada pelo `painel-cms` ao aprovar um envio.
5. **Retenção dos arquivos no R2 (LGPD / limpeza):** expiração automática após **30 dias** (regra `expirar-30-dias` já configurada no bucket). O arquivo aprovado é copiado para a biblioteca de mídia do Strapi (`locales.plan`), enquanto o histórico da decisão permanece no content-type `envio-plano`.

## Infraestrutura já pronta (Cloudflare R2)

- **Conta:** `Secrnpi@gmail.com's Account` (Account ID: `3c7ad49edbf0db7970ca33c00ddbe1ad`)
- **Bucket:** `observa-planos-pendentes` (Public Development URL desabilitada — área de quarentena)
- **Lifecycle rule:** `expirar-30-dias` (prefixo vazio, apaga objetos após 30 dias)
- **CORS:** configurado para `https://www.rnpiobserva.org.br`, `https://rnpiobserva.org.br` e `http://localhost:3000` (`PUT`, `GET`, `HEAD`, header `Content-Type`)
- **API Token:** `observa-upload-planos` (Object Read & Write restrito ao bucket `observa-planos-pendentes`, TTL Forever) — `Access Key ID` e `Secret Access Key` já salvos pelo desenvolvedor.

## Variáveis de ambiente a configurar

### Em `next/` (`.env.local` e Vercel)
- `R2_ACCOUNT_ID=3c7ad49edbf0db7970ca33c00ddbe1ad`
- `R2_BUCKET_NAME=observa-planos-pendentes`
- `R2_ACCESS_KEY_ID=<salvo pelo dev>`
- `R2_SECRET_ACCESS_KEY=<salvo pelo dev>`
- `STRAPI_SERVICE_JWT=<JWT do usuário de serviço no Strapi>` (ou login/token server-only para criar `envio-plano`)
- `REVALIDATE_SECRET=<segredo compartilhado entre next e painel-cms>`

### Em `painel-cms/` (`.env.local` e Vercel)
- `VITE_NEXT_URL=https://www.rnpiobserva.org.br` (ou URL do site Next para chamar `/api/revalidate` e `/api/r2-presign` / proxy de leitura do R2)
- `VITE_REVALIDATE_SECRET` *(atenção: preferir chamar a rota de aprovação/transferência R2→Strapi + revalidate server-side no Next ou via endpoint seguro para não expor credenciais R2 no client do `painel-cms`)*.

> **Nota de arquitetura importante para a implementação:**
> O `painel-cms` é uma SPA Vite (client-side). As credenciais do R2 (`R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY`) **nunca** podem ir para o bundle do `painel-cms`. Portanto, tanto a geração de URL pré-assinada de leitura (para a equipe visualizar o PDF pendente no drawer) quanto a transferência do PDF do R2 → Strapi na aprovação (ou download via URL assinada de GET) devem passar por rotas server-side autenticadas (ex.: no `next/src/app/api/admin/envios/...` validando o JWT do Strapi do usuário logado no painel, ou controller customizado no próprio `omlpi-cms` Strapi v3). Escolher a opção mais limpa e simples no início da implementação.

## Escopo por repositório

### 1. Strapi (`omlpi-cms/`)
- Criar content-type **`envio-plano`** (collectionType, `draftAndPublish: false`):
  - `nome` (string, required)
  - `email` (email/string, required)
  - `mensagem` (text, required)
  - `arquivo_key` (string, required — chave do objeto no R2, ex.: `envios/<uuid>-<nome>.pdf`)
  - `arquivo_nome` (string, required — nome original do PDF)
  - `arquivo_tamanho` (integer — bytes)
  - `locale` (relation `model: "locales"`, required)
  - `substitui_plano` (boolean, default `false`)
  - `ciente_substituicao` (boolean, default `false`)
  - `status` (enum: `pendente`, `aprovado`, `rejeitado`, default `pendente`, required)
  - `motivo_rejeicao` (text)
  - `revisado_em` (datetime)
  - `revisado_por` (string — nome/e-mail do revisor)
- Fornecer passos SSH para subir o novo content-type em `/root/strapi-prod/` (com backup antes), configurar permissões:
  - Role `Public`: **nenhuma** permissão em `envio-plano`
  - Role de serviço (ou usuário de serviço): `create` em `envio-plano`
  - Role `Authenticated` (equipe do painel): `find`, `findOne`, `count`, `update` em `envio-plano`

### 2. Site Next.js (`next/`)
- Instalar `@aws-sdk/client-s3` e `@aws-sdk/s3-request-presigner`.
- Criar helper `next/src/lib/r2.ts` (client S3 apontando para `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, region `auto`).
- **`POST /api/upload-plan/presign`:** valida `localeId`, nome/tipo (`application/pdf`), tamanho (≤ 50 MB), honeypot anti-spam; retorna `{ uploadUrl, key }`.
- **`POST /api/upload-plan`:** recebe metadados + `arquivo_key` + `localeId` + `cienteSubstituicao` (JSON pequeno, poucos KB); verifica se o objeto existe no R2 (`HeadObject`), checa se a localidade já tem `plan`, exige `cienteSubstituicao === true` se já tiver, e cria o registro `envio-plano` no Strapi com `status: "pendente"`.
- **`POST /api/revalidate`:** valida `REVALIDATE_SECRET` (ou JWT de admin do Strapi), limpa o `memoryLocalesCache` em `next/src/lib/strapi.ts` e chama `revalidatePath("/")`.
- **Rotas autenticadas para o painel** (validando `Authorization: Bearer <strapi-jwt>` contra `/users/me` do Strapi):
  - `GET /api/admin/envios/preview-url?key=...`: retorna URL pré-assinada de GET (curta duração, ex.: 5 min) para a equipe abrir o PDF pendente no navegador.
  - `POST /api/admin/envios/aprovar`: recebe `{ envioId, isLaw }`, baixa o PDF do R2, faz upload no Strapi (`/upload`), atualiza `locales/:id` (`plan: fileId, is_law, plano_origem: null`), atualiza `envio-plano/:id` (`status: "aprovado", revisado_em, revisado_por`) e revalida o cache do mapa imediatamente. *(Atenção: como um PDF pode ter até 50 MB, verificar o limite de memória/timeout da Vercel Function; o limite de 4,5 MB da Vercel é só para request/response HTTP da function — `fetch` de saída para R2 e Strapi não sofre o limite de 4,5 MB!)*
- **UI (`PainelMunicipal.tsx`, `UploadPlanoDrawer.tsx`, `UploadPlano.tsx`):**
  - Mostrar botão de envio de plano também quando a localidade **já possui plano** (ex.: "Enviar versão atualizada do plano").
  - Passar `localeId`, `localeName` e `hasPlan` para `UploadPlanoDrawer` → `UploadPlano`.
  - Se `hasPlan === true`: exibir alerta claro informando que a localidade já possui plano publicado e checkbox obrigatório *"Estou ciente de que, se aprovado pela equipe, meu arquivo substituirá o plano atual."*
  - Atualizar limite para **50 MB** (`MAX_UPLOAD_MB = 50`).
  - Fazer upload direto para `uploadUrl` com barra de progresso (`XMLHttpRequest` `upload.onprogress`), seguido do POST de confirmação para `/api/upload-plan`.

### 3. Painel Administrativo (`painel-cms/`)
- Seguir estritamente `painel-cms-patterns` e `solid-patterns`.
- Nova rota e item no menu lateral: **"Envios de planos"** com badge numérico de envios com `status=pendente`.
- Hooks TanStack Query em `painel-cms/src/hooks/envios/`:
  - `useEnvios` (listagem filtrada por status: Pendentes / Aprovados / Rejeitados, com busca e paginação)
  - `useEnviosCount` (contagens por aba + badge do menu)
  - `useEnvioMutations` (aprovar chamando a rota de transferência+revalidação; rejeitar com motivo obrigatório atualizando `envio-plano`)
- Drawer de revisão (`EnvioDrawer.tsx`):
  - Dados do remetente (nome, e-mail, mensagem, data), localidade e flag de substituição.
  - Botão para abrir/visualizar o **PDF enviado** (via URL assinada de GET).
  - Se a localidade já tem plano: exibir card/link do **plano atual** lado a lado para comparação.
  - Ação **Aprovar**: modal de confirmação (com alerta explícito se houver substituição) + checkbox "Este plano é uma Lei (`is_law`)".
  - Ação **Rejeitar**: campo de motivo obrigatório.

## Lembretes importantes
- Não modificar `omlpi-www/`, `omlpi-api/` ou `omlpi-cms-search/`.
- Todos os comandos de `next/` rodam dentro de `next/`; os de `painel-cms/` dentro de `painel-cms/`.
- Registrar o progresso final em `docs/progresso/` e `docs/progresso-cms/`.
