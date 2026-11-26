# Fix — Upload de plano municipal (413 / 500)

Data: 24/11/2026

## O que foi decidido

- Limite único de **4 MB** para o PDF, compartilhado entre front (`UploadPlano.tsx`) e API route (`/api/upload-plan`). Motivo: o body das Vercel Functions tem teto fixo de 4,5 MB; 4 MB deixa margem para os demais campos do multipart.
- O Nginx do backend passou a aceitar até 20 MB, então o limite efetivo fica no Next.
- **Desvio do `AGENTS.md`, autorizado pelo desenvolvedor:** foram feitas correções pontuais em `omlpi-api` e no banco de produção, porque o endpoint `upload_plan` estava quebrado no backend (antes desta migração).

## Diagnóstico

1. **413 (Nginx):** `/etc/nginx/sites-available/observa` tem blocos `server` duplicados para `omlpi-api.rnpiobserva.org.br`. O Nginx usa o primeiro e ignora os demais ("conflicting server name ... ignored"). O primeiro bloco não tinha `client_max_body_size`, então valia o padrão de 1 MB. O `100M` existente estava num bloco ignorado.
2. **500 (controller Perl):** `UploadPlan.pm` repassava `$c->req->params->to_hash`, em que `file` chega como escalar (o tamanho em bytes) e não como objeto `Mojo::Upload`. Resultado: `Can't locate object method "move_to" via package "<bytes>"`. Os logs mostram a falha desde pelo menos 17/11/2026.
3. **500 (Minion):** a tabela `mojo_migrations` estava sem primary key (provável restore do banco sem constraints). A auto-migração do Minion usa `INSERT ... ON CONFLICT (name)` e falhava.
4. **E-mail nunca enviado:** o worker do Minion fica em loop porque `start-minion-worker.sh` faz `source envfile.sh` sem checar se o arquivo existe (e `omlpi.sh` apaga esse arquivo ao subir o container). Além disso, o container **não tem** `SMTP_*` nem `PLAN_UPLOAD_EMAIL_TO` configurados. Os últimos jobs `send_email` são de abril/2020, ambos com falha.

## O que foi implementado

### Next.js
- `next/src/components/consulta-publica/UploadPlano.tsx`: validação de tipo e tamanho antes do envio, limite exibido na interface, mensagens de erro amigáveis por status (413, 400/415, 5xx/rede), detalhe técnico só no `console.error`.
- `next/src/app/api/upload-plan/route.ts`: validação de `content-length` e `file.size` (413 com JSON `{ code, message, maxSizeMB }`), validação de tipo (415), sem repassar o HTML do backend, log do status e do corpo original do upstream.

### Servidor (aplicado manualmente via SSH)
- Nginx: `client_max_body_size 20M;` no primeiro bloco `server` de `omlpi-api` (backup `observa.bak-2026-11-24`).
- `omlpi-api/lib/OMLPI/Controller/UploadPlan.pm`: passa `file => $c->req->upload('file')` (backup `.bak-2026-11-24`). Container reiniciado.
- Banco `omlpi_prod2024`: `ALTER TABLE mojo_migrations ADD PRIMARY KEY (name);` (dump antes: `/root/omlpi_prod2024-2026-11-24-2109.dump`). Minion migrou da versão 23 para a 24.
- Registros de teste removidos (`minion_jobs` id 84, `plan_upload` id 55).

### Repositório (ainda não aplicado no servidor)
- `omlpi-api/script/start-minion-worker.sh`: `source envfile.sh` só se o arquivo existir. **Não aplicado em produção** porque sem SMTP configurado o worker só passaria a falhar os jobs.

## Estado atual

- `POST /v2/upload_plan` responde `200` e grava os metadados em `plan_upload`.
- **O PDF não chega a ninguém**: o backend não guarda o arquivo (só o anexava ao e-mail) e o envio de e-mail não funciona.

## Pendências

- Definir com o cliente o destino dos planos enviados. Proposta em discussão: novo fluxo de envio → aprovação no painel-cms → preenchimento da localidade no mapa, com aviso de substituição quando a localidade já tiver plano.
- Limpar os blocos `server` duplicados do Nginx (tarefa separada, já registrada no `AGENTS.md`).
