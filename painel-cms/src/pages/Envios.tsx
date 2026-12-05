import React, { useEffect, useState } from 'react';
import { Inbox } from 'lucide-react';
import { EnvioTabBar } from '../components/envios/EnvioTabBar';
import { EnvioTable } from '../components/envios/EnvioTable';
import { EnvioDrawer } from '../components/envios/EnvioDrawer';
import { Toast } from '../components/ui/Toast';
import { useEnvios } from '../hooks/envios/useEnvios';
import { useEnviosCount } from '../hooks/envios/useEnviosCount';
import type { EnvioPlano, EnvioStatus } from '../lib/strapi';

const PAGE_SIZE = 20;

export const Envios: React.FC = () => {
  const [status, setStatus] = useState<EnvioStatus>('pendente');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedEnvio, setSelectedEnvio] = useState<EnvioPlano | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const { counts } = useEnviosCount();
  const { data: envios = [], isLoading } = useEnvios({
    status,
    _q: debouncedSearch || undefined,
    _start: (page - 1) * PAGE_SIZE,
    _limit: PAGE_SIZE,
    _sort: 'created_at:desc',
  });

  const handleChangeStatus = (next: EnvioStatus) => {
    setStatus(next);
    setPage(1);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Cabeçalho (mesmo padrão de Guias e Localidades) */}
      <div>
        <h1
          style={{
            fontSize: '24px',
            fontWeight: 800,
            color: 'var(--text-h)',
            margin: 0,
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <Inbox size={24} style={{ color: 'var(--primary)' }} />
          Envios de Planos
        </h1>
        <p
          style={{
            margin: '4px 0 0',
            fontSize: '14px',
            color: 'var(--text-soft)',
          }}
        >
          Revise os planos enviados pelo site público. Ao aprovar, o PDF é
          publicado na localidade e o mapa é atualizado imediatamente.
        </p>
      </div>

      <EnvioTabBar
        activeStatus={status}
        counts={counts}
        onChangeStatus={handleChangeStatus}
      />

      <EnvioTable
        envios={envios}
        isLoading={isLoading}
        search={search}
        onSearchChange={setSearch}
        page={page}
        pageSize={PAGE_SIZE}
        totalCount={debouncedSearch ? envios.length : counts[status]}
        onPageChange={setPage}
        onSelect={setSelectedEnvio}
      />

      <EnvioDrawer
        envio={selectedEnvio}
        onClose={() => setSelectedEnvio(null)}
        onSuccessToast={(msg) => setToastMsg(msg)}
      />

      {toastMsg && (
        <Toast
          message={toastMsg}
          visible={true}
          onClose={() => setToastMsg(null)}
        />
      )}
    </div>
  );
};
