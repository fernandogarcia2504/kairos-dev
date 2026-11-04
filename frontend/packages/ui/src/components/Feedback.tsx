import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { cn } from '../lib/cn';
import { Button } from './Button';
import { fundido } from '../motion/presets';

/** Bloque gris con brillo que recorre (carga). */
export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <div
      aria-hidden
      style={style}
      className={cn(
        'animate-shimmer rounded-[8px] bg-[linear-gradient(90deg,#ecece6_0px,#f6f6f2_120px,#ecece6_240px)] bg-[length:800px_100%]',
        className
      )}
    />
  );
}

/** Tarjeta de carga con la misma forma que una tarjeta real. */
export function SkeletonCard({ lineas = 3, className }: { lineas?: number; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-3 rounded-tarjeta border border-borde bg-superficie p-6 shadow-tarjeta', className)}>
      <Skeleton className="h-5 w-1/3" />
      {Array.from({ length: lineas }).map((_, i) => (
        <Skeleton key={i} className="h-4" style={{ width: `${90 - i * 12}%` }} />
      ))}
    </div>
  );
}

export function EstadoVacio({ titulo, descripcion, accion, className }: { titulo: string; descripcion?: ReactNode; accion?: ReactNode; className?: string }) {
  return (
    <motion.div variants={fundido} initial="inicial" animate="visible" className={cn('flex flex-col items-center gap-2 px-6 py-10 text-center', className)}>
      <div className="mb-1 flex size-11 items-center justify-center rounded-[12px] bg-neutro-fondo">
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
          <rect x="3" y="3.5" width="12" height="11" rx="2" stroke="#5C625E" strokeWidth="1.4" />
          <path d="M6 7.5h6M6 10.5h4" stroke="#5C625E" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </div>
      <p className="text-cuerpo-fuerte text-texto">{titulo}</p>
      {descripcion && <p className="max-w-sm text-pequeno text-texto-2">{descripcion}</p>}
      {accion && <div className="mt-2">{accion}</div>}
    </motion.div>
  );
}

export function EstadoError({ mensaje = 'No pudimos cargar esta información.', onReintentar, className }: { mensaje?: string; onReintentar?: () => void; className?: string }) {
  return (
    <motion.div
      variants={fundido}
      initial="inicial"
      animate="visible"
      role="alert"
      className={cn('flex flex-col items-center gap-2 rounded-tarjeta border border-peligro-fondo bg-superficie px-6 py-10 text-center', className)}
    >
      <div className="mb-1 flex size-11 items-center justify-center rounded-[12px] bg-peligro-fondo">
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
          <path d="M9 5.5v4.5M9 12.5v.01" stroke="#9A2F1C" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="9" cy="9" r="7" stroke="#9A2F1C" strokeWidth="1.4" />
        </svg>
      </div>
      <p className="text-cuerpo-fuerte text-texto">Algo salió mal</p>
      <p className="max-w-sm text-pequeno text-texto-2">{mensaje}</p>
      {onReintentar && (
        <Button variante="secundario" tamano="sm" className="mt-2" onClick={onReintentar}>
          Reintentar
        </Button>
      )}
    </motion.div>
  );
}

/** Aviso en línea dentro de formularios o tarjetas. */
export function Alerta({ tipo = 'info', children, className }: { tipo?: 'info' | 'exito' | 'advertencia' | 'peligro'; children: ReactNode; className?: string }) {
  const c = {
    info: 'bg-info-fondo text-info',
    exito: 'bg-exito-fondo text-exito',
    advertencia: 'bg-advertencia-fondo text-advertencia',
    peligro: 'bg-peligro-fondo text-peligro',
  }[tipo];
  return (
    <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} role={tipo === 'peligro' ? 'alert' : 'status'} className={cn('flex items-start gap-2.5 rounded-[12px] px-4 py-3 text-pequeno', c, className)}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden className="mt-px shrink-0">
        <circle cx="8" cy="8" r="6.3" stroke="currentColor" strokeWidth="1.3" />
        {tipo === 'exito' || tipo === 'info' ? (
          <path d="M8 7.3v3.6M8 5.1v.1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        ) : (
          <path d="M8 4.8v3.8M8 10.9v.1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        )}
      </svg>
      <div className="min-w-0 flex-1">{children}</div>
    </motion.div>
  );
}
