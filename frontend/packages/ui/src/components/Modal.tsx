import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '../lib/cn';
import { fundido, modalPanel } from '../motion/presets';

/**
 * Popup del diseño: fondo oscuro al 55 % + modal centrado sobre el ÁREA DE CONTENIDO (no tapa el sidebar).
 * El layout define --ancho-sidebar; en pantallas sin sidebar cubre todo.
 */
export function Modal({
  abierto,
  onCerrar,
  titulo,
  descripcion,
  children,
  pie,
  ancho = 560,
  className,
  separado,
  pieClassName,
}: {
  abierto: boolean;
  onCerrar: () => void;
  titulo: ReactNode;
  descripcion?: ReactNode;
  children?: ReactNode;
  pie?: ReactNode;
  ancho?: number;
  className?: string;
  /** Variante del diseño "Pagar en línea": encabezado con línea divisoria y cuerpo con margen superior. */
  separado?: boolean;
  pieClassName?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const anterior = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar();
    document.addEventListener('keydown', onKey);
    const t = setTimeout(() => (panel.current?.querySelector<HTMLElement>('[data-cuerpo] :is(input,select,textarea,button):not(:disabled)') ?? panel.current)?.focus(), 60);
    return () => {
      document.removeEventListener('keydown', onKey);
      clearTimeout(t);
      anterior?.focus?.();
    };
  }, [abierto, onCerrar]);

  return createPortal(
    <AnimatePresence>
      {abierto && (
        <motion.div
          key="overlay"
          variants={fundido}
          initial="inicial"
          animate="visible"
          exit="salida"
          className="fixed inset-y-0 right-0 z-50 flex items-center justify-center bg-black/55 p-6"
          style={{ left: 'var(--ancho-sidebar, 0px)' }}
          onMouseDown={(e) => e.target === e.currentTarget && onCerrar()}
        >
          <motion.div
            ref={panel}
            role="dialog"
            tabIndex={-1}
            aria-modal="true"
            variants={modalPanel}
            className={cn('flex max-h-full w-full flex-col overflow-hidden rounded-[16px] bg-superficie shadow-modal', className)}
            style={{ maxWidth: ancho }}
          >
            <div className={cn('flex items-start justify-between gap-4', separado ? 'border-b border-borde px-6 pt-6 pb-4' : 'px-7 pt-6 pb-4')}>
              <div className="flex flex-col gap-1">
                <h2 className="text-titulo-tarjeta text-texto">{titulo}</h2>
                {descripcion && <p className="text-pequeno text-texto-2">{descripcion}</p>}
              </div>
              <button type="button" onClick={onCerrar} aria-label="Cerrar" className="-mr-2 rounded-[8px] p-2 text-texto-2 transition-colors hover:bg-pagina hover:text-texto">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
                  <path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            <div data-cuerpo className={cn('min-h-0 flex-1 overflow-y-auto', separado ? 'p-6' : 'px-7 pb-6')}>{children}</div>
            {pie && <div className={cn('flex items-center justify-end gap-3 border-t border-borde', pieClassName ?? 'px-7 py-4')}>{pie}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
