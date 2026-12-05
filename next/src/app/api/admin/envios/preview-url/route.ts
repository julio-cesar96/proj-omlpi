import { NextRequest } from "next/server";
import { adminJson, preflight } from "@/lib/admin-cors";
import { headObject, presignPdfDownload } from "@/lib/r2";
import { getPainelSession } from "@/lib/strapi-auth";
import { ENVIO_KEY_PREFIX } from "@/lib/upload-plan-rules";

/**
 * GET /api/admin/envios/preview-url?key=envios/...
 *
 * Retorna uma URL pré-assinada de GET (5 min) para que a equipe do painel
 * consiga visualizar o PDF pendente armazenado no R2 sem expor credenciais R2.
 * Exige JWT válido do painel (`Authorization: Bearer <strapi-jwt>`).
 */

const SAFE_KEY_PATTERN = /^envios\/\d+\/[0-9a-f-]{36}-[a-z0-9-]+\.pdf$/;

export async function OPTIONS(request: NextRequest) {
  return preflight(request);
}

export async function GET(request: NextRequest) {
  const session = await getPainelSession(request);
  if (!session) {
    return adminJson(
      request,
      { code: "UNAUTHORIZED", message: "Sessão inválida ou expirada." },
      401
    );
  }

  const key = request.nextUrl.searchParams.get("key") ?? "";
  if (!key.startsWith(ENVIO_KEY_PREFIX) || !SAFE_KEY_PATTERN.test(key)) {
    return adminJson(
      request,
      { code: "INVALID_KEY", message: "Chave de arquivo inválida." },
      400
    );
  }

  try {
    const info = await headObject(key);
    if (!info) {
      return adminJson(
        request,
        {
          code: "FILE_NOT_FOUND",
          message:
            "Arquivo não encontrado no armazenamento temporário (pode ter expirado após 30 dias).",
        },
        404
      );
    }

    const url = await presignPdfDownload(key, 300);
    return adminJson(request, { url, expiresInSeconds: 300 });
  } catch (err) {
    console.error("[api/admin/envios/preview-url] Erro ao gerar URL:", err);
    return adminJson(
      request,
      { code: "SERVER_ERROR", message: "Não foi possível gerar o link de visualização." },
      500
    );
  }
}
