import "server-only";

import { getStrapiUrl } from "./strapi";

/**
 * lib/strapi-auth.ts — Autenticação server-side contra o Strapi (users-permissions).
 *
 * 1. Usuário de serviço do site (role "Serviço de envios", só envio-plano.create):
 *    login via /auth/local com STRAPI_SERVICE_IDENTIFIER / STRAPI_SERVICE_PASSWORD.
 *    O JWT fica em memória e é renovado sozinho — sem token de longa duração em env.
 * 2. Usuário do painel: valida o `Authorization: Bearer <jwt>` recebido em /users/me.
 */

const SERVICE_ROLE_TYPE = "servico-envios";
const SERVICE_JWT_TTL_MS = 12 * 60 * 60 * 1000; // renova a cada 12h (JWT do Strapi vale 30 dias)

let serviceJwt: { token: string; expiresAt: number } | null = null;

export async function getServiceJwt(forceRefresh = false): Promise<string> {
  if (!forceRefresh && serviceJwt && Date.now() < serviceJwt.expiresAt) {
    return serviceJwt.token;
  }

  const identifier = process.env.STRAPI_SERVICE_IDENTIFIER;
  const password = process.env.STRAPI_SERVICE_PASSWORD;
  if (!identifier || !password) {
    throw new Error(
      "[strapi-auth] STRAPI_SERVICE_IDENTIFIER / STRAPI_SERVICE_PASSWORD não configuradas."
    );
  }

  const res = await fetch(`${getStrapiUrl()}/auth/local`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier, password }),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`[strapi-auth] Login do usuário de serviço falhou: ${res.status}`);
  }

  const data = (await res.json()) as { jwt?: string };
  if (!data.jwt) throw new Error("[strapi-auth] Login do usuário de serviço sem JWT.");

  serviceJwt = { token: data.jwt, expiresAt: Date.now() + SERVICE_JWT_TTL_MS };
  return data.jwt;
}

export interface PainelUser {
  id: number;
  username?: string;
  email?: string;
  roleType?: string;
}

export interface PainelSession {
  user: PainelUser;
  jwt: string;
}

function readBearer(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

/**
 * Valida o JWT do painel em /users/me. Retorna null para token ausente,
 * inválido, usuário bloqueado ou usuário de serviço.
 */
export async function getPainelSession(request: Request): Promise<PainelSession | null> {
  const jwt = readBearer(request);
  if (!jwt) return null;

  const res = await fetch(`${getStrapiUrl()}/users/me`, {
    headers: { Authorization: `Bearer ${jwt}` },
    cache: "no-store",
  });
  if (!res.ok) return null;

  const me = (await res.json()) as {
    id: number;
    username?: string;
    email?: string;
    blocked?: boolean;
    role?: { type?: string };
  };
  const roleType = me.role?.type;
  if (me.blocked || !roleType || roleType === "public" || roleType === SERVICE_ROLE_TYPE) {
    return null;
  }

  return {
    jwt,
    user: { id: me.id, username: me.username, email: me.email, roleType },
  };
}
