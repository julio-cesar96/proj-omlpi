import "server-only";

import { revalidatePath, revalidateTag } from "next/cache";
import { clearLocalesMemoryCache, LOCALES_CACHE_TAG } from "./strapi";

/**
 * Invalida todas as camadas de cache das localidades (mapa / painel municipal):
 * 1. Cache em memória desta instância.
 * 2. Data Cache do Next (marcador de versão, tag "locales") — vale para todas as instâncias.
 * 3. CDN da Vercel: respostas de /api/locales levam o header Vercel-Cache-Tag "locales".
 * 4. Home (ISR).
 */
export async function revalidateLocales(): Promise<void> {
  clearLocalesMemoryCache();
  revalidateTag(LOCALES_CACHE_TAG, { expire: 0 });
  revalidatePath("/");

  // Fora da Vercel (dev local) não há CDN para purgar.
  if (!process.env.VERCEL) return;
  try {
    const { dangerouslyDeleteByTag } = await import("@vercel/functions");
    await dangerouslyDeleteByTag(LOCALES_CACHE_TAG);
  } catch (err) {
    console.error("[revalidate-locales] Falha ao purgar CDN da Vercel:", err);
  }
}
