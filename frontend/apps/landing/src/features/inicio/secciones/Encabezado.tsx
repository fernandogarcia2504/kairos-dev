import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Logo, cn } from '@kairos/ui';
import { ESCUELA } from '@/shared/config';

const ENLACES = [
  ['#modelo', 'Modelo'],
  ['#proceso', 'Proceso'],
  ['#preguntas', 'Preguntas'],
] as const;

export function Encabezado() {
  const [scroll, setScroll] = useState(false);
  const [abierto, setAbierto] = useState(false);
  useEffect(() => {
    const f = () => setScroll(window.scrollY > 12);
    f();
    window.addEventListener('scroll', f, { passive: true });
    return () => window.removeEventListener('scroll', f);
  }, []);

  return (
    <header className={cn('fixed inset-x-0 top-0 z-40 transition-colors duration-300', scroll || abierto ? 'bg-sidebar/95 shadow-[0_1px_0_rgb(255_255_255/0.06)] backdrop-blur' : 'bg-transparent')}>
      <div className="mx-auto flex h-[72px] max-w-[1200px] items-center justify-between px-4 sm:px-6">
        <a href="#inicio" className="flex items-center gap-3">
          <Logo tamano={36} className="rounded-[9px]" />
          <span className="text-cuerpo-fuerte text-sobre-oscuro">{ESCUELA.nombre}</span>
        </a>
        <nav className="hidden items-center gap-8 md:flex" aria-label="Secciones">
          {ENLACES.map(([h, t]) => (
            <a key={h} href={h} className="text-cuerpo text-sobre-oscuro-tenue transition-colors hover:text-sobre-oscuro">
              {t}
            </a>
          ))}
        </nav>
        <div className="hidden items-center gap-3 md:flex">
          <a href={ESCUELA.portalAlumnos} className="flex h-10 items-center rounded-control border border-sidebar-activo px-4 text-boton text-sobre-oscuro transition-colors hover:bg-sidebar-activo">
            Acceso alumnos
          </a>
          <a href="#registro" className="flex h-10 items-center rounded-control bg-marca px-4 text-boton text-white transition-colors hover:bg-marca-fuerte">
            Inscríbete
          </a>
        </div>
        <button type="button" className="flex size-10 items-center justify-center rounded-control text-sobre-oscuro md:hidden" aria-label="Menú" aria-expanded={abierto} onClick={() => setAbierto((v) => !v)}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
            <path d={abierto ? 'M4 4l12 12' : 'M3 6h14'} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            <path d={abierto ? 'M16 4L4 16' : 'M3 14h14'} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      {abierto && (
        <motion.nav initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-1 px-4 pb-5 md:hidden">
          {ENLACES.map(([h, t]) => (
            <a key={h} href={h} onClick={() => setAbierto(false)} className="rounded-control px-3 py-2.5 text-navegacion text-sobre-oscuro hover:bg-sidebar-activo">
              {t}
            </a>
          ))}
          <a href={ESCUELA.portalAlumnos} className="rounded-control px-3 py-2.5 text-navegacion text-sobre-oscuro hover:bg-sidebar-activo">
            Acceso alumnos
          </a>
          <a href="#registro" onClick={() => setAbierto(false)} className="mt-2 flex h-11 items-center justify-center rounded-control bg-marca text-boton text-white">
            Inscríbete
          </a>
        </motion.nav>
      )}
    </header>
  );
}
