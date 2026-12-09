# Feature — "Baixar todos" os planos (Localidades & Planos)

Demanda de um usuário específico: baixar de uma vez o PDF do plano de todas as localidades.

## Decisões

- **Abordagem A — ZIP pré-gerado** (descartadas: streaming sob demanda e ZIP no navegador). Motivos:
  - Volume medido em produção (dez/2026): **1.662 localidades com plano** (1.651 municípios + 11 estados), **≈ 4,95 GB**, média 3 MB, máx. 58 MB. Todos `provider: local`, em `/uploads/`.
  - Os PDFs mudam poucas vezes por mês. Um arquivo estático permite **retomar o download** (Range → `206`), não prende o único processo Node do Strapi a cada clique e não depende de timeouts do Nginx que não estão no repositório.
- **Público**, como os PDFs individuais. Planos com `hide_plan = true` ficam de fora (hoje são 0).
- **Atualização:** cron diário às 06:00 UTC (03:00 de Brasília), que **só regenera se algo mudou**. A verificação usa uma impressão digital SHA-1 de localidade, nome, UF, tipo, código IBGE, `is_law`, id/url/`updated_at` do arquivo e versão do formato. Na prática o custo é de uma geração semanal, com atraso máximo de 24 h.
- **Local:** `public/uploads/pacotes/`. Fica sob `/uploads/` porque é a rota que já respondeu `206 Partial Content` em produção. Esses arquivos não são registros da biblioteca de mídia, então não aparecem na Midiateca.
- **Formato:** ZIP sem compressão (`store`, porque PDF já é comprimido) e ZIP64 automático acima de 4 GB (`archiver@5.3.2`, testado no container Node 14.15.0). Estrutura `UF/<cod_ibge>-<Nome>.pdf` (havia 110 nomes de arquivo repetidos entre localidades) + `indice.csv` (`;`, UTF-8 com BOM, para abrir no Excel em pt-BR).
- **Troca atômica:** gera em `.zip.tmp` e só depois faz `rename`. Quem está baixando o ZIP antigo não é afetado.

## O que foi implementado

```
omlpi-cms/
├── package.json                           # [MODIFY] dependência archiver 5.3.2
├── api/locales/services/zip-planos.js     # [NEW] gerador (gerarSeNecessario / gerarSeAusente)
└── config/
    ├── server.js                          # [MODIFY] cron.enabled (env CRON_ENABLED, padrão true)
    └── functions/
        ├── cron.js                        # [MODIFY] '0 6 * * *' → gerarSeNecessario()
        └── bootstrap.js                   # [MODIFY] gera em 2º plano na subida se o pacote não existe
painel-cms/src/
├── lib/strapi.ts                          # [MODIFY] tipo ZipPlanosInfo
├── hooks/localidades/useZipPlanosInfo.ts  # [NEW] lê /uploads/pacotes/planos-localidades.json (404 → null)
├── components/localidades/BaixarTodosButton.tsx  # [NEW] pílula (padrão Midiateca) + botão primário (padrão "Novo plano"); desabilitado (com tooltip) enquanto o ZIP não existe
├── components/localidades/FiltroSelect.tsx       # [NEW] select dos filtros com seta própria (a nativa ficava colada na borda)
├── components/localidades/LocaleFilterBar.tsx    # [MODIFY] selects UF/Tipo passam a usar FiltroSelect
└── pages/Localidades.tsx                  # [MODIFY] botão no cabeçalho, alinhado como em Planos
```

Arquivos gerados no servidor:
- `/uploads/pacotes/planos-localidades.zip`
- `/uploads/pacotes/planos-localidades.json` — `{ versao_formato, gerado_em, url, total_arquivos, arquivos_ausentes, tamanho_bytes, impressao_digital }`

Um plano cujo arquivo não existe no disco não derruba a geração. Ele fica registrado no log (`[zip-planos]`) e aparece no `indice.csv` com `situacao = arquivo ausente no servidor`.

## Verificações feitas

- Gerador executado localmente com `strapi` simulado + 43 localidades reais (40 com PDF, 3 sem arquivo): `unzip -t` sem erros, entradas `Stored 0%`, índice correto, segunda execução retornou `sem-mudancas`.
- `npm run build` e `npm run lint` no `painel-cms`: ok (os avisos de lint são anteriores, de `PlanoDrawer.tsx`).
- **Não testado localmente:** ZIP64 acima de 4 GB (sem espaço na máquina de desenvolvimento) → validado no servidor com `unzip -t` (passo 6 abaixo).

