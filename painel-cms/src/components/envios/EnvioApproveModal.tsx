import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';

interface EnvioApproveModalProps {
  open: boolean;
  localeLabel: string;
  willReplace: boolean;
  defaultIsLaw: boolean;
  isSubmitting: boolean;
  onCancel: () => void;
  onConfirm: (isLaw: boolean) => void;
}

export const EnvioApproveModal: React.FC<EnvioApproveModalProps> = ({
  open,
  localeLabel,
  willReplace,
  defaultIsLaw,
  isSubmitting,
  onCancel,
  onConfirm,
}) => {
  const [isLaw, setIsLaw] = useState(defaultIsLaw);

  useEffect(() => {
    if (open) setIsLaw(defaultIsLaw);
  }, [open, defaultIsLaw]);

  if (!open) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        onClick={isSubmitting ? undefined : onCancel}
        style={{
          position: 'absolute',
          inset: 0,
          background: 'rgba(44, 44, 20, 0.42)',
        }}
      />
      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '460px',
          background: 'var(--card)',
          border: '1px solid var(--border)',
          borderRadius: '18px',
          boxShadow: 'var(--shadow-lg)',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <div>
          <h3
            style={{
              margin: 0,
              fontSize: '18px',
              fontWeight: 800,
              color: 'var(--text-h)',
            }}
          >
            Confirmar aprovação
          </h3>
          <p
            style={{
              margin: '6px 0 0',
              fontSize: '13.5px',
              color: 'var(--text-soft)',
              lineHeight: 1.5,
            }}
          >
            O PDF enviado será copiado para a biblioteca de mídia do Strapi,
            publicado em <strong>{localeLabel}</strong> e o mapa do site será
            atualizado imediatamente.
          </p>
        </div>

        {willReplace && (
          <div
            style={{
              borderRadius: '12px',
              border: '1px solid #fcd34d',
              background: '#fffbeb',
              padding: '12px 14px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px',
              fontSize: '12.5px',
              color: '#78350f',
              lineHeight: 1.45,
            }}
          >
            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px', color: '#b45309' }} />
            <span>
              <strong>Substituição de plano:</strong> {localeLabel} já possui um
              documento publicado. Ao aprovar, o novo PDF substituirá o plano
              atual no mapa.
            </span>
          </div>
        )}

        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '12px 14px',
            borderRadius: '12px',
            border: '1px solid var(--border)',
            background: 'var(--bg)',
            cursor: 'pointer',
            userSelect: 'none',
          }}
        >
          <input
            type="checkbox"
            checked={isLaw}
            disabled={isSubmitting}
            onChange={(e) => setIsLaw(e.target.checked)}
            style={{ width: '16px', height: '16px', accentColor: 'var(--primary)' }}
          />
          <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text)' }}>
            Este documento é uma Lei (<code>is_law</code>)
          </span>
        </label>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            style={{
              height: '40px',
              padding: '0 16px',
              borderRadius: '11px',
              border: '1px solid var(--border)',
              background: 'var(--card)',
              color: 'var(--text)',
              fontSize: '13px',
              fontWeight: 700,
              cursor: isSubmitting ? 'not-allowed' : 'pointer',
              opacity: isSubmitting ? 0.5 : 1,
            }}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => onConfirm(isLaw)}
            style={{
              height: '40px',
              padding: '0 20px',
              borderRadius: '11px',
              border: 'none',
              background: 'var(--primary)',
              color: '#FFFFFF',
              fontSize: '13px',
              fontWeight: 800,
              boxShadow: 'var(--shadow-btn)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              cursor: isSubmitting ? 'not-allowed' : 'pointer',
              opacity: isSubmitting ? 0.65 : 1,
            }}
          >
            {isSubmitting ? (
              <>
                <Loader2 size={15} className="animate-spin" />
                Aprovando...
              </>
            ) : (
              <>
                <CheckCircle2 size={15} />
                Aprovar e publicar
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
