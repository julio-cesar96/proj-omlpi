# Fix — Tailwind desligado no painel + seta dos selects

## Problema

1. **Tailwind não gerava CSS.** O painel tem `tailwindcss@4` e `@tailwindcss/postcss` instalados e um `tailwind.config.js` (formato v3, com o preset de `packages/tailwind-config`), mas:
   - `postcss.config.js` estava **vazio** (0 bytes);
   - nenhum CSS fazia `@import` do Tailwind.

   Resultado: todo `className` utilitário era ignorado desde o commit `16ab8bc` ("style: usando tailwind"). Afetava `ConfirmDialog`, `MediaPickerModal`, `SingleTypeFormStates`, `EditorialBadge`, `Toggle`, `RichTextEditor` e foi a causa do botão "Baixar todos" sair sem estilo na 1ª versão. Os fixes inline recentes do Toast e do Avatar eram contornos desse mesmo problema.

2. **Seta dos `<select>`:** a seta nativa do navegador fica colada na borda direita e ignora o `padding`. Em `ConfiguracoesSiteInfoCard`, `appearance: none` removia a seta sem pôr outra no lugar, e o campo nem parecia um select.

## O que foi feito

### Tailwind (`painel-cms/`)
- `postcss.config.js`: plugin `@tailwindcss/postcss` (ESM, o pacote é `"type": "module"`).
- `src/styles/index.css`: Tailwind v4 **sem o preflight**, em camadas:
  ```css
  @layer theme, base, components, utilities;
  @import 'tailwindcss/theme.css' layer(theme);
  @import './tokens.css' layer(base);
  @import './base.css' layer(base);
  @import 'tailwindcss/utilities.css' layer(utilities);
  @config '../../tailwind.config.js';
  ```
  - **Sem preflight:** o painel já tem o próprio reset (`base.css`); o preflight mudaria margens, títulos e botões de todas as telas.
  - **`tokens.css`/`base.css` na camada `base`:** sem isso, o reset unlayered (`button { background: none; padding: 0 }`) venceria as utilities (CSS fora de camada tem prioridade sobre camadas). Estilos inline continuam vencendo tudo.
  - **Tokens do projeto vencem os padrões do Tailwind** (`base` vem depois de `theme`): ex. `--radius-sm` = 10px e `--shadow-lg` do projeto, não os do Tailwind.
  - `@config` reaproveita o `tailwind.config.js` existente (preset compartilhado: `bg-primary`, `text-muted-foreground`, `border-border`, `rounded`, `font-heading`...).
- Verificado no CSS gerado: `.bg-card`, `.bg-primary`, `.text-muted-foreground`, `.border-border`, `.rounded{border-radius:var(--radius)}`, `.font-heading`, `.hover:bg-muted`, arbitrários (`z-[1000]`, `shadow-[var(--shadow-lg)]`). Nenhuma classe própria do projeto colide com utilitários.

### Selects
- Novo `components/ui/Select.tsx`: troca direta de `<select>` por `<Select>` (mesmas props e `style`), com `appearance: none` + `ChevronDown` a 12px da borda (8px com `compacto`). Largura/flex/margens do `style` vão para o contêiner.
- Aplicado nos 8 selects do painel:
  `localidades/FiltroSelect` (UF e Tipo), `configuracoes/ConfiguracoesSiteInfoCard` (2), `elabore-plano/ElaborePlanoImagePositionField`, `faqs/FaqModal`, `midiateca/MediaFilterBar`, `planos/PlanoDrawer`, `textos/RichTextEditor` (`compacto`).

## Verificação
- `npm run build` e `npm run lint` ok (avisos de lint anteriores, não relacionados).
- **Conferência visual pendente** (precisa de login): diálogo de confirmação (ex.: excluir um FAQ), seletor de mídia (Início/Banner), badges editoriais e toggles (Planos), estados de carregamento/erro dos singleTypes, editor de texto e os 8 selects.

## Pendências
- Os componentes migrados para Tailwind no `16ab8bc` nunca foram vistos com o Tailwind ativo; se algum ficar estranho, ajustar as classes dele (não desligar o Tailwind).