## Implantação no servidor (SSH)

São 7 passos. Cada um diz **onde** rodar (seu computador ou servidor), **o que** colar e **o que** deve aparecer. Se algo sair diferente do esperado, pare naquele passo.

### Passo 1 — Enviar os arquivos para o servidor
**Onde:** terminal do **seu computador**, na pasta `proj-omlpi`.

```bash
scp omlpi-cms/api/locales/services/zip-planos.js omlpi-cms/config/server.js omlpi-cms/config/functions/cron.js omlpi-cms/config/functions/bootstrap.js root@observa.vps-kinghost.net:/tmp/
```

**Esperado:** 4 linhas, uma por arquivo, terminando em `100%`.

### Passo 2 — Entrar no servidor e fazer backup
**Onde:** entre com `ssh root@observa.vps-kinghost.net` e rode **no servidor**:

```bash
cd /root/strapi-prod
mkdir -p /root/backup-zip-planos
cp -a config/server.js config/functions/cron.js config/functions/bootstrap.js package.json /root/backup-zip-planos/
cp -a package-lock.json yarn.lock /root/backup-zip-planos/ 2>/dev/null
ls /root/backup-zip-planos
```

**Esperado:** a lista mostra `bootstrap.js cron.js package.json server.js` (e `package-lock.json`/`yarn.lock` se existirem).

### Passo 3 — Conferir se produção está igual ao repositório
**Onde:** servidor, **dentro de `/root/strapi-prod`** (não rode `cd ..`).

```bash
cd /root/strapi-prod
diff config/server.js /tmp/server.js
diff config/functions/cron.js /tmp/cron.js
diff config/functions/bootstrap.js /tmp/bootstrap.js
```

**Esperado:** só linhas começando com `>` (linhas novas): o bloco `cron: { enabled ... }`, o agendamento `'0 6 * * *'` e o `setImmediate(...)` no fim do bootstrap.
**Se aparecer alguma linha começando com `<`:** produção tem algo que o repositório não tem. **Não continue**; mande a saída.

### Passo 4 — Instalar o archiver
**Onde:** servidor. Primeiro descubra qual gerenciador o Strapi usa:

```bash
ls node_modules/.yarn-integrity
```

- **Se o arquivo existir** (aparece o nome dele):
  ```bash
  docker exec -w /srv/app omlpi_strapi yarn add archiver@5.3.2 --exact
  ```
- **Se aparecer `No such file or directory`:**
  ```bash
  docker exec -w /srv/app omlpi_strapi npm install archiver@5.3.2 --save-exact
  ```

Depois, confirme:

```bash
docker exec -w /srv/app omlpi_strapi node -e "require('archiver'); console.log('archiver ok')"
```

**Esperado:** `archiver ok`. Avisos `npm WARN deprecated` e "2 moderate vulnerabilities" são normais (explicado em "Desvios e pendências").

### Passo 5 — Colocar os arquivos novos no lugar e reiniciar
**Onde:** servidor.

```bash
cp /tmp/zip-planos.js api/locales/services/zip-planos.js
cp /tmp/server.js config/server.js
cp /tmp/cron.js config/functions/cron.js
cp /tmp/bootstrap.js config/functions/bootstrap.js
docker restart omlpi_strapi
```

**Esperado:** `omlpi_strapi`.

### Passo 6 — Acompanhar a geração do ZIP
**Onde:** servidor.

```bash
docker logs -f --since 2m omlpi_strapi 2>&1 | grep --line-buffered zip-planos
```

**Esperado**, em sequência (pode levar de 1 a 10 minutos):
1. `[zip-planos] Gerando ZIP com 1662 planos...`
2. `[zip-planos] ZIP gerado: 1662 arquivos, 4.95 GB, 180s.` (números aproximados)

Quando aparecer a linha 2, aperte **Ctrl+C** (só sai do log, o Strapi continua rodando).
**Se aparecer `Falha ao gerar o ZIP`:** copie as linhas e mande.

### Passo 7 — Validar
**Onde:** servidor. Cole tudo de uma vez:

```bash
cat public/uploads/pacotes/planos-localidades.json
unzip -t public/uploads/pacotes/planos-localidades.zip | tail -1
curl -s -o /dev/null -w "inicio: %{http_code}\n" -r 0-99 https://omlpi-strapi.rnpiobserva.org.br/uploads/pacotes/planos-localidades.zip
curl -s -o /dev/null -w "fim: %{http_code} em %{time_total}s\n" -r 4000000000-4000000099 https://omlpi-strapi.rnpiobserva.org.br/uploads/pacotes/planos-localidades.zip
```

