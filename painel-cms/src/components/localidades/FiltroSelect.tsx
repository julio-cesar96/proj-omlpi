import React from 'react';
import { Select } from '../ui/Select';

interface FiltroSelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}

/** Select rotulado dos filtros de Localidades (UF, Tipo). */
export const FiltroSelect: React.FC<FiltroSelectProps> = ({ label, value, onChange, children }) => (
  <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
    <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-soft)' }}>{label}</span>
    <Select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      style={{
        height: '38px',
        padding: '0 12px',
        borderRadius: '10px',
        border: '1px solid var(--border)',
        background: 'var(--card)',
        fontSize: '13px',
        fontWeight: 600,
        color: 'var(--text)',
        outline: 'none',
        cursor: 'pointer',
      }}
    >
      {children}
    </Select>
  </label>
);
