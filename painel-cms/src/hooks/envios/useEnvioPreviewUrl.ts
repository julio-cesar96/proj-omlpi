import { useMutation } from '@tanstack/react-query';
import { nextAdminFetch } from '../../lib/nextApi';

interface PreviewUrlResponse {
  url: string;
  expiresInSeconds: number;
}

export function useEnvioPreviewUrl() {
  return useMutation<PreviewUrlResponse, Error, string>({
    mutationFn: async (key: string) => {
      const res = await nextAdminFetch(
        `/api/admin/envios/preview-url?key=${encodeURIComponent(key)}`,
        { method: 'GET' }
      );

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(
          body.message || 'Não foi possível abrir o PDF enviado.'
        );
      }

      return res.json();
    },
  });
}
