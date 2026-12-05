import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { mensagemDeErro } from '../../lib/erros';
import { nextAdminFetch } from '../../lib/nextApi';
import type { EnvioPlano } from '../../lib/strapi';

interface AprovarInput {
  envioId: number;
  isLaw: boolean;
}

interface AprovarResponse {
  ok: boolean;
  envioId: number;
  localeId: number;
  fileId: number;
  revisado_em: string;
  revisado_por: string;
}

interface RejeitarInput {
  envioId: number;
  motivo: string;
  revisadoPor: string;
}

export function useEnvioMutations() {
  const queryClient = useQueryClient();

  const invalidateEnvios = () => {
    queryClient.invalidateQueries({ queryKey: ['envios'] });
    queryClient.invalidateQueries({ queryKey: ['envios-count'] });
  };

  const aprovarEnvio = useMutation<AprovarResponse, Error, AprovarInput>({
    mutationFn: async ({ envioId, isLaw }) => {
      const res = await nextAdminFetch('/api/admin/envios/aprovar', {
        method: 'POST',
        body: JSON.stringify({ envioId, isLaw }),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(body.message || 'Erro ao aprovar envio.');
      }

      return res.json();
    },
    onSuccess: () => {
      invalidateEnvios();
      queryClient.invalidateQueries({ queryKey: ['locales'] });
      queryClient.invalidateQueries({ queryKey: ['locales-count'] });
    },
  });

  const rejeitarEnvio = useMutation<EnvioPlano, Error, RejeitarInput>({
    mutationFn: async ({ envioId, motivo, revisadoPor }) => {
      const res = await apiFetch(`/envio-planos/${envioId}`, {
        method: 'PUT',
        body: JSON.stringify({
          status: 'rejeitado',
          motivo_rejeicao: motivo.trim(),
          revisado_em: new Date().toISOString(),
          revisado_por: revisadoPor,
        }),
      });

      if (!res.ok) {
        throw new Error(await mensagemDeErro(res, 'Erro ao rejeitar envio.'));
      }

      return res.json();
    },
    onSuccess: () => {
      invalidateEnvios();
    },
  });

  return { aprovarEnvio, rejeitarEnvio };
}
