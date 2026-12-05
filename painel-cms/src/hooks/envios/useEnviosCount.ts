import { useQueries } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import type { EnvioStatus } from '../../lib/strapi';

const STATUSES: EnvioStatus[] = ['pendente', 'aprovado', 'rejeitado'];

async function fetchCount(status: EnvioStatus): Promise<number> {
  const res = await apiFetch(`/envio-planos/count?status=${status}`);
  if (!res.ok) return 0;
  const total = await res.json();
  return typeof total === 'number' ? total : 0;
}

export function useEnviosCount() {
  const results = useQueries({
    queries: STATUSES.map((status) => ({
      queryKey: ['envios-count', status],
      queryFn: () => fetchCount(status),
      staleTime: 30_000,
      refetchInterval: 60_000,
      retry: false,
    })),
  });

  const pendente = results[0]?.data ?? 0;
  const aprovado = results[1]?.data ?? 0;
  const rejeitado = results[2]?.data ?? 0;

  return {
    counts: {
      pendente,
      aprovado,
      rejeitado,
      all: pendente + aprovado + rejeitado,
    },
    isLoading: results.some((r) => r.isLoading),
  };
}
