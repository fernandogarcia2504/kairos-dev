import { useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '../lib/cn';

const TONOS = ['bg-exito-fondo text-exito', 'bg-info-fondo text-info', 'bg-advertencia-fondo text-advertencia', 'bg-peligro-fondo text-peligro', 'bg-neutro-fondo text-neutro'];
const iniciales = (n = '') =>
  n
    .replace(/^(Mtro|Mtra|Lic|Ing|Dr|Dra)\.?\s+/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

/** Figma "Avatar": círculo con iniciales; el color sale del nombre (siempre el mismo para la misma persona). */
export function Avatar({ nombre, tamano = 30, tono, className }: { nombre: string; tamano?: number; tono?: number; className?: string }) {
  const h = tono ?? [...nombre].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 3;
  return (
    <span className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-semibold', TONOS[h], className)} style={{ width: tamano, height: tamano, fontSize: tamano <= 32 ? 12 : Math.round(tamano * 0.36) }}>
      {iniciales(nombre)}
    </span>
  );
}

/** Campo de búsqueda con lupa (alto 40). */
export function Buscador({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={cn('flex h-10 items-center gap-2 rounded-control border border-borde bg-superficie px-3.5 transition-[border-color,box-shadow] focus-within:border-marca focus-within:shadow-[0_0_0_3px_rgb(21_154_114/0.15)]', className)}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden className="shrink-0 text-texto-2">
        <circle cx="7" cy="7" r="4.6" stroke="currentColor" strokeWidth="1.4" />
        <path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
      <input type="search" className="min-w-0 flex-1 bg-transparent text-cuerpo text-texto outline-none placeholder:text-texto-2" {...rest} />
    </label>
  );
}

/** Interruptor (Figma: "Curso visible para los estudiantes"). */
export function Interruptor({ activo, onCambio, etiqueta, disabled }: { activo: boolean; onCambio: (v: boolean) => void; etiqueta?: ReactNode; disabled?: boolean }) {
  return (
    <label className={cn('inline-flex cursor-pointer items-center gap-2.5', disabled && 'cursor-not-allowed opacity-60')}>
      <button
        type="button"
        role="switch"
        aria-checked={activo}
        disabled={disabled}
        onClick={() => onCambio(!activo)}
        className={cn('relative h-5 w-9 shrink-0 rounded-full transition-colors', activo ? 'bg-marca' : 'bg-borde-fuerte')}
      >
        <motion.span layout transition={{ type: 'spring', stiffness: 600, damping: 34 }} className={cn('absolute top-0.5 size-4 rounded-full bg-white shadow', activo ? 'right-0.5' : 'left-0.5')} />
      </button>
      {etiqueta && <span className="text-cuerpo text-texto">{etiqueta}</span>}
    </label>
  );
}

/** Casilla con el estilo del diseño (verde al marcar). */
export function Casilla({ marcada, onCambio, indeterminada, etiqueta, className }: { marcada: boolean; onCambio: (v: boolean) => void; indeterminada?: boolean; etiqueta?: ReactNode; className?: string }) {
  return (
    <label className={cn('inline-flex cursor-pointer items-center gap-2.5', className)} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        role="checkbox"
        aria-checked={indeterminada ? 'mixed' : marcada}
        onClick={() => onCambio(!marcada)}
        className={cn('flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors', marcada || indeterminada ? 'border-marca bg-marca' : 'border-borde-fuerte bg-superficie hover:border-marca')}
      >
        <AnimatePresence>
          {(marcada || indeterminada) && (
            <motion.svg initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
              <path d={indeterminada && !marcada ? 'M3 6h6' : 'M2.5 6.3l2.2 2.2L9.5 3.7'} stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </motion.svg>
          )}
        </AnimatePresence>
      </button>
      {etiqueta && <span className="text-cuerpo text-texto">{etiqueta}</span>}
    </label>
  );
}

/** Opción de radio con el estilo del diseño. */
export function Radio({ marcado, onElegir, children }: { marcado: boolean; onElegir: () => void; children: ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={marcado} onClick={onElegir} className="flex items-center gap-2.5 text-left">
      <span className={cn('flex size-[18px] shrink-0 items-center justify-center rounded-full border-2 transition-colors', marcado ? 'border-marca' : 'border-borde-fuerte')}>
        <motion.span animate={{ scale: marcado ? 1 : 0 }} className="size-2 rounded-full bg-marca" />
      </span>
      <span className="text-cuerpo text-texto">{children}</span>
    </button>
  );
}

/** Menú "⋯" de las filas. */
/**
 * Menú "⋯". Se dibuja en un portal sobre toda la página (position: fixed), así no lo tapan las filas
 * siguientes ni lo recorta una tarjeta con overflow-hidden. Si no cabe abajo, se abre hacia arriba.
 */
export function MenuAcciones({ opciones, etiqueta = 'Más acciones' }: { opciones: { texto: string; onClick: () => void; peligro?: boolean }[]; etiqueta?: string }) {
  const [pos, setPos] = useState<{ top?: number; bottom?: number; right: number } | null>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const abierto = !!pos;

  const abrir = () => {
    const r = boton.current?.getBoundingClientRect();
    if (!r) return;
    const alto = opciones.length * 38 + 10; // filas de ~38 px + padding
    const right = window.innerWidth - r.right;
    setPos(window.innerHeight - r.bottom < alto + 12 ? { bottom: window.innerHeight - r.top + 4, right } : { top: r.bottom + 4, right });
  };

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => !boton.current?.contains(e.target as Node) && !menu.current?.contains(e.target as Node) && setPos(null);
    const cerrar = () => setPos(null);
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && setPos(null);
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', tecla);
    window.addEventListener('scroll', cerrar, true);
    window.addEventListener('resize', cerrar);
    return () => {
      document.removeEventListener('mousedown', fuera);
      document.removeEventListener('keydown', tecla);
      window.removeEventListener('scroll', cerrar, true);
      window.removeEventListener('resize', cerrar);
    };
  }, [abierto]);

  return (
    <div className="relative">
      <button
        ref={boton}
        type="button"
        aria-label={etiqueta}
        aria-haspopup="menu"
        aria-expanded={abierto}
        onClick={(e) => (e.stopPropagation(), abierto ? setPos(null) : abrir())}
        className="flex size-8 items-center justify-center rounded-[8px] text-texto-2 transition-colors hover:bg-pagina hover:text-texto"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
          <circle cx="3.5" cy="8" r="1.2" />
          <circle cx="8" cy="8" r="1.2" />
          <circle cx="12.5" cy="8" r="1.2" />
        </svg>
      </button>
      {createPortal(
        <AnimatePresence>
          {pos && (
            <motion.div
              ref={menu}
              role="menu"
              initial={{ opacity: 0, scale: 0.95, y: pos.top != null ? -4 : 4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.12 }}
              style={{ position: 'fixed', top: pos.top, bottom: pos.bottom, right: pos.right }}
              className={cn('z-[60] min-w-44 rounded-control border border-borde bg-superficie p-1 shadow-modal', pos.top != null ? 'origin-top-right' : 'origin-bottom-right')}
              onClick={(e) => e.stopPropagation()}
            >
              {opciones.map((o) => (
                <button
                  key={o.texto}
                  type="button"
                  role="menuitem"
                  onClick={() => (setPos(null), o.onClick())}
                  className={cn('block w-full rounded-[7px] px-3 py-2 text-left text-cuerpo transition-colors hover:bg-pagina', o.peligro ? 'text-peligro' : 'text-texto')}
                >
                  {o.texto}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}

/** Fila de encabezado de tabla (fondo sutil, texto 12 Medium en mayúsculas). */
export function EncabezadoTabla({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex items-center gap-4 border-b border-borde bg-sutil px-5 py-2.5 text-encabezado-tabla text-texto-2', className)}>{children}</div>;
}

/** Barra de selección múltiple que aparece sobre la tabla ("2 seleccionados · Mover · Quitar"). */
export function BarraSeleccion({ cantidad, children, onLimpiar }: { cantidad: number; children: ReactNode; onLimpiar: () => void }) {
  return (
    <AnimatePresence>
      {cantidad > 0 && (
        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
          <div className="flex items-center justify-between bg-exito-fondo/70 px-5 py-2.5">
            <span className="flex items-center gap-3 text-cuerpo-fuerte text-exito">
              {cantidad} seleccionado{cantidad > 1 ? 's' : ''}
              <button type="button" onClick={onLimpiar} className="text-pequeno font-normal text-texto-2 hover:underline">
                Quitar selección
              </button>
            </span>
            <span className="flex items-center gap-4">{children}</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
