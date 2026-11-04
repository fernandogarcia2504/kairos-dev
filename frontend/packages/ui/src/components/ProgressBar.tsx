import { motion } from 'motion/react';
import { cn } from '../lib/cn';
import { ease } from '../motion/presets';

/** Barra de progreso (pista gris + avance verde). `valor` de 0 a 100. Se anima al cambiar. */
export function ProgressBar({ valor, alto = 8, className, color = 'bg-marca' }: { valor: number; alto?: number; className?: string; color?: string }) {
  const v = Math.max(0, Math.min(100, Number.isFinite(valor) ? valor : 0));
  return (
    <div
      className={cn('w-full overflow-hidden bg-pista', className)}
      style={{ height: alto, borderRadius: alto }}
      role="progressbar"
      aria-valuenow={Math.round(v)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <motion.div
        className={cn('h-full', color)}
        style={{ borderRadius: alto }}
        initial={{ width: 0 }}
        animate={{ width: `${v}%` }}
        transition={{ duration: 0.7, ease }}
      />
    </div>
  );
}