**Esperado:**
- O JSON com `total_arquivos` perto de 1662 e `arquivos_ausentes` (idealmente 0).
- `No errors detected in compressed data of ...` (leva ~1 minuto). Se aparecer `unzip: command not found`, troque essa linha por `python3 -m zipfile -t public/uploads/pacotes/planos-localidades.zip && echo OK`.
- `inicio: 206`
- `fim: 206 em ...s` (até alguns segundos é aceitável)

Pronto. A partir daqui o cron roda sozinho toda madrugada e o botão fica ativo no painel assim que o deploy do `painel-cms` na Vercel estiver no ar.

### Se precisar desfazer
**Onde:** servidor.

```bash
cd /root/strapi-prod
cp -a /root/backup-zip-planos/server.js config/server.js
cp -a /root/backup-zip-planos/cron.js config/functions/cron.js
cp -a /root/backup-zip-planos/bootstrap.js config/functions/bootstrap.js
rm -f api/locales/services/zip-planos.js
rm -rf public/uploads/pacotes
docker restart omlpi_strapi
```

O `archiver` pode continuar instalado; sozinho ele não faz nada. Sem o pacote, o botão volta a ficar desabilitado no painel.

## Resultado da implantação (09/12/2026)

- 1ª geração: **1.662 arquivos, 4,95 GB (4.952.503.885 bytes), 0 ausentes, 78 s**.
- `Range` no início: `206`. `Range` perto do fim (4 GB): `206` em **36,6 s** → o Strapi lê o arquivo desde o começo para atender o Range. Download normal (uma requisição) não é afetado; só a retomada fica lenta e pode bater no `proxy_read_timeout` do Nginx (padrão 60 s) em discos mais lentos. Ver pendência sobre servir pelo Nginx.
- **O Strapi de produção roda em modo `develop`** (auto-reload: o log mostrou `File created: .../zip-planos.js`). O `cp` + `docker restart` iniciaram duas gerações em paralelo. Correção: temporários por PID (`planos-localidades.zip.<pid>.tmp`) + limpeza de temporários parados há mais de 30 min.
- `unzip` não vinha instalado no host; instalado com `apt install unzip`.
- `unzip -t` no ZIP de produção: **No errors detected** (integridade e ZIP64 > 4 GB confirmados). Sem `.tmp` sobrando. Versão com temporários por PID copiada para o servidor em seguida.

## Servir o ZIP direto pelo Nginx (retomada instantânea)

Tarefa opcional, separada da implantação acima. Objetivo: o `Range` perto do fim do ZIP responder em menos de 1 s, em vez dos ~36 s de hoje.

**Análise do `/etc/nginx/sites-available/observa` (cópia colada em 09/12/2026, 224 linhas):**
- O server block **ativo** de `omlpi-strapi.rnpiobserva.org.br` é o das linhas 38–106. O das linhas 164–199 é a cópia duplicada (o Nginx usa o primeiro e ignora o segundo, com aviso `conflicting server name`). As linhas 126–224 repetem os blocos inteiros (note o `}server {` colado na linha 126). Não mexer nessa duplicação agora.
- O `location ~ ^/(admin|users-permissions|upload|...)` (linha 66) **já captura `/uploads/...`** (o regex não tem `/` nem `$` depois de `upload`). Por isso o `.json` hoje chega ao painel com o CORS do próprio Strapi, não com os `add_header` do `location /`.
- Um `location =` (match exato) tem prioridade sobre qualquer regex. Usar match exato **só para o `.zip`**: o `.json` continua indo para o Strapi, com o mesmo CORS de hoje.
- O ZIP não precisa de CORS: o botão "Baixar todos" é um link direto (`<a href>`), não um `fetch`.
- O gerador troca o ZIP por `rename` dentro da mesma pasta e nunca apaga a pasta → o bind mount continua apontando para o lugar certo após cada geração. Quem estiver baixando o ZIP antigo mantém o arquivo aberto; o `ETag`/`Last-Modified` do Nginx mudam com o arquivo novo, então uma retomada não mistura versões.

### Passo N1 — Backup e conferência
**Onde:** servidor.

