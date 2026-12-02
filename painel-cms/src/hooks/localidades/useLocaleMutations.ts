import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { mensagemDeErro } from '../../lib/erros';
import type { Locale, LocaleUpdatePayload } from '../../lib/strapi';

export function useLocaleMutations() {
  const queryClient = useQueryClient();

  const updateLocale = useMutation<
    Locale,
    Error,
    { id: number; payload: LocaleUpdatePayload }
  >({
    mutationFn: async ({ id, payload }) => {
      const res = await apiFetch(`/locales/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error(await mensagemDeErro(res, 'Erro ao atualizar localidade.'));
      }

      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['locales'] });
      queryClient.invalidateQueries({ queryKey: ['locales-count'] });
    },
  });

  return { updateLocale };
}
