# Fix: mensagens de erro genéricas no painel

**Data:** 2026-12-02  
**Branch:** `feature/cms-redesign`  
**Tipo:** bugfix (só `painel-cms`, sem mudança no Strapi)

---

## Problema

- Erros do Strapi chegavam ao usuário em inglês ("An internal server error occurred", "Forbidden").
- Erros do `users-permissions` (login, criar/editar usuário) vêm em formato aninhado
  (`message[0].messages[0]`) que os hooks não liam — "e-mail já em uso" virava mensagem genérica.
- Falha de rede aparecia como "Failed to fetch".
- O 403 ao excluir FAQ mostrava instruções técnicas do Strapi Admin ao usuário final.
- Salvar/publicar/arquivar/duplicar plano e salvar localidade **engoliam o erro**: o drawer
  ficava aberto sem nenhuma mensagem.
- Cada hook repetia o mesmo parse (`res.json().catch(...)` + `err.message || '...'`).

## Decisões

- **Tradução central em `src/lib/erros.ts`**: mensagem final = `"<contexto> <motivo>"`
  (ex.: "Erro ao criar usuário. Este e-mail já está em uso por outro usuário.").
- Motivo, em ordem: id conhecido do `users-permissions` → campos de `ValidationError` →
  mensagem própria em português (status < 500, fora da lista de textos em inglês do
  Strapi) → mensagem por status HTTP.
- 5xx nunca repassa texto do servidor; 413/502/504 do Nginx (HTML) caem na mensagem por status.
- Falha de rede tratada em `apiFetch`, `loginUser` e no upload via XHR.

## O que foi implementado

| Arquivo | Mudança |
|---|---|
| `src/lib/erros.ts` | [NOVO] `mensagemDeErro`, `motivoDoErro`, `comporMensagem`, `textoDoErro`, `MENSAGEM_SEM_CONEXAO` |
| `src/lib/api.ts` | falha de rede → `MENSAGEM_SEM_CONEXAO` |
| `src/lib/auth.ts` | login usa a tradução central (ex.: "E-mail ou senha incorretos.") |
| `src/lib/upload.ts` | erro e falha de rede do upload via tradução central |
| `src/hooks/**` (31 arquivos) | `throw new Error(await mensagemDeErro(res, '<contexto>'))` no lugar do parse manual |
| `src/hooks/faqs/useFaqMutations.ts` | removida a mensagem técnica de 403 |
| `src/pages/Planos.tsx`, `src/pages/Localidades.tsx` | `comAvisoDeErro`: mostra o motivo no toast e repassa o erro (drawer não fecha) |

## Verificação

- `npm run build` ✅; `npm run lint` ✅ (só avisos pré-existentes).
- `erros.ts` compilado isoladamente e testado contra os formatos reais observados em produção
  (login inválido, 500, e-mail em uso, 403, 400 de controller próprio, `ValidationError`, 413, 502).

## Pendências

- Os `catch (_) {}` do `PlanoDrawer`/`LocaleDrawer` seguem vazios — agora o aviso sai pela página;
  migrar para exibição de erro dentro do drawer fica para quando esses componentes forem tocados.
- Mensagens de leitura (queries) usam o mesmo helper, mas várias telas exibem estado de erro
  próprio e não mostram `error.message` — não alterado.