```bash
cp -a /etc/nginx/sites-available/observa /root/observa.nginx.bak-$(date +%Y%m%d)
sed -n '38,41p' /etc/nginx/sites-available/observa
ls -ld /root/strapi-prod/public/uploads/pacotes
ls -l /root/strapi-prod/public/uploads/pacotes
```

**Esperado:** as linhas 38–41 são `server {`, `server_name omlpi-strapi...`, `client_max_body_size 100M;` e uma linha vazia. A pasta `pacotes` com permissão `drwxr-xr-x` (ou parecida, com `r-x` no fim) e o `.zip` com `-rw-r--r--`. **Se as linhas não baterem, parar** — o arquivo mudou desde a análise.

### Passo N2 — Expor a pasta para o Nginx (bind mount)
**Onde:** servidor. O Nginx roda como `www-data` e não entra em `/root`; o bind mount mostra só a pasta `pacotes` em `/var/www/observa-pacotes`, sem abrir `/root`.

```bash
mkdir -p /var/www/observa-pacotes
echo '/root/strapi-prod/public/uploads/pacotes /var/www/observa-pacotes none bind,nofail 0 0' >> /etc/fstab
mount /var/www/observa-pacotes
sudo -u www-data head -c 4 /var/www/observa-pacotes/planos-localidades.zip | od -c | head -1
```

**Esperado:** a última linha mostra `P   K 003 004` (assinatura de ZIP), lida como `www-data`. O `nofail` impede que um problema no mount trave o boot. **Se der `Permission denied`:** `chmod o+rx /root/strapi-prod/public/uploads/pacotes` e repetir o último comando.

### Passo N3 — Adicionar o `location` no server block ativo
**Onde:** servidor. Insere o trecho logo depois da linha 40 (`client_max_body_size 100M;` do bloco ativo).

```bash
cat > /tmp/pacotes-location.conf <<'EOF'

    # ZIP "Baixar todos" servido direto do disco: Range/retomada instantâneos.
    # Só o .zip — o .json continua vindo do Strapi, que envia o CORS que o painel usa.
    # Match exato (=) tem prioridade sobre o location regex de /upload abaixo.
    location = /uploads/pacotes/planos-localidades.zip {
        alias /var/www/observa-pacotes/planos-localidades.zip;
        default_type application/zip;
    }
EOF
sed -i '40r /tmp/pacotes-location.conf' /etc/nginx/sites-available/observa
sed -n '38,50p' /etc/nginx/sites-available/observa
nginx -t && systemctl reload nginx
```

**Esperado:** o trecho aparece entre `client_max_body_size 100M;` e `# Rota específica para a busca avançada...`; `nginx -t` diz `syntax is ok` / `test is successful` (os avisos `conflicting server name` já existiam e podem aparecer). **Se `nginx -t` falhar:** não rodar o reload; restaurar o backup (ver "Desfazer" abaixo).

### Passo N4 — Validar
**Onde:** qualquer máquina.

```bash
U=https://omlpi-strapi.rnpiobserva.org.br/uploads/pacotes
curl -s -o /dev/null -w "fim: %{http_code} em %{time_total}s\n" -r 4000000000-4000000099 $U/planos-localidades.zip
curl -sI $U/planos-localidades.zip | grep -iE '^(HTTP|server|x-powered-by|content-type|content-length|accept-ranges|etag)'
curl -sI -H 'Origin: https://exemplo.vercel.app' $U/planos-localidades.json | grep -iE '^(HTTP|x-powered-by|access-control-allow-origin)'
```

**Esperado:**
- `fim: 206 em 0.xs` (antes: ~36 s).
- ZIP: `HTTP/1.1 200`, `Server: nginx`, **sem** `X-Powered-By: Strapi`, `Content-Type: application/zip`, `Accept-Ranges: bytes`, `ETag`.
- JSON: `200`, **com** `X-Powered-By` (ainda vem do Strapi) e `Access-Control-Allow-Origin` presente.
- No painel: botão "Baixar todos" habilitado e o download começa.

### Desfazer
**Onde:** servidor.

```bash
cp -a /root/observa.nginx.bak-AAAAMMDD /etc/nginx/sites-available/observa   # data do backup do passo N1
nginx -t && systemctl reload nginx
umount /var/www/observa-pacotes
sed -i '\#/var/www/observa-pacotes#d' /etc/fstab
rmdir /var/www/observa-pacotes
```

