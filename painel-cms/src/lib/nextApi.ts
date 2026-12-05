import { MENSAGEM_SEM_CONEXAO } from './erros';

export const NEXT_URL = (
  import.meta.env.VITE_NEXT_URL ||
  import.meta.env.VITE_SITE_URL ||
  'https://www.rnpiobserva.org.br'
).replace(/\/$/, '');

/**
 * Chamada autenticada para as rotas server-side do Next.js (`/api/admin/...`).
 * Reutiliza o JWT do usuário logado no painel (`cms_jwt`), validado contra o Strapi.
 */
export async function nextAdminFetch(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const jwt = sessionStorage.getItem('cms_jwt');

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    ...((init.headers as Record<string, string>) || {}),
  };

  try {
    return await fetch(`${NEXT_URL}${path}`, {
      ...init,
      headers,
    });
  } catch {
    throw new Error(MENSAGEM_SEM_CONEXAO);
  }
}
