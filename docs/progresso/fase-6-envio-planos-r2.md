# Fase 6 — Envio de Planos via Cloudflare R2 + Revalidação Imediata do Mapa

Data: 04/12/2026

## O que foi decidido

- **Upload direto para o R2 (até 50 MB):** o navegador pede uma URL pré-assinada de `PUT` em `POST /api/upload-plan/presign` e envia o PDF diretamente ao bucket de quarentena (`observa-planos-pendentes`), sem passar o arquivo pela Vercel Function (evitando o limite de 4,5 MB).
- **Validação server-side:** após o upload no R2, `POST /api/upload-plan` valida a existência do objeto (`HeadObject`), tamanho (≤ 50 MB), assinatura `%PDF-`, localidade válida e ciência de substituição quando a localidade já possui plano publicado, registrando o envio no Strapi (`envio-plano`) com `status: "pendente"` usando um usuário de serviço (`servico-envios`).
- **Aprovação e preview sem expor credenciais R2 no `painel-cms`:** rotas autenticadas via JWT do painel (`/users/me`) em `/api/admin/envios/preview-url` e `/api/admin/envios/aprovar`.
- **Revalidação imediata do mapa:** `revalidateLocales()` limpa o cache em memória da instância, invalida a tag `locales` no Data Cache do Next.js (`revalidateTag('locales', { expire: 0 })`), revalida a home (`revalidatePath('/')`) e purga a CDN da Vercel (`dangerouslyDeleteByTag('locales')` via `@vercel/functions`, em conjunto com o header `Vercel-Cache-Tag: locales` em `/api/locales`).

## O que foi implementado

### Bibliotecas (`next/src/lib/`)
- `upload-plan-rules.ts` — constantes e validadores compartilhados (limite 50 MB, MIME PDF, prefixo `envios/`).
- `r2.ts` — cliente S3/R2 server-only (`presignPdfUpload`, `presignPdfDownload`, `headObject`, `getObjectBytes`, `hasPdfSignature`).
- `strapi-auth.ts` — autenticação server-side do usuário de serviço (`getServiceJwt`) e validação de sessão do painel (`getPainelSession`).
- `envios-strapi.ts` — operações server-side contra o Strapi (`getLocaleFresh`, `createEnvio`, `getEnvio`, `updateEnvio`, `uploadPdfToStrapi`, `setLocalePlan`).
- `admin-cors.ts` — CORS configurável via `PAINEL_CMS_ORIGINS` para chamadas do `painel-cms`.
- `revalidate-locales.ts` — invalidação completa do cache de localidades (memória + Data Cache + CDN Vercel + home).
- `upload-plan-client.ts` — cliente de upload em 3 etapas com barra de progresso (`XMLHttpRequest` `upload.onprogress`).
- `strapi.ts` — adicionado `LOCALES_CACHE_TAG`, `clearLocalesMemoryCache()` e marcador de versão (`updated_at:desc`) para sincronizar o cache em memória entre instâncias serverless.

### Route Handlers (`next/src/app/api/`)
- `POST /api/upload-plan/presign` — gera `{ uploadUrl, key }` com `Content-Type` e `Content-Length` assinados.
- `POST /api/upload-plan` — confirma objeto no R2 e cria `envio-plano` no Strapi.
- `POST /api/revalidate` — revalida o cache do mapa (aceita `REVALIDATE_SECRET` ou JWT válido do painel).
- `GET /api/admin/envios/preview-url` — devolve URL pré-assinada de GET (5 min) para visualização do PDF pendente no painel.
- `POST /api/admin/envios/aprovar` — baixa PDF do R2, faz upload no Strapi (`/upload`), atualiza `locales/:id` (`plan`, `is_law`, `plano_origem: null`), marca `envio-plano` como `aprovado` e chama `revalidateLocales()`.
- `GET /api/locales` — adicionado header `Vercel-Cache-Tag: locales`.

### UI (`next/src/components/consulta-publica/`)
- `UploadPlanoLocaleField.tsx` — seletor de município/estado com busca em `/api/locales?q=...` e verificação de plano existente (usado quando `UploadPlano` é renderizado fora de uma localidade específica, como na barra lateral do mapa).
- `UploadPlano.tsx` — atualizado para limite de 50 MB, barra de progresso de upload, alerta e checkbox obrigatório de ciência de substituição quando a localidade já possui plano, e honeypot anti-spam.
- `UploadPlanoDrawer.tsx` — passa `localeId`, `localeName` e `hasPlan` para `UploadPlano`.
- `PainelMunicipal.tsx` — exibe o botão **"Enviar versão atualizada"** também quando a localidade já possui plano publicado.

## Pendências de configuração / deploy

- Configurar variáveis de ambiente na Vercel (`next/`): `R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `STRAPI_SERVICE_IDENTIFIER`, `STRAPI_SERVICE_PASSWORD`, `REVALIDATE_SECRET`, `PAINEL_CMS_ORIGINS`.
- Subir o content-type `envio-plano` e o `bootstrap.js` atualizado no servidor Strapi (ver `docs/progresso-cms/modulo-envios-planos.md`).
