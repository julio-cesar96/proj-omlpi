import React from 'react';
import { ChevronDown } from 'lucide-react';

interface FiltroSelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}

/**
 * Select dos filtros de Localidades com seta própria: a seta nativa do
 * navegador fica colada na borda e ignora o padding.
 */
export const FiltroSelect: React.FC<FiltroSelectProps> = ({ label, value, onChange, children }) => (
  <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
    <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-soft)' }}>{label}</span>
    <span style={{ position: 'relative', display: 'inline-flex' }}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{
          appearance: 'none',
          WebkitAppearance: 'none',
          height: '38px',
          padding: '0 36px 0 12px',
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
      </select>
      <ChevronDown
        size={16}
        aria-hidden
        style={{
          position: 'absolute',
          right: '12px',
          top: '50%',
          transform: 'translateY(-50%)',
          color: 'var(--text-soft)',
          pointerEvents: 'none',
        }}
      />
    </span>
  </label>
);
