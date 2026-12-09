import React from 'react';
import { Download } from 'lucide-react';
import { STRAPI_URL } from '../../lib/api';
import { useZipPlanosInfo } from '../../hooks/localidades/useZipPlanosInfo';

function formatarTamanho(bytes: number): string {
  const gb = bytes / 1024 ** 3;
  if (gb >= 1) return `${gb.toFixed(1).replace('.', ',')} GB`;
  return `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`;
}

function formatarData(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

// Mesmo visual do botão "Novo plano" (Planos.tsx).
const estiloBotao: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '7px',
  height: '40px',
  padding: '0 18px',
  borderRadius: '11px',
  background: 'var(--primary)',
  color: '#FFFFFF',
  fontSize: '13.5px',
  fontWeight: 700,
  boxShadow: 'var(--shadow-btn)',
  border: 'none',
  whiteSpace: 'nowrap',
  textDecoration: 'none',
  cursor: 'pointer',
};

const estiloBotaoDesabilitado: React.CSSProperties = {
  ...estiloBotao,
  opacity: 0.5,
  boxShadow: 'none',
  cursor: 'not-allowed',
};

// Mesmo visual da pílula "X GB de mídia" (Midiateca.tsx).
const estiloPilula: React.CSSProperties = {
  fontSize: '12.5px',
  color: 'var(--text-soft)',
  fontWeight: 600,
  background: 'var(--card)',
  border: '1px solid var(--border)',
  padding: '9px 14px',
  borderRadius: '11px',
  whiteSpace: 'nowrap',
};

/**
 * Ação "Baixar todos" do cabeçalho de Localidades.
 *
 * Link direto para o ZIP pré-gerado pelo Strapi — público, e o navegador
 * consegue retomar o download se a conexão cair. Enquanto o pacote não
 * existe (ou a consulta falha), o botão aparece desabilitado com tooltip.
 */
export const BaixarTodosButton: React.FC = () => {
  const { data: info, isLoading } = useZipPlanosInfo();

  if (!info) {
    return (
      <button
        type="button"
        disabled
        style={estiloBotaoDesabilitado}
        title={
          isLoading
            ? 'Verificando o pacote de planos…'
            : 'O pacote com todos os planos ainda não foi gerado. Ele é atualizado automaticamente toda madrugada.'
        }
      >
        <Download size={16} strokeWidth={2.6} />
        Baixar todos
      </button>
    );
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
      <div
        style={estiloPilula}
        title={`Pacote atualizado automaticamente toda madrugada. Última atualização: ${new Date(info.gerado_em).toLocaleString('pt-BR')}.`}
      >
        {info.total_arquivos.toLocaleString('pt-BR')} planos · {formatarTamanho(info.tamanho_bytes)} · atualizado em{' '}
        {formatarData(info.gerado_em)}
      </div>
      <a
        href={`${STRAPI_URL}${info.url}`}
        download
        style={estiloBotao}
        title="Baixa um .zip com o PDF de cada localidade e um índice (indice.csv)."
      >
        <Download size={16} strokeWidth={2.6} />
        Baixar todos
      </a>
    </div>
  );
};
