'use strict';

/**
 * Pacote "Baixar todos" — ZIP com o plano (PDF) de cada localidade.
 *
 * Gera, dentro de public/uploads/pacotes/:
 *   - planos-localidades.zip   → servido em /uploads/pacotes/planos-localidades.zip
 *   - planos-localidades.json  → metadados (data, total, tamanho) lidos pelo painel
 *
 * Fica sob /uploads/ de propósito: é a rota servida pelo plugin Upload, que
 * aceita requisições Range (download retomável). Os arquivos de lá não são
 * registros da biblioteca de mídia, então não aparecem na Midiateca.
 *
 * O ZIP é público, como os PDFs que ele contém. Planos com hide_plan = true
 * ficam de fora, pelo mesmo motivo que não aparecem no site.
 *
 * Chamado pelo cron diário (config/functions/cron.js) e pelo bootstrap,
 * quando o pacote ainda não existe. Só regenera se a impressão digital
 * (localidades + arquivos + datas) mudou desde a última geração.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const archiver = require('archiver');

// Mudar quando o formato do ZIP/índice mudar, para forçar nova geração.
const VERSAO_FORMATO = 1;

const NOME_BASE = 'planos-localidades';
const SUBPASTA = 'pacotes';

let emAndamento = false;

function diretorioPublico() {
  const publicPath = strapi.config.get('middleware.settings.public.path', strapi.config.paths.static);
  return path.resolve(strapi.dir, publicPath);
}

function caminhos() {
  const dir = path.join(diretorioPublico(), 'uploads', SUBPASTA);
  return {
    dir,
    zip: path.join(dir, `${NOME_BASE}.zip`),
    // Temporários com o PID: se dois processos gerarem ao mesmo tempo
    // (ex.: auto-reload do `strapi develop` + restart do container), cada
    // um escreve no seu arquivo e nenhum corrompe o do outro.
    zipTmp: path.join(dir, `${NOME_BASE}.zip.${process.pid}.tmp`),
    json: path.join(dir, `${NOME_BASE}.json`),
    jsonTmp: path.join(dir, `${NOME_BASE}.json.${process.pid}.tmp`),
    urlZip: `/uploads/${SUBPASTA}/${NOME_BASE}.zip`,
  };
}

function slug(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function campoCsv(valor) {
  const texto = valor === null || valor === undefined ? '' : String(valor);
  return /[";\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

function iso(data) {
  return data ? new Date(data).toISOString() : '';
}

async function localidadesComPlano() {
  const locales = await strapi.query('locales').find({ _limit: -1 }, ['plan']);
  return locales
    .filter((l) => l.plan && l.plan.url && !l.hide_plan)
    .sort((a, b) =>
      String(a.state).localeCompare(String(b.state)) ||
      (a.type === 'state' ? -1 : 0) - (b.type === 'state' ? -1 : 0) ||
      String(a.name).localeCompare(String(b.name), 'pt-BR'));
}

function impressaoDigital(locales) {
  const hash = crypto.createHash('sha1');
  hash.update(`v${VERSAO_FORMATO}\n`);
  for (const l of locales) {
    hash.update(`${l.id}|${l.name}|${l.state}|${l.type}|${l.cod_ibge}|${!!l.is_law}|` +
      `${l.plan.id}|${l.plan.url}|${iso(l.plan.updated_at)}\n`);
  }
  return hash.digest('hex');
}

function lerMetadados(arquivoJson) {
  try {
    return JSON.parse(fs.readFileSync(arquivoJson, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Apaga temporários deixados por processos interrompidos no meio da geração
 * (cada um pode ter ~5 GB). Só remove os parados há mais de 30 minutos, para
 * não apagar o de outro processo que ainda está escrevendo.
 */
async function limparTemporariosAntigos(dir) {
  const limite = Date.now() - 30 * 60 * 1000;
  const nomes = await fs.promises.readdir(dir).catch(() => []);
  for (const nome of nomes) {
    if (!nome.startsWith(NOME_BASE) || !nome.endsWith('.tmp')) continue;
    const arquivo = path.join(dir, nome);
    try {
      const { mtimeMs } = await fs.promises.stat(arquivo);
      if (mtimeMs < limite) {
        await fs.promises.unlink(arquivo);
        strapi.log.info(`[zip-planos] Temporário antigo removido: ${nome}`);
      }
    } catch {
      // outro processo pode ter acabado de renomear/remover — ignorar
    }
  }
}

async function existe(arquivo) {
  try {
    const stat = await fs.promises.stat(arquivo);
    return stat.isFile();
  } catch {
    return false;
  }
}

/**
 * Monta o ZIP em arquivo temporário. PDFs já são comprimidos, então
 * store: true (sem compressão) — rápido e sem custo de CPU. Acima de 4 GB
 * o archiver passa a usar ZIP64 automaticamente.
 */
