import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { mensagemDeErro } from '../../lib/erros';
import type { EnvioPlano, EnviosListParams } from '../../lib/strapi';

export function useEnvios(params: EnviosListParams = {}) {
  return useQuery<EnvioPlano[]>({
    queryKey: ['envios', params],
    queryFn: async () => {
      const searchParams = new URLSearchParams();

      if (params.status) searchParams.append('status', params.status);
      if (params._q) searchParams.append('_q', params._q);
      if (params._start !== undefined) {
        searchParams.append('_start', params._start.toString());
      }
      if (params._limit !== undefined) {
        searchParams.append('_limit', params._limit.toString());
      }
      searchParams.append('_sort', params._sort || 'created_at:desc');

      const res = await apiFetch(`/envio-planos?${searchParams.toString()}`);
      if (!res.ok) {
        throw new Error(await mensagemDeErro(res, 'Erro ao carregar envios de planos.'));
      }
      return res.json();
    },
  });
}
