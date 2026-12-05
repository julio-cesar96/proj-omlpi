import React, { useEffect, useState } from 'react';
import {
  X,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Loader2,
  MapPin,
  Mail,
  User,
  Calendar,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useEnvioMutations } from '../../hooks/envios/useEnvioMutations';
import { useEnvioPreviewUrl } from '../../hooks/envios/useEnvioPreviewUrl';
import type { EnvioPlano, Locale } from '../../lib/strapi';
import { EnvioPdfComparison } from './EnvioPdfComparison';
import { EnvioApproveModal } from './EnvioApproveModal';

interface EnvioDrawerProps {
  envio: EnvioPlano | null;
  onClose: () => void;
  onSuccessToast: (message: string) => void;
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const EnvioDrawer: React.FC<EnvioDrawerProps> = ({
  envio,
  onClose,
  onSuccessToast,
}) => {
  const { user } = useAuth();
  const previewMutation = useEnvioPreviewUrl();
  const { aprovarEnvio, rejeitarEnvio } = useEnvioMutations();

  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [rejectMode, setRejectMode] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setApproveModalOpen(false);
    setRejectMode(false);
    setMotivo('');
    setActionError(null);
    previewMutation.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [envio?.id]);

  if (!envio) return null;

  const localeObj: Locale | null =
    envio.locale && typeof envio.locale === 'object' ? envio.locale : null;
  const localeLabel = localeObj
    ? localeObj.type === 'city' && localeObj.state
      ? `${localeObj.name} (${localeObj.state})`
      : localeObj.name
    : typeof envio.locale === 'number'
    ? `Localidade #${envio.locale}`
    : 'Localidade não informada';

  const currentPlan = localeObj?.plan ?? null;
  const willReplace = Boolean(currentPlan) || envio.substitui_plano;
  const isPending = envio.status === 'pendente';

  const handleOpenSubmittedPdf = async () => {
    setActionError(null);
    try {
      const { url } = await previewMutation.mutateAsync(envio.arquivo_key);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao abrir PDF.');
    }
  };

  const handleConfirmApprove = async (isLaw: boolean) => {
    setActionError(null);
    try {
      await aprovarEnvio.mutateAsync({ envioId: envio.id, isLaw });
      setApproveModalOpen(false);
      onSuccessToast('Plano aprovado e publicado no mapa com sucesso!');
      onClose();
    } catch (err) {
      setApproveModalOpen(false);
      setActionError(err instanceof Error ? err.message : 'Erro ao aprovar envio.');
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!motivo.trim()) {
      setActionError('Informe o motivo da rejeição.');
      return;
    }
    setActionError(null);
    try {
      const revisor = user?.email || user?.username || 'Equipe';
      await rejeitarEnvio.mutateAsync({
        envioId: envio.id,
        motivo: motivo.trim(),
        revisadoPor: revisor,
      });
      onSuccessToast('Envio rejeitado.');
      onClose();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao rejeitar envio.');
    }
  };

