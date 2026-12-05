import React from 'react';
import { ExternalLink, FileText, Loader2 } from 'lucide-react';
import { STRAPI_URL } from '../../lib/api';
import type { StrapiFile } from '../../lib/strapi';

interface EnvioPdfComparisonProps {
  arquivoNome: string;
  arquivoTamanho?: number | null;
  currentPlan?: StrapiFile | null;
  currentIsLaw?: boolean;
  isLoadingPreview: boolean;
  previewError: string | null;
  onOpenSubmittedPdf: () => void;
}

function formatBytes(bytes?: number | null): string {
  if (!bytes) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatStrapiKb(kb?: number): string {
  if (!kb) return '';
  if (kb >= 1024) return `${(kb / 1024).toFixed(2)} MB`;
  return `${Math.round(kb)} KB`;
}

export const EnvioPdfComparison: React.FC<EnvioPdfComparisonProps> = ({
  arquivoNome,
  arquivoTamanho,
  currentPlan,
  currentIsLaw,
  isLoadingPreview,
  previewError,
  onOpenSubmittedPdf,
}) => {
  const currentUrl = currentPlan?.url
    ? currentPlan.url.startsWith('http')
      ? currentPlan.url
      : `${STRAPI_URL}${currentPlan.url}`
    : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div
        style={{
          fontSize: '11.5px',
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '.5px',
          color: 'var(--text-soft)',
        }}
      >
        {currentUrl ? 'Comparação de documentos' : 'Documento enviado'}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: currentUrl ? 'repeat(2, minmax(0, 1fr))' : '1fr',
          gap: '12px',
        }}
      >
        {/* Card do PDF enviado (R2) */}
        <div
          style={{
            borderRadius: '12px',
            border: '1px solid var(--primary)',
            background: 'rgba(234, 88, 12, 0.05)',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '14px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span
              style={{
                fontSize: '10.5px',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '.5px',
                color: 'var(--primary)',
              }}
            >
              PDF enviado (novo)
            </span>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
              <FileText
                size={16}
                style={{ color: 'var(--primary)', flexShrink: 0, marginTop: '2px' }}
              />
              <span
                style={{
                  fontSize: '13.5px',
                  fontWeight: 700,
                  color: 'var(--text-h)',
                  wordBreak: 'break-word',
                }}
              >
                {arquivoNome}
              </span>
            </div>
            {arquivoTamanho ? (
              <span style={{ fontSize: '12px', color: 'var(--text-soft)' }}>
                {formatBytes(arquivoTamanho)}
              </span>
            ) : null}
          </div>

          <button
            type="button"
            disabled={isLoadingPreview}
            onClick={onOpenSubmittedPdf}
            style={{
              width: '100%',
              height: '38px',
              borderRadius: '10px',
              border: 'none',
              background: 'var(--primary)',
              color: '#FFFFFF',
              fontSize: '12.5px',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              cursor: isLoadingPreview ? 'not-allowed' : 'pointer',
              opacity: isLoadingPreview ? 0.65 : 1,
            }}
          >
            {isLoadingPreview ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                Gerando link...
              </>
            ) : (
              <>
                <ExternalLink size={14} />
                Visualizar PDF enviado
              </>
            )}
          </button>
        </div>

        {/* Card do plano atual no Strapi */}
        {currentUrl && (
          <div
            style={{
              borderRadius: '12px',
              border: '1px solid var(--border)',
              background: 'var(--bg)',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span
                style={{
                  fontSize: '10.5px',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '.5px',
                  color: 'var(--text-soft)',
                }}
              >
                Plano atual publicado {currentIsLaw ? '(Lei)' : ''}
              </span>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                <FileText
                  size={16}
                  style={{ color: 'var(--text-soft)', flexShrink: 0, marginTop: '2px' }}
                />
                <span
                  style={{
                    fontSize: '13.5px',
                    fontWeight: 700,
                    color: 'var(--text-h)',
                    wordBreak: 'break-word',
                  }}
                >
                  {currentPlan?.name || 'Documento atual'}
                </span>
              </div>
              {currentPlan?.size ? (
                <span style={{ fontSize: '12px', color: 'var(--text-soft)' }}>
                  {formatStrapiKb(currentPlan.size)}
                </span>
              ) : null}
            </div>

            <a
              href={currentUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                width: '100%',
                height: '38px',
                borderRadius: '10px',
                border: '1px solid var(--border)',
                background: 'var(--card)',
                color: 'var(--text)',
                fontSize: '12.5px',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                textDecoration: 'none',
              }}
            >
              <ExternalLink size={14} />
              Abrir plano atual
            </a>
          </div>
        )}
      </div>

      {previewError && (
        <p style={{ margin: 0, fontSize: '12.5px', fontWeight: 600, color: '#be123c' }}>
          {previewError}
        </p>
      )}
    </div>
  );
};