async function montarZip(locales, destino) {
  const publico = diretorioPublico();
  const linhas = [[
    'uf', 'nome', 'tipo', 'cod_ibge', 'e_lei', 'arquivo_no_zip',
    'arquivo_original', 'tamanho_kb', 'atualizado_em', 'situacao',
  ].join(';')];
  let incluidos = 0;
  const ausentes = [];

  const saida = fs.createWriteStream(destino);
  const zip = archiver('zip', { store: true });

  const concluido = new Promise((resolve, reject) => {
    saida.on('close', resolve);
    saida.on('error', reject);
    zip.on('error', reject);
    zip.on('warning', (err) => strapi.log.warn(`[zip-planos] ${err.message}`));
  });

  zip.pipe(saida);

  for (const l of locales) {
    const origem = path.join(publico, l.plan.url);
    const nomeNoZip = `${l.state}/${l.cod_ibge}-${slug(l.name)}.pdf`;
    const presente = origem.startsWith(publico) && await existe(origem);

    if (presente) {
      zip.file(origem, { name: nomeNoZip, date: l.plan.updated_at ? new Date(l.plan.updated_at) : undefined });
      incluidos++;
    } else {
      ausentes.push(`${l.id} ${l.name} (${l.plan.url})`);
    }

    linhas.push([
      l.state, l.name, l.type === 'state' ? 'estado' : 'municipio', l.cod_ibge,
      l.is_law ? 'sim' : 'nao', presente ? nomeNoZip : '', l.plan.name, l.plan.size,
      iso(l.plan.updated_at), presente ? 'ok' : 'arquivo ausente no servidor',
    ].map(campoCsv).join(';'));
  }

  // BOM + ";" para o Excel em pt-BR abrir com acentos e colunas corretas.
  zip.append(`﻿${linhas.join('\r\n')}\r\n`, { name: 'indice.csv' });
  await zip.finalize();
  await concluido;

  return { incluidos, ausentes };
}

/**
 * Gera o pacote se ele não existir ou se os dados mudaram.
 * Retorna um resumo do que fez; nunca lança (erros vão para o log).
 */
async function gerarSeNecessario({ forcar = false } = {}) {
  if (emAndamento) {
    strapi.log.info('[zip-planos] Geração já em andamento, ignorando nova chamada.');
    return { gerado: false, motivo: 'em-andamento' };
  }
  emAndamento = true;
  const c = caminhos();

  try {
    await fs.promises.mkdir(c.dir, { recursive: true });
    await limparTemporariosAntigos(c.dir);

    const locales = await localidadesComPlano();
    const digital = impressaoDigital(locales);
    const anterior = lerMetadados(c.json);

    if (!forcar && anterior && anterior.impressao_digital === digital && await existe(c.zip)) {
      strapi.log.info('[zip-planos] Nenhuma mudança desde a última geração; mantendo o ZIP atual.');
      return { gerado: false, motivo: 'sem-mudancas' };
    }

    const inicio = Date.now();
    strapi.log.info(`[zip-planos] Gerando ZIP com ${locales.length} planos...`);

    const { incluidos, ausentes } = await montarZip(locales, c.zipTmp);
    const { size } = await fs.promises.stat(c.zipTmp);

    // Troca atômica: quem estiver baixando o ZIP antigo continua com o
    // arquivo aberto; novos downloads já pegam o novo.
    await fs.promises.rename(c.zipTmp, c.zip);

    const metadados = {
      versao_formato: VERSAO_FORMATO,
      gerado_em: new Date().toISOString(),
      url: c.urlZip,
      total_arquivos: incluidos,
      arquivos_ausentes: ausentes.length,
      tamanho_bytes: size,
      impressao_digital: digital,
    };
    await fs.promises.writeFile(c.jsonTmp, JSON.stringify(metadados, null, 2));
    await fs.promises.rename(c.jsonTmp, c.json);

    const segundos = Math.round((Date.now() - inicio) / 1000);
    strapi.log.info(`[zip-planos] ZIP gerado: ${incluidos} arquivos, ${(size / 1e9).toFixed(2)} GB, ${segundos}s.`);
    if (ausentes.length) {
      strapi.log.warn(`[zip-planos] ${ausentes.length} plano(s) sem arquivo no disco: ${ausentes.slice(0, 20).join('; ')}`);
    }
    return { gerado: true, ...metadados };
  } catch (err) {
    strapi.log.error(`[zip-planos] Falha ao gerar o ZIP: ${err.stack || err}`);
    await fs.promises.unlink(c.zipTmp).catch(() => {});
    return { gerado: false, motivo: 'erro' };
  } finally {
    emAndamento = false;
  }
}

/** Para o bootstrap: gera só se ainda não existe pacote publicado. */
async function gerarSeAusente() {
  const c = caminhos();
  if (await existe(c.zip) && await existe(c.json)) return;
  await gerarSeNecessario();
}

module.exports = {
  gerarSeNecessario,
  gerarSeAusente,
};
