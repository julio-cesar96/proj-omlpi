import React from 'react';
import type { EnvioStatus } from '../../lib/strapi';

interface EnvioTabBarProps {
  activeStatus: EnvioStatus;
  counts: {
    pendente: number;
    aprovado: number;
    rejeitado: number;
  };
  onChangeStatus: (status: EnvioStatus) => void;
}

const TABS: Array<{ status: EnvioStatus; label: string }> = [
  { status: 'pendente', label: 'Pendentes' },
  { status: 'aprovado', label: 'Aprovados' },
  { status: 'rejeitado', label: 'Rejeitados' },
];

export const EnvioTabBar: React.FC<EnvioTabBarProps> = ({
  activeStatus,
  counts,
  onChangeStatus,
}) => {
  return (
    <div
      style={{
        display: 'flex',
        gap: '8px',
        overflowX: 'auto',
        paddingBottom: '4px',
      }}
    >
      {TABS.map((tab) => {
        const isActive = activeStatus === tab.status;
        const count = counts[tab.status];
        const isPendingWithItems = tab.status === 'pendente' && count > 0;

        return (
          <button
            key={tab.status}
            type="button"
            onClick={() => onChangeStatus(tab.status)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              height: '38px',
              padding: '0 16px',
              borderRadius: '11px',
              fontSize: '13px',
              fontWeight: 700,
              border: '1px solid var(--border)',
              background: isActive ? 'var(--text)' : 'var(--card)',
              color: isActive ? '#FFFFFF' : 'var(--text)',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              transition: 'all 0.15s ease',
            }}
          >
            {tab.label}
            <span
              style={{
                fontSize: '11.5px',
                fontWeight: 700,
                padding: '2px 7px',
                borderRadius: '12px',
                background: isActive
                  ? 'rgba(255, 255, 255, 0.2)'
                  : isPendingWithItems
                  ? 'rgba(245, 158, 11, 0.16)'
                  : 'var(--muted)',
                color: isActive
                  ? '#FFFFFF'
                  : isPendingWithItems
                  ? '#b45309'
                  : 'var(--text-soft)',
              }}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
};