  return (
    <>
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 900,
          display: 'flex',
          justifyContent: 'flex-end',
        }}
      >
        {/* Backdrop */}
        <div
          onClick={onClose}
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(44, 44, 20, 0.35)',
          }}
        />

        {/* Painel lateral */}
        <div
          style={{
            position: 'relative',
            width: '100%',
            maxWidth: '640px',
            height: '100vh',
            background: 'var(--card)',
            borderLeft: '1px solid var(--border)',
            boxShadow: 'var(--shadow-lg)',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: '20px 24px',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '16px',
            }}
          >
            <div>
              <div
                style={{
                  fontSize: '11px',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '.6px',
                  color: 'var(--primary)',
                }}
              >
                Revisão de envio #{envio.id}
              </div>
              <h2
                style={{
                  margin: '4px 0 0',
                  fontSize: '20px',
                  fontWeight: 800,
                  color: 'var(--text-h)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <MapPin size={18} style={{ color: 'var(--primary)', flexShrink: 0 }} />
                {localeLabel}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar revisão"
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                border: '1px solid var(--border)',
                background: 'var(--bg)',
                color: 'var(--text-soft)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <X size={18} />
            </button>
          </div>

          {/* Body */}
          <div
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '20px',
            }}
          >
            {willReplace && isPending && (
              <div
                style={{
                  borderRadius: '12px',
                  border: '1px solid #fcd34d',
                  background: '#fffbeb',
                  padding: '14px 16px',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '12px',
                  fontSize: '13px',
                  color: '#78350f',
                  lineHeight: 1.45,
                }}
              >
                <AlertTriangle
                  size={18}
                  style={{ color: '#b45309', flexShrink: 0, marginTop: '2px' }}
                />
                <div>
                  <div style={{ fontWeight: 700, marginBottom: '2px' }}>
                    Esta localidade já possui um plano publicado.
                  </div>
                  <div>
                    {envio.ciente_substituicao
                      ? 'O remetente confirmou estar ciente da substituição.'
                      : 'Compare o PDF enviado com o plano atual antes de aprovar.'}
                  </div>
                </div>
              </div>
            )}

            {/* Dados do remetente */}
            <div
              style={{
                borderRadius: '12px',
                border: '1px solid var(--border)',
                background: 'var(--bg)',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              <div
                style={{
                  fontSize: '11.5px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '.5px',
                  color: 'var(--text-soft)',
                }}
              >
                Dados do remetente
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: '10px',
                  fontSize: '13.5px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text)' }}>
                  <User size={15} style={{ color: 'var(--text-soft)', flexShrink: 0 }} />
                  <span style={{ fontWeight: 700 }}>{envio.nome}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text)' }}>
                  <Mail size={15} style={{ color: 'var(--text-soft)', flexShrink: 0 }} />
                  <span style={{ wordBreak: 'break-all' }}>{envio.email}</span>
                </div>
                <div
                  style={{
                    gridColumn: '1 / -1',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '12.5px',
                    color: 'var(--text-soft)',
                  }}
                >
                  <Calendar size={14} style={{ flexShrink: 0 }} />
                  <span>Enviado em {formatDateTime(envio.created_at)}</span>
                </div>
              </div>

              <div style={{ paddingTop: '10px', borderTop: '1px solid var(--border)' }}>
                <div
                  style={{
                    fontSize: '11.5px',
                    fontWeight: 700,
                    color: 'var(--text-soft)',
                    marginBottom: '4px',
                  }}
                >
                  Mensagem
                </div>
                <p
                  style={{
                    margin: 0,
                    fontSize: '13.5px',
                    color: 'var(--text)',
                    whiteSpace: 'pre-wrap',
                    lineHeight: 1.5,
                  }}
                >
                  {envio.mensagem}
                </p>
              </div>
            </div>

            {/* Comparação de PDFs */}
            <EnvioPdfComparison
              arquivoNome={envio.arquivo_nome}
              arquivoTamanho={envio.arquivo_tamanho}
              currentPlan={currentPlan}
              currentIsLaw={Boolean(localeObj?.is_law)}
              isLoadingPreview={previewMutation.isPending}
              previewError={
                previewMutation.error instanceof Error
                  ? previewMutation.error.message
                  : null
              }
              onOpenSubmittedPdf={handleOpenSubmittedPdf}
            />

            {/* Histórico de revisão */}
            {!isPending && (
              <div
                style={{
                  borderRadius: '12px',
                  border: '1px solid var(--border)',
                  background: 'var(--bg)',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  fontSize: '13.5px',
                }}
              >
                <div
                  style={{
                    fontSize: '11.5px',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '.5px',
                    color: 'var(--text-soft)',
                  }}
                >
                  Decisão registrada
                </div>
                <div>
                  <strong>Status:</strong>{' '}
                  {envio.status === 'aprovado' ? 'Aprovado' : 'Rejeitado'}
                </div>
                <div style={{ fontSize: '12.5px', color: 'var(--text-soft)' }}>
                  Revisado por <strong>{envio.revisado_por || '—'}</strong> em{' '}
                  {formatDateTime(envio.revisado_em)}
                </div>
                {envio.status === 'rejeitado' && envio.motivo_rejeicao && (
                  <div style={{ paddingTop: '8px', marginTop: '4px', borderTop: '1px solid var(--border)' }}>
                    <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-soft)', marginBottom: '4px' }}>
                      Motivo da rejeição
                    </div>
                    <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{envio.motivo_rejeicao}</p>
                  </div>
                )}
              </div>
            )}

            {/* Formulário de rejeição */}
            {isPending && rejectMode && (
              <form
                onSubmit={handleConfirmReject}
                style={{
                  borderRadius: '12px',
                  border: '1px solid rgba(212, 24, 61, 0.3)',
                  background: 'rgba(212, 24, 61, 0.05)',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <label
                  htmlFor="motivo-rejeicao"
                  style={{ fontSize: '12.5px', fontWeight: 700, color: '#9f1239' }}
                >
                  Motivo da rejeição *
                </label>
                <textarea
                  id="motivo-rejeicao"
                  rows={3}
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  disabled={rejeitarEnvio.isPending}
                  placeholder="Explique por que este documento não pode ser publicado..."
                  style={{
                    width: '100%',
                    borderRadius: '10px',
                    border: '1px solid var(--border)',
                    background: 'var(--card)',
                    padding: '10px 12px',
                    fontSize: '13.5px',
                    color: 'var(--text)',
                    resize: 'none',
                    outline: 'none',
                  }}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  <button
                    type="button"
                    disabled={rejeitarEnvio.isPending}
                    onClick={() => {
                      setRejectMode(false);
                      setActionError(null);
                    }}
                    style={{
                      height: '36px',
                      padding: '0 14px',
                      borderRadius: '9px',
                      border: '1px solid var(--border)',
                      background: 'var(--card)',
                      color: 'var(--text)',
                      fontSize: '12.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={rejeitarEnvio.isPending}
                    style={{
                      height: '36px',
                      padding: '0 16px',
                      borderRadius: '9px',
                      border: 'none',
                      background: '#d4183d',
                      color: '#FFFFFF',
                      fontSize: '12.5px',
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      cursor: rejeitarEnvio.isPending ? 'not-allowed' : 'pointer',
                      opacity: rejeitarEnvio.isPending ? 0.65 : 1,
                    }}
                  >
                    {rejeitarEnvio.isPending ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        Salvando...
                      </>
                    ) : (
                      'Confirmar rejeição'
                    )}
                  </button>
                </div>
              </form>
            )}

            {actionError && (
              <div
                role="alert"
                style={{
                  borderRadius: '10px',
                  border: '1px solid rgba(212, 24, 61, 0.3)',
                  background: 'rgba(212, 24, 61, 0.08)',
                  padding: '12px 14px',
                  fontSize: '13px',
                  fontWeight: 600,
                  color: '#be123c',
                }}
              >
                {actionError}
              </div>
            )}
          </div>

          {/* Footer */}
          {isPending && !rejectMode && (
            <div
              style={{
                padding: '16px 24px',
                borderTop: '1px solid var(--border)',
                background: 'var(--card)',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '10px',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setRejectMode(true);
                  setActionError(null);
                }}
                style={{
                  height: '40px',
                  padding: '0 16px',
                  borderRadius: '11px',
                  border: '1px solid rgba(212, 24, 61, 0.35)',
                  background: 'var(--card)',
                  color: '#d4183d',
                  fontSize: '13px',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  cursor: 'pointer',
                }}
              >
                <XCircle size={16} />
                Rejeitar
              </button>
              <button
                type="button"
                onClick={() => setApproveModalOpen(true)}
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
                  gap: '6px',
                  cursor: 'pointer',
                }}
              >
                <CheckCircle2 size={16} />
                Aprovar e publicar
              </button>
            </div>
          )}
        </div>
      </div>

      <EnvioApproveModal
        open={approveModalOpen}
        localeLabel={localeLabel}
        willReplace={willReplace}
        defaultIsLaw={Boolean(localeObj?.is_law)}
        isSubmitting={aprovarEnvio.isPending}
        onCancel={() => setApproveModalOpen(false)}
        onConfirm={handleConfirmApprove}
      />
    </>
  );
};
