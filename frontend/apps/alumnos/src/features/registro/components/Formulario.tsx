import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Card, cn } from '@kairos/ui';
import { PASOS } from '../pasos';

/** Barra "Paso N / 5" con 5 segmentos que se llenan animados. */
export function Progreso({ paso }: { paso: number }) {
  return (
    <div className="flex w-full items-center gap-2.5">
      <p className="text-cuerpo whitespace-nowrap text-texto-2">
        Paso {paso} / {PASOS.length}
      </p>
      <div className="flex flex-1 gap-2">
        {PASOS.map((_, i) => (
          <div key={i} className="relative h-2 flex-1 overflow-hidden rounded-[8px] bg-pista">
            <motion.div className="absolute inset-0 origin-left rounded-[8px] bg-marca" initial={false} animate={{ scaleX: i < paso ? 1 : 0 }} transition={{ duration: 0.45, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] }} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function TituloPaso({ titulo, descripcion }: { titulo: string; descripcion?: ReactNode }) {
  return (
    <div className="flex w-full flex-col gap-2">
      <h1 className="text-[40px] leading-[1.2] font-normal text-texto">{titulo}</h1>
      {descripcion && <p className="text-cuerpo text-texto-2">{descripcion}</p>}
    </div>
  );
}

/** Tarjeta de sección del registro (padding 24, gap 18). */
export function Seccion({ titulo, descripcion, children, className }: { titulo?: string; descripcion?: string; children: ReactNode; className?: string }) {
  return (
    <Card padding="p-6" className={cn('flex w-full flex-col gap-[18px]', className)}>
      {titulo && (
        <div className="flex flex-col gap-1">
          <h2 className="text-subtitulo text-texto">{titulo}</h2>
          {descripcion && <p className="text-pequeno text-texto-2">{descripcion}</p>}
        </div>
      )}
      {children}
    </Card>
  );
}

/** Campo del registro: etiqueta 12 SemiBold, control, ayuda 12 o error animado. */
export function CampoR({
  etiqueta,
  opcional,
  ayuda,
  error,
  htmlFor,
  children,
  className,
}: {
  etiqueta: string;
  opcional?: boolean;
  ayuda?: string;
  error?: string;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex min-w-0 flex-1 flex-col gap-1.5', className)}>
      <label htmlFor={htmlFor} className="text-[12px] leading-[1.2] font-semibold whitespace-nowrap text-texto">
        {etiqueta}
        {opcional && <span className="font-normal text-texto-2"> (opcional)</span>}
      </label>
      {children}
      <AnimatePresence initial={false} mode="wait">
        {error ? (
          <motion.p key="e" role="alert" initial={{ opacity: 0, y: -3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-etiqueta text-peligro">
            {error}
          </motion.p>
        ) : ayuda ? (
          <p key="a" className="text-etiqueta text-texto-2">
            {ayuda}
          </p>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export const Fila = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cn('flex w-full items-start gap-4', className)}>{children}</div>;

export function Acciones({ children }: { children: ReactNode }) {
  return <div className="flex w-full items-start justify-end gap-3 pt-2">{children}</div>;
}
