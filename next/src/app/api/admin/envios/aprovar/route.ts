import { NextRequest } from "next/server";
import { adminJson, preflight } from "@/lib/admin-cors";
import {
  envioLocaleId,
  getEnvio,
  setLocalePlan,
  updateEnvio,
  uploadPdfToStrapi,
} from "@/lib/envios-strapi";
import { getObjectBytes, headObject } from "@/lib/r2";
import { revalidateLocales } from "@/lib/revalidate-locales";
import { getPainelSession } from "@/lib/strapi-auth";

/**
 * POST /api/admin/envios/aprovar
 *
 * Aprova um envio pendente:
 *   1. Valida o JWT do usuário do painel via Strapi `/users/me`.
 *   2. Busca o registro `envio-plano` e confirma que ainda está `pendente`.
 *   3. Baixa o PDF do Cloudflare R2 e envia para a biblioteca de mídia do Strapi (`/upload`).
 *   4. Atualiza `locales/:id` (`plan: fileId, is_law, plano_origem: null`).
 *   5. Atualiza `envio-planos/:id` (`status: "aprovado", revisado_em, revisado_por`).
 *   6. Revalida imediatamente o cache do mapa/site (`revalidateLocales`).
 *
 * Body JSON: { envioId: number, isLaw?: boolean }
 */

export const maxDuration = 60;

interface AprovarBody {
  envioId?: unknown;
  isLaw?: unknown;
}

export async function OPTIONS(request: NextRequest) {
  return preflight(request);
}

export async function POST(request: NextRequest) {
  const session = await getPainelSession(request);
  if (!session) {
    return adminJson(
      request,
      { code: "UNAUTHORIZED", message: "Sessão inválida ou expirada." },
      401
    );
  }

  let body: AprovarBody;
  try {
    body = await request.json();
  } catch {
    return adminJson(
      request,
      { code: "INVALID_PAYLOAD", message: "Payload inválido." },
      400
    );
  }

  const envioId = Number(body.envioId);
  const isLaw = body.isLaw === true;

  if (!Number.isInteger(envioId) || envioId <= 0) {
    return adminJson(
      request,
      { code: "INVALID_ENVIO_ID", message: "ID do envio inválido." },
      400
    );
  }

  try {
    const envio = await getEnvio(envioId, session.jwt);
    if (!envio) {
      return adminJson(
        request,
        { code: "NOT_FOUND", message: "Envio não encontrado." },
        404
      );
    }

    if (envio.status !== "pendente") {
      return adminJson(
        request,
        {
          code: "ALREADY_REVIEWED",
          message: `Este envio já foi revisado (status atual: ${envio.status}).`,
        },
        409
      );
    }

    const localeId = envioLocaleId(envio);
    if (!localeId) {
      return adminJson(
        request,
        { code: "MISSING_LOCALE", message: "Envio sem localidade associada." },
        400
      );
    }

    const info = await headObject(envio.arquivo_key);
    if (!info) {
      return adminJson(
        request,
        {
          code: "FILE_EXPIRED",
          message:
            "O arquivo PDF não está mais disponível no armazenamento temporário (pode ter expirado após 30 dias).",
        },
        404
      );
    }

    // 1. Baixa do R2 e sobe para a biblioteca de mídia do Strapi
    const pdfBytes = await getObjectBytes(envio.arquivo_key);
    const fileId = await uploadPdfToStrapi(
      pdfBytes,
      envio.arquivo_nome || "plano.pdf",
      session.jwt
    );

    // 2. Vincula à localidade (sem criar registro em `planos`, igual ao upload manual)
    await setLocalePlan(localeId, fileId, isLaw, session.jwt);

    // 3. Marca o envio como aprovado
    const revisor =
      session.user.email || session.user.username || `usuario#${session.user.id}`;
    const revisadoEm = new Date().toISOString();

    await updateEnvio(
      envioId,
      {
        status: "aprovado",
        revisado_em: revisadoEm,
        revisado_por: revisor,
      },
      session.jwt
    );

    // 4. Atualiza o mapa imediatamente
    await revalidateLocales();

    return adminJson(request, {
      ok: true,
      envioId,
      localeId,
      fileId,
      revisado_em: revisadoEm,
      revisado_por: revisor,
    });
  } catch (err) {
    console.error("[api/admin/envios/aprovar] Falha ao aprovar envio:", err);
    return adminJson(
      request,
      {
        code: "APPROVAL_ERROR",
        message: "Não foi possível aprovar o envio agora. Verifique os logs e tente novamente.",
      },
      500
    );
  }
}