Sem o `location`, o ZIP volta a ser servido pelo Strapi como antes. **Atenção:** se algum dia for preciso apagar `public/uploads/pacotes` (ex.: "Se precisar desfazer" da feature), rodar `umount /var/www/observa-pacotes` **antes** — senão o mount fica apontando para uma pasta apagada e o Nginx responde `404` para o ZIP.

## Resultado — ZIP pelo Nginx (09/12/2026)

Passos N1–N4 aplicados sem desvios.
- Backup do Nginx: `/root/observa.nginx.bak-20261209`. Pasta `pacotes` `drwxr-xr-x` e arquivos `-rw-r--r--`: não foi preciso `chmod`.
- Bind mount ativo e registrado no `/etc/fstab` (`bind,nofail`); `www-data` lê o ZIP (`P K 003 004`).
- `nginx -t` ok (só os avisos `conflicting server name` que já existiam, por causa dos blocos duplicados).
- `Range` perto do fim (4 GB): `206` em **0,16 s** (antes: 36,6 s).
- ZIP: `Server: nginx`, sem `X-Powered-By`, `Content-Type: application/zip`, `Content-Length: 4952503885`, `Accept-Ranges: bytes`, `ETag`.
- JSON: continua vindo do Strapi (`X-Powered-By: Strapi`), com `Access-Control-Allow-Origin: *`.
- Painel: botão "Baixar todos" habilitado e download funcionando (testado pelo desenvolvedor).
- Desfazer: seção "Desfazer" acima, com `AAAAMMDD` = `20261209`.

## Desvios e pendências

- ~~Servir o ZIP direto pelo Nginx~~ — **aplicado em 09/12/2026** (ver "Resultado — ZIP pelo Nginx").
- **Basic Auth do `/admin` não aparece no Nginx**: o `location ~ ^/(admin|...)` (linha 66 da cópia de 09/12/2026) não tem `auth_basic`, ao contrário do registrado no AGENTS.md (mitigação de 15/07/2026). **Confirmado em 09/12/2026:** `curl -sI .../admin` retornou `200` com `X-Powered-By: Strapi` (esperado: `401`) → o `/admin` de produção está **sem** Basic Auth. Nenhum registro no repositório do trecho `auth_basic` usado em 15/07/2026. `sites-enabled/observa` é symlink para `sites-available/observa` (a cópia analisada é a ativa); `nginx -T` não tem nenhum `auth_basic`; `/etc/nginx/.htpasswd_strapi_admin` (15/07) ainda existe. Cuidado ao corrigir: o regex da linha 66 também casa `/uploads/...` (arquivos públicos) e `/upload` (o painel envia `Authorization: Bearer`, que conflita com o Basic Auth). Adiado a pedido do desenvolvedor; tratar como tarefa de segurança separada.
- **Strapi de produção em modo `develop`**: pré-existente e fora do escopo; qualquer arquivo copiado para o servidor recarrega o Strapi na hora. Avaliar migrar para `strapi start` em tarefa separada.

- ~~Tailwind não está ligado no `painel-cms`~~ — **resolvido** em `fix-tailwind-e-selects.md`.
- Implantação real (08/12/2026): `archiver` foi instalado via `yarn add` (o servidor tem `yarn.lock` e `package-lock.json`). Todos os comandos do servidor devem rodar **dentro de `/root/strapi-prod`**.

- O painel só é atualizado no deploy da Vercel (`painel-cms`). Enquanto o ZIP não existe (ou a consulta falha), o botão aparece desabilitado com tooltip explicativo: a ordem de deploy não importa.
- `npm install archiver@5.3.2` emite avisos de `glob@7`/`inflight` descontinuados e 2 vulnerabilidades moderadas na árvore de glob. Não se aplicam aqui: o gerador adiciona arquivos por caminho exato, sem glob e sem entrada de usuário.
- Regerar manualmente fora do horário: `docker exec -w /srv/app omlpi_strapi sh -c 'rm -f public/uploads/pacotes/planos-localidades.json'` + `docker restart omlpi_strapi` (o bootstrap regenera quando o JSON não existe).
- Se a retomada no fim do arquivo (último `curl` do passo 6) for lenta, o servidor está lendo o arquivo desde o início para atender o Range. Funciona, mas vale servir `/uploads/pacotes/` direto pelo Nginx (`alias`) numa tarefa separada.
- A disponibilidade de 96 GB livres em `/` foi confirmada (dez/2026); o pico durante a geração é de ~10 GB (ZIP antigo + `.tmp`).
