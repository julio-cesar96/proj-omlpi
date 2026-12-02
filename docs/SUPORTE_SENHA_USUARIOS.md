# Suporte — redefinição de senha de usuários do painel

Procedimento operacional para quando um usuário do painel (`painel-cms`) esquece a senha ou não consegue entrar. Registrado em 2026-12-02, após redefinir a senha de `observa@primeirainfancia.org.br`.

## Contexto

- O login do painel usa o plugin nativo `users-permissions` do Strapi v3.3.3 (`POST /auth/local`). As contas ficam na tabela `users-permissions_user` do Postgres do Strapi — **não** confundir com `strapi_administrator`, que são as contas do `/admin` do Strapi.
- **Não existe recuperação de senha por e-mail.** O Strapi tem os endpoints nativos (`/auth/forgot-password`, `/auth/reset-password`), mas não há provedor de e-mail configurado no `omlpi-cms` nem telas correspondentes no painel. Implementar isso é escopo novo (depende do cliente: conta em serviço de e-mail + DNS SPF/DKIM).
- O Strapi compara a senha com `bcryptjs`; basta gravar um hash bcrypt válido na coluna `password`. Não é preciso reiniciar o Strapi.

## Caminho 1 — pelo painel (preferencial)

Requer alguém logado com perfil **Admin**.

1. Painel → **Usuários** → abrir o usuário.
2. **Redefinir senha** → confirmar.
3. Copiar a senha temporária exibida (aparece uma única vez) e enviá-la ao usuário por canal seguro.

Implementação: `redefinirSenha` em `painel-cms/src/hooks/usuarios/useUsuarioMutations.ts` (`PUT /users/:id`).

## Caminho 2 — pelo Strapi Admin

`/admin` de produção (HTTP Basic Auth do Nginx + login de administrador do Strapi) → **Content Manager → Users** (users-permissions) → abrir o registro → preencher `password` → **Save**. O Strapi gera o hash.

## Caminho 3 — via SSH, direto no banco

Usar quando ninguém tem acesso Admin ao painel nem ao `/admin`.

Containers em produção: `omlpi_strapi` (Strapi) e `strapi_pg_db` (Postgres do Strapi). O `docker-compose.yml` de produção fica no diretório indicado por:

```bash
docker inspect omlpi_strapi --format '{{ index .Config.Labels "com.docker.compose.project.working_dir" }}'
```

### 1. Conferir o usuário (somente leitura)

```bash
docker exec -it strapi_pg_db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
SELECT u.id, u.email, r.name AS perfil, u.provider, u.blocked, u.confirmed
FROM \"users-permissions_user\" u
LEFT JOIN \"users-permissions_role\" r ON r.id = u.role
WHERE lower(u.email) = '\''EMAIL_DO_USUARIO'\'';"'
```

Esperado: 1 linha, `provider = local`. O Strapi busca o e-mail em minúsculas.

### 2. Gerar o hash e gravar (um único comando, já confirmado)

Senha sem aspas simples. Trocar `SENHA_NOVA` e `EMAIL_DO_USUARIO`:

```bash
NOVO_HASH=$(docker exec omlpi_strapi node -e "console.log(require('bcryptjs').hashSync('SENHA_NOVA', 10))")

docker exec -i strapi_pg_db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<SQL
UPDATE "users-permissions_user"
SET password = '$NOVO_HASH', blocked = false, confirmed = true
WHERE lower(email) = 'EMAIL_DO_USUARIO';
SQL
```

Resposta esperada: `UPDATE 1`. Se `bcryptjs` não for encontrado, usar `require('strapi-plugin-users-permissions/node_modules/bcryptjs')`.

### 3. Verificar

```bash
HASH=$(docker exec strapi_pg_db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "SELECT password FROM \"users-permissions_user\" WHERE lower(email) = '\''EMAIL_DO_USUARIO'\''"')

docker exec omlpi_strapi node -e "console.log(require('bcryptjs').compareSync(process.argv[1], process.argv[2]))" 'SENHA_NOVA' "$HASH"
```

Deve imprimir `true`. Em seguida, `history -c` para apagar a senha do histórico do shell.

### Armadilhas

- **Transação esquecida:** se o `UPDATE` for feito dentro do `psql` interativo após um `BEGIN`, o prompt fica `banco=*#` (o `*` indica transação aberta). Sem `COMMIT;` a mudança é descartada ao sair e o login continua falhando com `Identifier or password invalid.` O comando do passo 2 evita isso (autocommit).
- A mensagem `Identifier or password invalid.` é a mesma para usuário inexistente, `provider` diferente de `local` e senha errada — usar o passo 3 para isolar.
- Nunca colar senha ou hash em chat, ticket ou print.

## Problema conhecido — "Alterar minha senha" retorna 500

O modal **Alterar minha senha** (Topbar) chama `PUT /users/me` (`alterarMinhaSenha` em `useUsuarioMutations.ts`). No Strapi v3.3.3 essa rota não existe — só `GET /users/me`. A requisição cai em `PUT /users/:id` com `id = "me"` e o Postgres falha:

```
error: invalid input syntax for type integer: "me"
PUT /users/me (44 ms) 500
```

Confirmado em produção em 2026-12-02 (`docker logs omlpi_strapi`).

**Correção:** rota customizada `PUT /minha-senha` (`omlpi-cms/api/minha-senha`), que só troca a senha do próprio usuário mediante a senha atual, + campo "Senha atual" no `AlterarSenhaModal`. Detalhes e protocolo de deploy em `docs/progresso-cms/fix-alterar-minha-senha.md`. Enquanto o deploy não for feito, usar os caminhos 1–3 acima.
