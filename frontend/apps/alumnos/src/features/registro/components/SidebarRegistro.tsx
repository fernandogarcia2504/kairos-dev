import { NavLink } from 'react-router';
import { motion } from 'motion/react';
import { ANCHO_SIDEBAR, EncabezadoEscuela, cn, iconoIndicador, iconoPasoCompleto } from '@kairos/ui';
import { ESCUELA } from '@/shared/config';
import { PASOS, type RutaPaso } from '../pasos';

/** Figma "Sidebar registro": título "Empieza tu Proceso.", instrucciones, pasos (Completo / Activo / Pendiente) y ayuda. */
export function SidebarRegistro({ actual, completos, habilitado, pie }: { actual: RutaPaso | null; completos: boolean[]; habilitado: (i: number) => boolean; pie?: React.ReactNode }) {
  return (
    <aside className="sticky top-0 flex h-screen shrink-0 flex-col justify-between overflow-y-auto bg-sidebar px-5 pt-10 pb-8" style={{ width: ANCHO_SIDEBAR }}>
      <div className="flex flex-col gap-8">
        <EncabezadoEscuela nombre={ESCUELA.nombre} subtitulo={ESCUELA.ciclo} />
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="flex flex-col text-[36px] leading-[1.15] whitespace-nowrap">
          <span className="font-normal text-sobre-oscuro">Empieza tu</span>
          <span className="font-bold text-marca">Proceso.</span>
        </motion.div>
        <p className="text-pequeno text-sobre-oscuro-tenue">
          Sube tus documentos en el formato indicado. Control Escolar los revisará y podrás revisar el estatus de cada uno de los documentos. En caso de subir correctamente toda la
          información solicitada, nos pondremos en contacto contigo por medio de WhatsApp. ¡Éxito!
        </p>
        <nav className="flex flex-col gap-1.5" aria-label="Pasos del registro">
          {PASOS.map((p, i) => {
            const activo = actual === p.ruta;
            const completo = completos[i] && !activo;
            const puede = habilitado(i);
            const contenido = (
              <div className="relative flex h-10 items-center gap-3 rounded-control px-3">
                {activo && <motion.span layoutId="paso-activo" className="absolute inset-0 rounded-control bg-sidebar-activo" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
                <span className={cn('relative text-cuerpo-fuerte', activo || completo ? 'text-marca' : 'text-sobre-oscuro-tenue')}>{String(i + 1).padStart(2, '0')}</span>
                <span className={cn('relative flex-1 text-navegacion', activo || completo ? 'text-sobre-oscuro' : 'text-sobre-oscuro-tenue')}>{p.titulo}</span>
                {activo ? (
                  <motion.img key="a" initial={{ scale: 0 }} animate={{ scale: 1 }} src={iconoIndicador} width={8} height={8} alt="" className="relative" />
                ) : completo ? (
                  <motion.img key="c" initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} src={iconoPasoCompleto} width={16} height={16} alt="Completo" className="relative" />
                ) : null}
              </div>
            );
            return puede ? (
              <NavLink key={p.ruta} to={`/registro/${p.ruta}`} className="rounded-control transition-colors hover:bg-white/[0.03]">
                {contenido}
              </NavLink>
            ) : (
              <div key={p.ruta} aria-disabled className="cursor-not-allowed">
                {contenido}
              </div>
            );
          })}
        </nav>
      </div>
      <div className="mt-8 flex flex-col gap-4">
        <div className="flex flex-col gap-2 rounded-[12px] border border-sidebar-activo px-[18px] py-4">
          <p className="text-cuerpo-fuerte text-sobre-oscuro">¿Dudas con tu registro?</p>
          <p className="text-pequeno text-sobre-oscuro-tenue">Control Escolar · {ESCUELA.telefonoControlEscolar}</p>
          <p className="text-pequeno text-sobre-oscuro-tenue">{ESCUELA.correoControlEscolar}</p>
        </div>
        {pie}
      </div>
    </aside>
  );
}
