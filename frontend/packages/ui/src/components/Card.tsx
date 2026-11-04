import type { HTMLAttributes, ReactNode } from 'react';
import { motion, type HTMLMotionProps } from 'motion/react';
import { cn } from '../lib/cn';
import { aparecer } from '../motion/presets';

/** Tarjeta blanca, radio 14, borde 1 px y "Escuela/Sombra tarjeta". Aparece con animación si está dentro de un <Escalonado>. */
export function Card({ className, padding = 'p-6', ...rest }: HTMLMotionProps<'div'> & { padding?: string }) {
  return (
    <motion.div
      variants={aparecer}
      className={cn('rounded-tarjeta border border-borde bg-superficie shadow-tarjeta', padding, className)}
      {...rest}
    />
  );
}

/** Encabezado de tarjeta: título 18 SemiBold + acción de texto a la derecha. */
export function CardHeader({ titulo, accion, className, children }: { titulo: ReactNode; accion?: ReactNode; className?: string; children?: ReactNode }) {
  return (
    <div className={cn('flex w-full items-center justify-between gap-3', className)}>
      <div className="min-w-0">
        <h2 className="text-titulo-tarjeta text-texto">{titulo}</h2>
        {children}
      </div>
      {accion}
    </div>
  );
}

/** Fila con borde superior (listas dentro de tarjetas). */
export function FilaLista({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex w-full items-center gap-3 border-t border-borde py-[11px]', className)} {...rest} />;
}
