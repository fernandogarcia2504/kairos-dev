import type { ReactNode } from 'react';
import { NavLink } from 'react-router';
import { motion } from 'motion/react';
import { cn } from '../lib/cn';
import indicador from '../assets/indicador.svg';

export const ANCHO_SIDEBAR = 264;

export interface ItemNav {
  to: string;
  texto: string;
  /** true = solo activo en coincidencia exacta (p. ej. el Dashboard en "/") */
  exacto?: boolean;
  /** Contador opcional (avisos nuevos, pendientes) */
  contador?: number;
}

/** Logo de la escuela. En Figma es un cuadro verde; aquí se puede pasar la imagen real. */
export function Logo({ tamano = 64, src, className }: { tamano?: number; src?: string; className?: string }) {
  return src ? (
    <img src={src} alt="Instituto Kairos" width={tamano} height={tamano} className={cn('shrink-0 rounded-[12px] object-cover', className)} />
  ) : (
    <div className={cn('shrink-0 rounded-[12px] bg-marca', className)} style={{ width: tamano, height: tamano }} aria-hidden />
  );
}

export function EncabezadoEscuela({ nombre, subtitulo, logo }: { nombre: string; subtitulo: string; logo?: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Logo src={logo} tamano={44} />
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="truncate text-cuerpo-fuerte text-sobre-oscuro" title={nombre}>{nombre}</p>
        <p className="truncate text-pequeno text-sobre-oscuro-tenue">{subtitulo}</p>
      </div>
    </div>
  );
}

/**
 * Figma "Sidebar estudiante" (se reutiliza para admin y maestros cambiando los textos):
 * fondo #202625, ancho 264 (antes 374 en Figma), logo + escuela arriba, navegación, botón abajo.
 * El item activo lleva fondo #2C3D38 y punto verde; el fondo se desliza entre items (layoutId).
 */
export function Sidebar({ escuela, items, pie, idAnimacion = 'nav' }: { escuela: ReactNode; items: ItemNav[]; pie?: ReactNode; idAnimacion?: string }) {
  return (
    <aside
      className="sticky top-0 flex h-screen shrink-0 flex-col justify-between gap-6 overflow-y-auto bg-sidebar px-4 pt-8 pb-6"
      style={{ width: ANCHO_SIDEBAR }}
    >
      <div className="flex flex-col gap-9">
        {escuela}
        <nav className="flex flex-col gap-1.5" aria-label="Principal">
          {items.map((it) => (
            <NavLink key={it.to} to={it.to} end={it.exacto} className="relative block rounded-control focus-visible:outline-offset-0">
              {({ isActive }) => (
                <div className="relative flex h-10 items-center justify-between rounded-control px-3">
                  {isActive && (
                    <motion.span
                      layoutId={`${idAnimacion}-activo`}
                      className="absolute inset-0 rounded-control bg-sidebar-activo"
                      transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                    />
                  )}
                  <span className={cn('relative truncate text-navegacion transition-colors', isActive ? 'text-sobre-oscuro' : 'text-sobre-oscuro hover:text-white')}>
                    {it.texto}
                  </span>
                  <span className="relative flex items-center gap-2">
                    {!!it.contador && (
                      <span className="rounded-full bg-marca px-1.5 py-px text-[11px] font-semibold text-white">{it.contador}</span>
                    )}
                    {isActive && <motion.img initial={{ scale: 0 }} animate={{ scale: 1 }} src={indicador} width={8} height={8} alt="" />}
                  </span>
                </div>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
      {pie}
    </aside>
  );
}
