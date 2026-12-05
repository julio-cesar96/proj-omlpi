import { NextRequest, NextResponse } from "next/server";
import { createEnvio, getLocaleFresh } from "@/lib/envios-strapi";
import { hasPdfSignature, headObject } from "@/lib/r2";
import {
  ENVIO_KEY_PREFIX,
  isValidEmail,
  MAX_EMAIL_CHARS,
  MAX_MENSAGEM_CHARS,
  MAX_NOME_CHARS,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_MB,
} from "@/lib/upload-plan-rules";

/**
 * POST /api/upload-plan
 *
 * Etapa 2 do envio (depois do PUT direto no R2): confirma o objeto no R2 e
 * registra o envio como `pendente` no Strapi (content-type envio-plano).
 *
 * Body JSON (poucos KB):
 *   { key, localeId, arquivoNome, nome, email, mensagem, cienteSubstituicao, website }
 *
 * Se a localidade já tem plano publicado, exige cienteSubstituicao === true.
 */

interface ConfirmBody {
  key?: unknown;
  localeId?: unknown;
  arquivoNome?: unknown;
  nome?: unknown;
  email?: unknown;
  mensagem?: unknown;
  cienteSubstituicao?: unknown;
  website?: unknown;
}

const KEY_PATTERN = /^envios\/\d+\/[0-9a-f-]{36}-[a-z0-9-]+\.pdf$/;

function error(code: string, message: string, status: number) {
  return NextResponse.json({ code, message }, { status });
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function POST(request: NextRequest) {
  let body: ConfirmBody;
  try {
    body = await request.json();
  } catch {
    return error("INVALID_PAYLOAD", "Dados inválidos.", 400);
  }

  if (typeof body.website === "string" && body.website.trim() !== "") {
    return error("INVALID_PAYLOAD", "Dados inválidos.", 400);
  }

  const localeId = Number(body.localeId);
  const key = typeof body.key === "string" ? body.key : "";
  const nome = text(body.nome, MAX_NOME_CHARS);
  const email = text(body.email, MAX_EMAIL_CHARS);
  const mensagem = text(body.mensagem, MAX_MENSAGEM_CHARS);
  const arquivoNome = text(body.arquivoNome, 255) || "plano.pdf";
  const cienteSubstituicao = body.cienteSubstituicao === true;

  if (!Number.isInteger(localeId) || localeId <= 0) {
    return error("INVALID_LOCALE", "Localidade inválida.", 400);
  }
  if (!KEY_PATTERN.test(key) || !key.startsWith(`${ENVIO_KEY_PREFIX}${localeId}/`)) {
    return error("INVALID_PAYLOAD", "Referência do arquivo inválida.", 400);
  }
  if (!nome || !email || !mensagem) {
    return error("MISSING_REQUIRED_FIELDS", "Preencha nome, e-mail e mensagem.", 400);
  }
  if (!isValidEmail(email)) {
    return error("INVALID_EMAIL", "E-mail inválido.", 400);
  }

  try {
    const object = await headObject(key);
    if (!object) {
      return error("FILE_NOT_FOUND", "O arquivo não foi recebido. Envie novamente.", 400);
    }
    if (object.sizeBytes > MAX_UPLOAD_BYTES) {
      return error(
        "FILE_TOO_LARGE",
        `O arquivo excede o limite máximo de ${MAX_UPLOAD_MB} MB.`,
        413
      );
    }
    if (!(await hasPdfSignature(key))) {
      return error("INVALID_FILE_TYPE", "O arquivo enviado não é um PDF válido.", 415);
    }

    const locale = await getLocaleFresh(localeId);
    if (!locale || (locale.type !== "city" && locale.type !== "state")) {
      return error("INVALID_LOCALE", "Localidade não encontrada.", 400);
    }

    const temPlano = Boolean(locale.plan);
    const temPlanoVisivel = temPlano && !locale.hide_plan;
    if (temPlanoVisivel && !cienteSubstituicao) {
      return error(
        "SUBSTITUICAO_NAO_CONFIRMADA",
        "Esta localidade já possui plano publicado. Confirme que está ciente da substituição.",
        400
      );
    }

    const envio = await createEnvio({
      nome,
      email,
      mensagem,
      arquivo_key: key,
      arquivo_nome: arquivoNome,
      arquivo_tamanho: object.sizeBytes,
      locale: localeId,
      substitui_plano: temPlano,
      ciente_substituicao: cienteSubstituicao,
    });

    return NextResponse.json({ ok: true, id: envio.id }, { status: 201 });
  } catch (err) {
    console.error("[api/upload-plan] Falha ao registrar envio:", err);
    return error(
      "SERVER_ERROR",
      "Não foi possível registrar o envio agora. Tente novamente mais tarde.",
      500
    );
  }
}
