# Módulo — Envios de Planos (Quarentena R2 → Aprovação)

Data: 04/12/2026

## O que foi decidido

- **Content-type `envio-plano`** no Strapi (`draftAndPublish: false`): armazena metadados do remetente, chave do arquivo no R2 (`arquivo_key`), localidade, flag de substituição e histórico de revisão (`status`, `motivo_rejeicao`, `revisado_em`, `revisado_por`).
- **Segurança de permissões (`bootstrap.js`):**
  - Role `Public`: **nenhuma** permissão em `envio-plano`.
  - Role `Serviço de envios` (`type: servico-envios`): apenas `envio-plano.create` (e excluído de `/minha-senha`).
  - Roles do painel (`Authenticated`, `Administrador`, `Editor`, `Revisor`): `find`, `findone`, `count`, `update`.
- **Aprovação server-side:** o `painel-cms` nunca recebe credenciais R2. Tanto o link de visualização do PDF pendente (`/api/admin/envios/preview-url`) quanto a transferência R2 → Strapi + atualização de `locales.plan` + revalidação imediata do mapa (`/api/admin/envios/aprovar`) passam pelas rotas autenticadas do Next.js usando o JWT do usuário logado no painel.
- **Efeito da aprovação:** atualiza apenas `locales.plan` (com `is_law` e `plano_origem: null`), sem criar registro em `planos`.

## O que foi implementado

### Strapi (`omlpi-cms/`)
- `api/envio-plano/models/envio-plano.settings.json` — schema completo do content-type.
- `api/envio-plano/config/routes.json` — rotas `find`, `count`, `findOne`, `create`, `update`.
- `api/envio-plano/controllers/envio-plano.js` — força `status: "pendente"` e zera campos de revisão no `create`.
- `api/envio-plano/services/envio-plano.js` — service padrão.
- `config/functions/bootstrap.js` — função idempotente `setupEnvioPlanoPermissions()` + exclusão de `servico-envios` em `enableMinhaSenhaPermissions()`.

### Painel CMS (`painel-cms/`)
- `src/lib/strapi.ts` — tipos `EnvioStatus`, `EnvioPlano`, `EnviosListParams`.
- `src/lib/nextApi.ts` — helper `nextAdminFetch` usando `VITE_NEXT_URL` + JWT do painel.
- `src/hooks/envios/useEnvios.ts` — listagem filtrada por status, busca e paginação.
- `src/hooks/envios/useEnviosCount.ts` — contagens paralelas por status (usado nas abas e no badge do menu lateral).
- `src/hooks/envios/useEnvioPreviewUrl.ts` — obtém URL pré-assinada temporária de visualização do PDF no R2.
- `src/hooks/envios/useEnvioMutations.ts` — `aprovarEnvio` (via Next.js) e `rejeitarEnvio` (via Strapi com motivo obrigatório).
- `src/components/envios/EnvioTabBar.tsx` — abas Pendentes / Aprovados / Rejeitados com contadores.
- `src/components/envios/EnvioTable.tsx` — tabela com busca, badge de substituição e paginação.
- `src/components/envios/EnvioPdfComparison.tsx` — comparação lado a lado entre o PDF enviado (R2) e o plano atual publicado no Strapi.
- `src/components/envios/EnvioApproveModal.tsx` — confirmação com alerta de substituição e checkbox `is_law`.
- `src/components/envios/EnvioDrawer.tsx` — drawer de revisão completo (remetente, PDFs, histórico, rejeição com motivo obrigatório).
- `src/pages/Envios.tsx` — página principal.
- `src/router/index.tsx` e `src/components/layout/Sidebar.tsx` — rota `/envios` e item **"Envios de planos"** com badge numérico de pendentes.

## Pendências de deploy

1. Subir `omlpi-cms/api/envio-plano` e `omlpi-cms/config/functions/bootstrap.js` para `/root/strapi-prod/` via SSH (com backup prévio do banco) e reiniciar `omlpi_strapi`.
2. Criar o usuário de serviço no Strapi Admin com o role `Serviço de envios`.
3. Configurar `VITE_NEXT_URL` na Vercel do `painel-cms` e `PAINEL_CMS_ORIGINS` na Vercel do `next`.
4. Verificar `client_max_body_size` no Nginx do `omlpi-strapi` (garantir ≥ 55M para transferências de PDFs de até 50 MB).
