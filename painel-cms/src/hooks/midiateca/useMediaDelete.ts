import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { mensagemDeErro } from '../../lib/erros';

export function useMediaDelete() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, number>({
    mutationFn: async (id) => {
      const res = await apiFetch(`/upload/files/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        if (res.status === 403) {
          throw new Error('Você não tem permissão para excluir este arquivo.');
        }
        throw new Error(await mensagemDeErro(res, 'Erro ao excluir o arquivo.'));
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['media-files'] });
      queryClient.invalidateQueries({ queryKey: ['media-count'] });
      queryClient.invalidateQueries({ queryKey: ['storage-usage'] });
    },
  });
}
