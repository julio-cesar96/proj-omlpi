import React from 'react';

interface AvatarProps {
  name: string;
  roleName?: string;
  size?: number;
}

export const Avatar: React.FC<AvatarProps> = ({ name, roleName, size = 34 }) => {
  const getInitials = (n: string) => {
    const parts = n.trim().split(' ');
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return n.slice(0, 2).toUpperCase();
  };

  const getRoleBg = (role?: string) => {
    if (!role) return 'var(--primary)';
    const r = role.toLowerCase();
    if (r.includes('admin')) return 'var(--primary)';
    if (r.includes('editor')) return 'var(--secondary)';
    if (r.includes('revis')) return 'var(--badge-purple-color)';
    return 'var(--primary)';
  };

  const initials = getInitials(name || 'Usuário');
  const bgColor = getRoleBg(roleName);

  return (
    <div
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: 'var(--radius-avatar, 50%)',
        background: bgColor,
        color: '#FFFFFF',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: Math.round(size * 0.38),
        fontWeight: 800,
        fontFamily: 'var(--font-heading)',
        letterSpacing: '0.02em',
        lineHeight: 1,
        flexShrink: 0,
        userSelect: 'none',
      }}
    >
      {initials}
    </div>
  );
};
