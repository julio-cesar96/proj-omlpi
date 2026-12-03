# Fix: "Alterar minha senha" retornando 500

**Data:** 2026-12-02  
**Branch:** `feature/cms-redesign`  
**Tipo:** bugfix (nova rota customizada no Strapi, sem migração de schema)

---

## Problema

O modal **Alterar minha senha** (Topbar do painel) chamava `PUT /users/me`. No
Strapi v3.3.3 essa rota não existe — o plugin `users-permissions` só expõe
`GET /users/me`. A requisição caía em `PUT /users/:id` com `id = "me"` e o
Postgres falhava:

```
error: invalid input syntax for type integer: "me"
PUT /users/me (44 ms) 500
```

Confirmado em produção (`docker logs omlpi_strapi`) e na listagem de rotas do
plugin instalado (`node_modules/strapi-plugin-users-permissions/config/routes.json`).
A troca de senha pelo próprio usuário nunca funcionou em produção.

---

## Decisões

- **Rota customizada `PUT /minha-senha`** em `omlpi-cms/api/minha-senha`, no
  mesmo padrão de `role-lookup`/`midiateca-publica`. Não foi criado
  `PUT /users/me` por extensão do plugin para evitar conflito de ordem com
  `PUT /users/:id` e o merge de `routes.json` de extensões no v3.
- **Descartado** liberar `user.update` para Editor/Revisor e chamar
  `PUT /users/:id`: daria a qualquer usuário logado poder de alterar qualquer
  usuário, inclusive o próprio perfil.
- **Exige senha atual.** O controller só lê `senhaAtual`/`novaSenha` do corpo e
  só altera `password` do usuário do JWT. Hash via `services.user.edit()` do
  próprio plugin (bcrypt).
- **Erros de validação respondem 400**, nunca 401 — `apiFetch` trata 401 como
  sessão expirada e desloga.
- **Permissão via bootstrap** (`enableMinhaSenhaPermissions`), idempotente,
  para todos os roles exceto Public.

---

## O que foi implementado

| Arquivo | Mudança |
|---|---|
| `omlpi-cms/api/minha-senha/config/routes.json` | [NOVO] `PUT /minha-senha` → `minha-senha.update` |
| `omlpi-cms/api/minha-senha/controllers/minha-senha.js` | [NOVO] valida senha atual, mínimo 8 chars, nova ≠ atual, `provider = local` |
| `omlpi-cms/config/functions/bootstrap.js` | [MODIFY] `enableMinhaSenhaPermissions()` |
| `painel-cms/src/hooks/usuarios/useUsuarioMutations.ts` | [MODIFY] `alterarMinhaSenha` chama `/minha-senha` com `{ senhaAtual, novaSenha }` |
| `painel-cms/src/components/usuarios/AlterarSenhaModal.tsx` | [MODIFY] campo "Senha atual" (foco inicial), validação nova ≠ atual |
| `painel-cms/src/components/layout/Topbar.tsx` | [MODIFY] `onSave(senhaAtual, novaSenha)` |

Verificação local: `painel-cms` — `npm run build` ✅, `npm run lint` ✅ (só
avisos pré-existentes em outros arquivos). Arquivos do Strapi carregam sem erro
de sintaxe; comportamento só verificável após deploy (não há Strapi local).

---

## Protocolo de deploy

**Ordem importa:** Strapi primeiro, painel depois. Enquanto o painel antigo
estiver no ar, o modal continua dando 500 (como já acontecia).

### Etapa 0 — Backup (no servidor)

```bash
docker exec strapi_pg_db sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' > /root/backup_strapi_$(date +%Y%m%d_%H%M).sql
```

### Etapa 1 — Confirmar a pasta montada no container (no servidor)

```bash
docker inspect omlpi_strapi --format '{{range .Mounts}}{{.Source}} -> {{.Destination}}{{"\n"}}{{end}}'
```

A origem montada em `/srv/app` é a pasta do Strapi em produção (deploys
anteriores usaram `/root/strapi-prod`). Abaixo, `PASTA_STRAPI` = essa origem.

### Etapa 2 — Comparar o bootstrap antes de sobrescrever

Do Mac, enviar para um arquivo temporário e comparar no servidor:

```bash
scp omlpi-cms/config/functions/bootstrap.js <servidor>:/tmp/bootstrap.novo.js
ssh <servidor> 'diff PASTA_STRAPI/config/functions/bootstrap.js /tmp/bootstrap.novo.js'
```

O diff deve mostrar **apenas** a função `enableMinhaSenhaPermissions` e a
chamada dela. Qualquer outra diferença = produção divergiu do repositório;
parar e reconciliar antes de seguir.

### Etapa 3 — Copiar os arquivos (do Mac)

```bash
scp -r omlpi-cms/api/minha-senha <servidor>:PASTA_STRAPI/api/
scp omlpi-cms/config/functions/bootstrap.js <servidor>:PASTA_STRAPI/config/functions/bootstrap.js
# só depois de confirmar JWT_SECRET no PASTA_STRAPI/.env — sem ele o Strapi não sobe
scp omlpi-cms/extensions/users-permissions/config/jwt.js <servidor>:PASTA_STRAPI/extensions/users-permissions/config/jwt.js
```

### Etapa 4 — Reiniciar e conferir logs (no servidor)

```bash
docker restart omlpi_strapi
docker logs -f omlpi_strapi 2>&1 | grep -iE "minha-senha|error|bootstrap"
```

Esperado: uma linha `Permissão criada: minha-senha.update (<role>)` por role
não-Public e nenhum erro. `Ctrl+C` sai do log.

### Etapa 5 — Teste rápido

```bash
# Sem token: deve responder 403 (Public não tem permissão)
curl -s -o /dev/null -w "%{http_code}\n" -X PUT https://omlpi-strapi.rnpiobserva.org.br/minha-senha
```

### Etapa 6 — Painel

Deploy do `painel-cms` na Vercel (fluxo normal). Depois, no painel:
**Alterar minha senha** → senha atual errada deve mostrar "Senha atual
incorreta." sem deslogar; senha atual certa troca a senha e desloga.

---

## Pendências

- ~~**`JWT_SECRET` em produção**~~ — **resolvido em 2026-12-02.** Produção usava o
  segredo de fallback versionado em `extensions/users-permissions/config/jwt.js`
  (repositório público desde 2026-07-15): qualquer pessoa podia forjar JWT de
  qualquer usuário. Rotacionado criando `JWT_SECRET` em `/root/strapi-prod/.env`
  (chmod 600) + `docker restart omlpi_strapi`. Validado: JWT assinado com o
  segredo antigo para um usuário existente → 401; com o novo → 200.
  No repositório, `jwt.js` deixou de ter fallback (Strapi não sobe sem a
  variável) e `.env.example` documenta `JWT_SECRET`. Novo `jwt.js` publicado
  junto com o deploy de `/minha-senha` em 2026-12-02.
- ~~**Auditoria de abuso** do segredo vazado~~ — **feita em 2026-12-02**, sem
  sinal de abuso. Ver `auditoria-segredo-jwt.md`.
- ~~**Deploy**~~ — Strapi e painel publicados e testados em 2026-12-02.
- Recuperação de senha por e-mail continua fora do escopo — ver
  `docs/SUPORTE_SENHA_USUARIOS.md`.
