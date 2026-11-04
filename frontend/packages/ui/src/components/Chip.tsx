import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { cn } from '../lib/cn';

export type EstadoChip = 'exito' | 'peligro' | 'advertencia' | 'info' | 'neutro' | 'contorno';

// Figma "Chip de estado": Éxito (aceptado, pagado, regular), Peligro (en riesgo, vencido),
// Advertencia (tarde, por pagar), Info (en validación), Neutro (datos), Contorno (pendiente).
const estilos: Record<EstadoChip, string> = {
  exito: 'bg-exito-fondo text-exito',
  peligro: 'bg-peligro-fondo text-peligro',
  advertencia: 'bg-advertencia-fondo text-advertencia',
  info: 'bg-info-fondo text-info',
  neutro: 'bg-neutro-fondo text-neutro',
  contorno: 'bg-superficie text-neutro border border-borde-fuerte',
};

export function Chip({ estado = 'neutro', children, className }: { estado?: EstadoChip; children: ReactNode; className?: string }) {
  return (
    <motion.span
      layout="position"
      className={cn('inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-chip whitespace-nowrap', estilos[estado], className)}
    >
      {children}
    </motion.span>
  );
}
