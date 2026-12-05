import { timingSafeEqual } from "node:crypto";
import { NextRequest } from "next/server";
import { adminJson, preflight } from "@/lib/admin-cors";
import { revalidateLocales } from "@/lib/revalidate-locales";
import { getPainelSession } from "@/lib/strapi-auth";

/**
 * POST /api/revalidate
 *
 * Revalida imediatamente o cache das localidades (mapa + painel municipal + home).
 * Aceita autenticação via:
 *   1. Header `x-revalidate-secret` ou `Authorization: Bearer <REVALIDATE_SECRET>`
 *   2. JWT válido de um usuário do painel (`Authorization: Bearer <strapi-jwt>`)
 */

function matchesSecret(candidate: string | null): boolean {
  const expected = process.env.REVALIDATE_SECRET;
  if (!expected || !candidate) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function OPTIONS(request: NextRequest) {
  return preflight(request);
}

export async function POST(request: NextRequest) {
  const headerSecret = request.headers.get("x-revalidate-secret");
  const authHeader = request.headers.get("authorization") ?? "";
  const bearer = authHeader.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? null;

  const authorizedBySecret = matchesSecret(headerSecret) || matchesSecret(bearer);
  const authorizedBySession = authorizedBySecret
    ? true
    : Boolean(await getPainelSession(request));

  if (!authorizedBySession) {
    return adminJson(
      request,
      { code: "UNAUTHORIZED", message: "Não autorizado." },
      401
    );
  }

  try {
    await revalidateLocales();
    return adminJson(request, { ok: true, revalidatedAt: new Date().toISOString() });
  } catch (err) {
    console.error("[api/revalidate] Falha ao revalidar localidades:", err);
    return adminJson(
      request,
      { code: "REVALIDATE_ERROR", message: "Erro ao revalidar cache do mapa." },
      500
    );
  }
}
