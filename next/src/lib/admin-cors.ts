import "server-only";

import { NextResponse } from "next/server";

/**
 * CORS das rotas chamadas pelo painel-cms (outra origem).
 * Origens permitidas em PAINEL_CMS_ORIGINS (separadas por vírgula).
 */

function allowedOrigins(): string[] {
  return (process.env.PAINEL_CMS_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim().replace(/\/$/, ""))
    .filter(Boolean);
}

export function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("origin");
  if (!origin || !allowedOrigins().includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

/** Resposta do preflight (OPTIONS). */
export function preflight(request: Request): NextResponse {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

/** JSON com os headers de CORS e sem cache. */
export function adminJson(
  request: Request,
  body: unknown,
  status = 200
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { ...corsHeaders(request), "Cache-Control": "no-store" },
  });
}
