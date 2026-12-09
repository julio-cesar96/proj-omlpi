import React from 'react';
import { ChevronDown } from 'lucide-react';

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & {
  /** Versão menor da seta/recuo, para barras de ferramentas (ex.: editor de texto). */
  compacto?: boolean;
};

/**
 * <select> com seta própria. A seta nativa do navegador fica colada na
 * borda direita e ignora o padding; com appearance: none ela some de vez.
 *
 * Uso: troca direta de <select> por <Select>, mesmas props e mesmo style.
 * Largura, flex e margens do style vão para o contêiner (que posiciona a
 * seta); o resto vai para o próprio <select>.
 */
export const Select: React.FC<SelectProps> = ({ style = {}, compacto = false, children, ...props }) => {
  const { width, flex, margin, marginTop, marginRight, marginBottom, marginLeft, ...estiloSelect } = style;
  const tamanhoSeta = compacto ? 14 : 16;
  const recuoSeta = compacto ? 8 : 12;

  return (
    <span
      style={{
        position: 'relative',
        display: width ? 'flex' : 'inline-flex',
        width,
        flex,
        margin,
        marginTop,
        marginRight,
        marginBottom,
        marginLeft,
      }}
    >
      <select
        {...props}
        style={{
          ...estiloSelect,
          width: width ? '100%' : undefined,
          appearance: 'none',
          WebkitAppearance: 'none',
          paddingRight: recuoSeta + tamanhoSeta + 8,
        }}
      >
        {children}
      </select>
      <ChevronDown
        size={tamanhoSeta}
        aria-hidden
        style={{
          position: 'absolute',
          right: recuoSeta,
          top: '50%',
          transform: 'translateY(-50%)',
          color: 'var(--text-soft)',
          pointerEvents: 'none',
          opacity: props.disabled ? 0.5 : 1,
        }}
      />
    </span>
  );
};
