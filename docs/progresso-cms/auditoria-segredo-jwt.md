# Auditoria: abuso do segredo JWT vazado + deploy de `/minha-senha`

**Data:** 2026-12-02
**Tipo:** auditoria de segurança (somente leitura) + correções de configuração em produção + deploy

Contexto: o Strapi de produção assinava os JWT do painel com o segredo de
fallback versionado em `extensions/users-permissions/config/jwt.js`, público no
GitHub desde 2026-07-15. O segredo foi rotacionado em 2026-12-02 (ver
`fix-alterar-minha-senha.md`). Esta auditoria verifica se a falha foi abusada
no período.

---

## Conclusão

**Nenhum sinal de abuso encontrado.** Todas as escritas registradas e todas as
alterações no banco no período foram identificadas como da equipe.

A auditoria encontrou **duas falhas mais graves que o segredo vazado**, ambas
exploráveis sem token algum, fechadas no mesmo dia (ver "Falhas encontradas").

---

## Escopo e fontes

| Fonte | Período coberto |
|---|---|
| `docker logs omlpi_strapi` (rotas + status, sem IP) | 2026-08-21 → 2026-12-02 |
| Nginx `access.log*` (IP + rota + status) | 2026-11-18 → 2026-12-02 (rotação de 14 dias) |
| Banco atual (`created_at`/`updated_at`/`created_by`/`updated_by`) | todo o período |
| Backups `pg_dump` em `/root` | 2026-08-04 → 2026-08-19 (8 arquivos) |

Cópias dos logs preservadas em `/root/auditoria/` no servidor. Toda consulta ao
banco foi feita com `PGOPTIONS='-c default_transaction_read_only=on'`.

**Limites:** de 2026-07-15 a 2026-08-21 não há log de requisições (só o estado
do banco); o Strapi v3 apaga registros fisicamente, então exclusões só são
detectáveis por log ou por comparação com backup; uma alteração revertida por
cima não deixa rastro. O Strapi Community não tem log de auditoria.

---

## Verificações e resultados

| Verificação | Resultado |
|---|---|
| `ADMIN_JWT_SECRET` (o `config/server.js` também tem fallback versionado) | Produção define a variável com outro valor (fora do `.env`) — **não exposto** |
| `users-permissions_user` | 3 usuários, todos da equipe; nenhum criado ou promovido de forma inesperada. Alterações de hoje no id 1 (SQL manual) e id 2 (via API) confirmadas pelo desenvolvedor |
| `strapi_administrator` | 6 contas, todas já existentes no backup de 2026-08-04; nenhuma nova |
| Uploads desde 2026-07-15 | Só `.pdf`, `.png`, `.jpg`/`.jpeg`; nenhum HTML/SVG/script |
| Exclusões (backup de 2026-08-19 × banco atual) | Só `guias` id 5, apagada em 2026-08-25 pela equipe |
| Escritas 2xx no log do Strapi (2026-08-21 → hoje) | Todas identificadas: sessões de edição, importação em massa de planos (2026-08-24), edições via `/admin` e logins no `/admin` (2026-12-01/02) — equipe |
| Escritas 2xx no Nginx (2026-11-18 → hoje) | `/v2/upload_plan` (API Perl, chamado pelo site na Vercel) e `PUT /users/2` (desenvolvedor). IPs que escreveram sem login = scanners recebendo 4xx |
| Alterações 2026-07-15 → 2026-08-21 (sem log) | Compatíveis com a fase de montagem: usuários, planos, faqs, categorias, tags, uploads de teste, permissões do admin |
| Templates de e-mail e `grant` do users-permissions | Valores padrão, sem adulteração |

---

## Falhas encontradas e corrigidas (2026-12-02, via `/admin`)

1. **Role Public com escrita** em `guias` e `sobre` (create/update/delete) e
   `elabore-planos` (update/delete): qualquer pessoa, sem token, podia alterar ou
   apagar essas seções. Pelos backups, ativada entre 2026-08-17 e 2026-08-19
   (guias/sobre) e em 2026-08-21 (elabore-planos), durante a montagem dos
   módulos. **Corrigido:** desmarcadas as ações de escrita do Public; leitura
   (`find`/`findone`/`count`) mantida.
2. **Registro aberto** (`allow_register: true`, sem confirmação de e-mail,
   role padrão Authenticated). Combinado com a falha 3, permitia a qualquer
   pessoa criar conta e se promover. **Corrigido:** "Ativar registro de
   usuários" = OFF.

Efeito colateral corrigido: o role **Administrador** não tinha permissão em
`guias`/`sobre`/`elabore-planos` (o `bootstrap.js` não as concede). Liberado
manualmente em `/admin` → Papéis → Administrador; edição de Guia testada no
painel com sucesso.

---

## Deploy de `/minha-senha` + novo `jwt.js`

Seguido o protocolo de `fix-alterar-minha-senha.md`:

- Backup `pg_dump` e cópia dos logs antes do restart; arquivos anteriores
  guardados em `/root/auditoria/rollback/`.
- Diffs conferidos: `bootstrap.js` só com `enableMinhaSenhaPermissions`;
  `jwt.js` só com a remoção do fallback.
- Strapi subiu sem erro com o `jwt.js` sem fallback (confirma `JWT_SECRET`
  carregado do `.env`).
- `minha-senha.update` ativa para Authenticated, Administrador, Editor e
  Revisor; desativada para Public. `PUT /minha-senha` sem token → `403`.
- Painel publicado na Vercel (push de `main`); fluxo "Alterar minha senha"
  testado com senha errada e certa — OK.

---

## Pendências

- **Strapi de produção roda em modo `develop`**: reinicia a cada arquivo
  alterado (4 boots durante o deploy) e mantém o Content-Type Builder ativo.
  Avaliar migrar para `strapi start` com build do admin.
- **Role Authenticated com poder total sobre usuários e uploads**
  (`user.create/update/destroy/destroyall`, `upload.updatesettings`). Hoje só o
  usuário id 1 tem esse role e o registro está fechado, mas qualquer
  credencial Authenticated equivale a administrador. Revisar e mover o id 1
  para um role adequado.
- **Permissões do Administrador em guias/sobre/elabore-planos** foram ajustadas
  à mão; não estão no `bootstrap.js`. Editor e Revisor seguem sem acesso a
  essas seções — definir com o cliente.
- ~~**`config/server.js` com fallback versionado de `ADMIN_JWT_SECRET`**~~ —
  **removido do código em 2026-12-03** (mesmo padrão do `jwt.js`: sem a
  variável o Strapi não sobe); `.env.example` documenta `ADMIN_JWT_SECRET`.
  Publicado em produção em 2026-12-03 (diff conferido, Strapi recarregou sem
  erro; cópia anterior em `/root/auditoria/rollback/server.js`).
- **Bootstrap não idempotente para `findOne`**: a cada boot cria
  `categoria/plano/faq/pagina-institucional.findOne` (o Strapi guarda ações em
  minúsculas e remove a versão camelCase no boot). Inofensivo, mas gera
  escrita a cada inicialização.
- **Contas antigas no `/admin` nativo** (fornecedor anterior e e-mails
  pessoais) seguem ativas — decisão do cliente sobre quem mantém acesso.
- Link de redefinição de senha em `plugin_users-permissions_advanced` ainda
  aponta para o domínio antigo.
