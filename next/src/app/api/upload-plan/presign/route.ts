import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getStrapiLocales } from "@/lib/strapi";
import { presignPdfUpload } from "@/lib/r2";
import {
  ENVIO_KEY_PREFIX,
  isPdfFileName,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_MB,
  PDF_CONTENT_TYPE,
} from "@/lib/upload-plan-rules";

/**
 * POST /api/upload-plan/presign
 *
 * Etapa 1 do envio: valida os metadados do PDF e devolve uma URL pré-assinada
 * de PUT no R2 (10 min). O arquivo vai direto do navegador para o R2.
 *
 * Body JSON: { localeId, fileName, fileType, fileSize, website }
 * (`website` é o honeypot anti-spam: humanos deixam vazio.)
 */

interface PresignBody {
  localeId?: unknown;
  fileName?: unknown;
  fileType?: unknown;
  fileSize?: unknown;
  website?: unknown;
}

function error(code: string, message: string, status: number) {
  return NextResponse.json({ code, message }, { status });
}

function slugifyFileName(name: string): string {
  const base = name
    .replace(/\.pdf$/i, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 80);
  return `${base || "plano"}.pdf`;
}

export async function POST(request: NextRequest) {
  let body: PresignBody;
  try {
    body = await request.json();
  } catch {
    return error("INVALID_PAYLOAD", "Dados inválidos.", 400);
  }

  if (typeof body.website === "string" && body.website.trim() !== "") {
    return error("INVALID_PAYLOAD", "Dados inválidos.", 400);
  }

  const localeId = Number(body.localeId);
  const fileName = typeof body.fileName === "string" ? body.fileName : "";
  const fileType = typeof body.fileType === "string" ? body.fileType : "";
  const fileSize = Number(body.fileSize);

  if (!Number.isInteger(localeId) || localeId <= 0) {
    return error("INVALID_LOCALE", "Localidade inválida.", 400);
  }
  if (!fileName || !isPdfFileName(fileName) || (fileType && fileType !== PDF_CONTENT_TYPE)) {
    return error("INVALID_FILE_TYPE", "O arquivo deve ser exclusivamente do tipo PDF.", 415);
  }
  if (!Number.isInteger(fileSize) || fileSize <= 0) {
    return error("INVALID_PAYLOAD", "Tamanho do arquivo inválido.", 400);
  }
  if (fileSize > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      {
        code: "FILE_TOO_LARGE",
        message: `O arquivo excede o limite máximo de ${MAX_UPLOAD_MB} MB.`,
        maxSizeMB: MAX_UPLOAD_MB,
      },
      { status: 413 }
    );
  }

  try {
    const locales = await getStrapiLocales({ _limit: -1 });
    const locale = locales.find((l) => l.id === localeId);
    if (!locale || (locale.type !== "city" && locale.type !== "state")) {
      return error("INVALID_LOCALE", "Localidade não encontrada.", 400);
    }

    const key = `${ENVIO_KEY_PREFIX}${localeId}/${randomUUID()}-${slugifyFileName(fileName)}`;
    const uploadUrl = await presignPdfUpload(key, fileSize);

    return NextResponse.json(
      { uploadUrl, key },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[api/upload-plan/presign] Falha ao gerar URL de upload:", err);
    return error(
      "SERVER_ERROR",
      "Não foi possível iniciar o envio agora. Tente novamente mais tarde.",
      500
    );
  }
}
