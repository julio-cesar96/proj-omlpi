import "server-only";

import { getStrapiUrl, type StrapiLocale } from "./strapi";
import { getServiceJwt } from "./strapi-auth";

/**
 * lib/envios-strapi.ts — Chamadas server-side ao Strapi do fluxo de envio de planos.
 * Content-type `envio-plano` (rota /envio-planos).
 */

export type EnvioStatus = "pendente" | "aprovado" | "rejeitado";

export interface EnvioPlano {
  id: number;
  nome: string;
  email: string;
  arquivo_key: string;
  arquivo_nome: string;
  status: EnvioStatus;
  locale: { id: number; name?: string } | number | null;
}

export interface EnvioCreatePayload {
  nome: string;
  email: string;
  mensagem: string;
  arquivo_key: string;
  arquivo_nome: string;
  arquivo_tamanho: number;
  locale: number;
  substitui_plano: boolean;
  ciente_substituicao: boolean;
}

function authHeaders(jwt: string): Record<string, string> {
  return { Authorization: `Bearer ${jwt}` };
}

async function failWith(res: Response, context: string): Promise<never> {
  const body = await res.text().catch(() => "");
  throw new Error(`[envios-strapi] ${context}: ${res.status} ${body.slice(0, 500)}`);
}

/** Localidade lida direto do Strapi, sem cache (estado atual do plano). */
export async function getLocaleFresh(id: number): Promise<StrapiLocale | null> {
  const res = await fetch(`${getStrapiUrl()}/locales/${id}`, { cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) await failWith(res, `GET /locales/${id}`);
  return res.json();
}

/** Cria o envio com o usuário de serviço (renova o JWT uma vez se expirado). */
export async function createEnvio(payload: EnvioCreatePayload): Promise<EnvioPlano> {
  const post = async (jwt: string) =>
    fetch(`${getStrapiUrl()}/envio-planos`, {
      method: "POST",
      headers: { ...authHeaders(jwt), "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
    });

  let res = await post(await getServiceJwt());
  if (res.status === 401) res = await post(await getServiceJwt(true));
  if (!res.ok) await failWith(res, "POST /envio-planos");
  return res.json();
}

export async function getEnvio(id: number, jwt: string): Promise<EnvioPlano | null> {
  const res = await fetch(`${getStrapiUrl()}/envio-planos/${id}`, {
    headers: authHeaders(jwt),
    cache: "no-store",
  });
  if (res.status === 404) return null;
  if (!res.ok) await failWith(res, `GET /envio-planos/${id}`);
  return res.json();
}

export async function updateEnvio(
  id: number,
  data: Record<string, unknown>,
  jwt: string
): Promise<void> {
  const res = await fetch(`${getStrapiUrl()}/envio-planos/${id}`, {
    method: "PUT",
    headers: { ...authHeaders(jwt), "Content-Type": "application/json" },
    body: JSON.stringify(data),
    cache: "no-store",
  });
  if (!res.ok) await failWith(res, `PUT /envio-planos/${id}`);
}

/** Envia o PDF para a biblioteca de mídia do Strapi e retorna o id do arquivo. */
export async function uploadPdfToStrapi(
  bytes: Uint8Array,
  fileName: string,
  jwt: string
): Promise<number> {
  const form = new FormData();
  form.append(
    "files",
    new Blob([bytes as BlobPart], { type: "application/pdf" }),
    fileName
  );

  const res = await fetch(`${getStrapiUrl()}/upload`, {
    method: "POST",
    headers: authHeaders(jwt),
    body: form,
    cache: "no-store",
  });
  if (!res.ok) await failWith(res, "POST /upload");

  const files = (await res.json()) as Array<{ id: number }>;
  if (!files?.[0]?.id) throw new Error("[envios-strapi] /upload não retornou arquivo.");
  return files[0].id;
}

/** Mesmo efeito do upload manual no LocaleDrawer do painel. */
export async function setLocalePlan(
  localeId: number,
  fileId: number,
  isLaw: boolean,
  jwt: string
): Promise<void> {
  const res = await fetch(`${getStrapiUrl()}/locales/${localeId}`, {
    method: "PUT",
    headers: { ...authHeaders(jwt), "Content-Type": "application/json" },
    body: JSON.stringify({ plan: fileId, is_law: isLaw, plano_origem: null }),
    cache: "no-store",
  });
  if (!res.ok) await failWith(res, `PUT /locales/${localeId}`);
}

export function envioLocaleId(envio: EnvioPlano): number | null {
  if (typeof envio.locale === "number") return envio.locale;
  return envio.locale?.id ?? null;
}
