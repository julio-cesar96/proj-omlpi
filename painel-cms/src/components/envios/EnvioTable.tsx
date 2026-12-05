import React from 'react';
import {
  Search,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
} from 'lucide-react';
import type { EnvioPlano, EnvioStatus, Locale } from '../../lib/strapi';

interface EnvioTableProps {
  envios: EnvioPlano[];
  isLoading: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  page: number;
  pageSize: number;
  totalCount: number;
  onPageChange: (page: number) => void;
  onSelect: (envio: EnvioPlano) => void;
}

const STATUS_STYLE: Record<
  EnvioStatus,
  { label: string; bg: string; color: string }
> = {
  pendente: {
    label: 'Pendente',
    bg: 'rgba(245, 158, 11, 0.14)',
    color: '#b45309',
  },
  aprovado: {
    label: 'Aprovado',
    bg: 'rgba(22, 163, 74, 0.14)',
    color: '#15803d',
  },
  rejeitado: {
    label: 'Rejeitado',
    bg: 'rgba(212, 24, 61, 0.12)',
    color: '#be123c',
  },
};

function formatBytes(bytes?: number | null): string {
  if (!bytes) return '—';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function resolveLocaleLabel(locale?: Locale | number | null): string {
  if (!locale) return '—';
  if (typeof locale === 'number') return `Localidade #${locale}`;
  return locale.type === 'city' && locale.state
    ? `${locale.name} (${locale.state})`
    : locale.name;
}

export const EnvioTable: React.FC<EnvioTableProps> = ({
  envios,
  isLoading,
  search,
  onSearchChange,
  page,
  pageSize,
  totalCount,
  onPageChange,
  onSelect,
}) => {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Barra de busca (mesmo padrão de Guias e Localidades) */}
      <div
        style={{
          background: 'var(--card)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          padding: '14px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          boxShadow: 'var(--shadow)',
        }}
      >
        <div
          style={{
            position: 'relative',
            flex: '1 1 280px',
            maxWidth: '420px',
          }}
        >
          <Search
            size={16}
            style={{
              position: 'absolute',
              left: '12px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-soft)',
              pointerEvents: 'none',
            }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar por remetente, e-mail ou arquivo..."
            style={{
              width: '100%',
              height: '38px',
              padding: '0 14px 0 36px',
              borderRadius: '10px',
              border: '1px solid var(--border)',
              background: 'var(--bg)',
              color: 'var(--text)',
              fontSize: '13.5px',
              outline: 'none',
            }}
          />
        </div>
        <span
          style={{
            fontSize: '13px',
            fontWeight: 600,
            color: 'var(--text-soft)',
          }}
        >
          {totalCount} {totalCount === 1 ? 'envio encontrado' : 'envios encontrados'}
        </span>
      </div>

      {/* Card da tabela */}
      <div
        style={{
          background: 'var(--card)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          boxShadow: 'var(--shadow)',
          overflow: 'hidden',
        }}
      >
        <div style={{ overflowX: 'auto' }}>
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              textAlign: 'left',
            }}
          >
            <thead>
              <tr
                style={{
                  borderBottom: '1px solid var(--border)',
                  background: 'var(--bg)',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  color: 'var(--text-soft)',
                  textTransform: 'uppercase',
                  letterSpacing: '.4px',
                }}
              >
                <th style={{ padding: '12px 16px' }}>Localidade</th>
                <th style={{ padding: '12px 16px' }}>Remetente</th>
                <th style={{ padding: '12px 16px' }}>Arquivo</th>
                <th style={{ padding: '12px 16px', width: '150px' }}>Enviado em</th>
                <th style={{ padding: '12px 16px', width: '120px' }}>Status</th>
                <th style={{ padding: '12px 16px', width: '110px', textAlign: 'right' }}>
                  Ações
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td
                    colSpan={6}
                    style={{
                      padding: '40px 16px',
                      textAlign: 'center',
                      color: 'var(--text-soft)',
                      fontSize: '14px',
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <Loader2 size={16} className="animate-spin" />
                      Carregando envios...
                    </span>
                  </td>
                </tr>
              )}

              {!isLoading && envios.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    style={{
                      padding: '44px 16px',
                      textAlign: 'center',
                      color: 'var(--text-soft)',
                      fontSize: '14px',
                    }}
                  >
                    Nenhum envio encontrado nesta categoria.
                  </td>
                </tr>
              )}

              {!isLoading &&
                envios.map((envio) => {
                  const badge = STATUS_STYLE[envio.status] ?? STATUS_STYLE.pendente;
                  return (
                    <tr
                      key={envio.id}
                      onClick={() => onSelect(envio)}
                      style={{
                        borderBottom: '1px solid var(--border)',
                        cursor: 'pointer',
                        transition: 'background 0.15s ease',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = 'var(--bg)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = 'transparent';
                      }}
                    >
                      <td style={{ padding: '14px 16px' }}>
                        <div
                          style={{
                            fontWeight: 700,
                            fontSize: '14px',
                            color: 'var(--text-h)',
                          }}
                        >
                          {resolveLocaleLabel(envio.locale)}
                        </div>
                        {envio.substitui_plano && (
                          <span
                            style={{
                              marginTop: '4px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '11px',
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: '6px',
                              background: 'rgba(245, 158, 11, 0.15)',
                              color: '#b45309',
                            }}
                          >
                            <AlertTriangle size={11} />
                            Substituição de plano
                          </span>
                        )}
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <div
                          style={{
                            fontWeight: 600,
                            fontSize: '13.5px',
                            color: 'var(--text)',
                          }}
                        >
                          {envio.nome}
                        </div>
                        <div
                          style={{
                            fontSize: '12px',
                            color: 'var(--text-soft)',
                            marginTop: '2px',
                          }}
                        >
                          {envio.email}
                        </div>
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                          }}
                        >
                          <span
                            style={{
                              fontSize: '10.5px',
                              fontWeight: 800,
                              padding: '2px 6px',
                              borderRadius: '6px',
                              background: 'rgba(234, 88, 12, 0.12)',
                              color: 'var(--primary)',
                              flexShrink: 0,
                            }}
                          >
                            PDF
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: '13px',
                                fontWeight: 600,
                                color: 'var(--text)',
                                maxWidth: '240px',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                              title={envio.arquivo_nome}
                            >
                              {envio.arquivo_nome}
                            </div>
                            <div
                              style={{
                                fontSize: '11.5px',
                                color: 'var(--text-soft)',
                              }}
                            >
                              {formatBytes(envio.arquivo_tamanho)}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td
                        style={{
                          padding: '14px 16px',
                          fontSize: '12.5px',
                          color: 'var(--text-soft)',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {formatDate(envio.created_at)}
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            padding: '4px 10px',
                            borderRadius: '20px',
                            fontSize: '12px',
                            fontWeight: 700,
                            background: badge.bg,
                            color: badge.color,
                          }}
                        >
                          {badge.label}
                        </span>
                      </td>

                      <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelect(envio);
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            height: '34px',
                            padding: '0 12px',
                            borderRadius: '9px',
                            border: '1px solid var(--border)',
                            background: 'var(--card)',
                            color: 'var(--text)',
                            fontSize: '12.5px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          <Eye size={14} />
                          Revisar
                        </button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        {/* Paginação */}
        {totalPages > 1 && (
          <div
            style={{
              padding: '12px 16px',
              borderTop: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '12.5px',
              color: 'var(--text-soft)',
            }}
          >
            <span>
              Página {page} de {totalPages}
            </span>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => onPageChange(page - 1)}
                aria-label="Página anterior"
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  background: 'var(--card)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: page <= 1 ? 'not-allowed' : 'pointer',
                  opacity: page <= 1 ? 0.45 : 1,
                }}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => onPageChange(page + 1)}
                aria-label="Próxima página"
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  background: 'var(--card)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: page >= totalPages ? 'not-allowed' : 'pointer',
                  opacity: page >= totalPages ? 0.45 : 1,
                }}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
