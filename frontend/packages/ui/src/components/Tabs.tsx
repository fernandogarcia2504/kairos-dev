import { motion } from 'motion/react';
import { cn } from '../lib/cn';

/**
 * Figma "Selector" (Primer / Segundo semestre, Videos / Clases en línea, Todos / Por pagar / Pagados):
 * fondo #ECECE6, padding 4, radio 10; opción activa blanca con sombra, radio 8, texto 14 SemiBold.
 * La pastilla blanca se desliza entre opciones.
 */
export function Segmentado<T extends string>({
  opciones,
  valor,
  onCambio,
  id,
  className,
  tamano = 'md',
}: {
  opciones: { valor: T; texto: string; contador?: number }[];
  valor: T;
  onCambio: (v: T) => void;
  id: string;
  className?: string;
  /** sm = Figma "Pestañas" (fondo pista, padding 3, texto 12–13) */
  tamano?: 'sm' | 'md';
}) {
  const sm = tamano === 'sm';
  return (
    <div role="tablist" className={cn('inline-flex items-start rounded-control', sm ? 'gap-0.5 bg-pista p-[3px]' : 'gap-1 bg-neutro-fondo p-1', className)}>
      {opciones.map((o) => {
        const activo = o.valor === valor;
        return (
          <button
            key={o.valor}
            role="tab"
            aria-selected={activo}
            type="button"
            onClick={() => onCambio(o.valor)}
            className={cn(
              'relative rounded-[8px] whitespace-nowrap transition-colors',
              sm ? cn('px-3 py-1.5', activo ? 'text-chip' : 'text-pequeno') : 'px-4 py-2 text-cuerpo',
              activo ? 'font-semibold text-texto' : 'text-texto-2 hover:text-texto'
            )}
          >
            {activo && <motion.span layoutId={`seg-${id}`} className="absolute inset-0 rounded-[8px] bg-superficie shadow-tarjeta" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
            <span className="relative">
              {o.texto}
              {o.contador !== undefined && <span className="ml-1.5 font-normal text-texto-2">{o.contador}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
