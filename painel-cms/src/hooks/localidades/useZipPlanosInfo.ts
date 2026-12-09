import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { mensagemDeErro } from '../../lib/erros';
import type { ZipPlanosInfo } from '../../lib/strapi';

const CAMINHO_METADADOS = '/uploads/pacotes/planos-localidades.json';

/**
 * Lê os metadados do ZIP "Baixar todos". Retorna null enquanto o pacote
 * ainda não foi gerado (404) — a UI mostra "em preparação".
 */
export function useZipPlanosInfo() {
  return useQuery<ZipPlanosInfo | null>({
    queryKey: ['zip-planos-info'],
    queryFn: async () => {
      const res = await apiFetch(CAMINHO_METADADOS, { cache: 'no-store' });
      if (res.status === 404) return null;
      if (!res.ok) {
        throw new Error(await mensagemDeErro(res, 'Erro ao consultar o pacote de planos.'));
      }
      return res.json();
    },
    staleTime: 5 * 60 * 1000,
  });
}
