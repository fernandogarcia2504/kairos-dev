import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { Logo } from './Sidebar';

// Figma "Login · Estudiante y administrador": fondo #131615 con resplandor verde arriba,
// tarjeta blanca de 440 px, radio 20, sombra 0 24 60 rgba(0,0,0,.35).
const fondo =
  "radial-gradient(ellipse 66.7% 45.5% at 50% 7.3%, rgba(21,154,114,0.95) 0%, rgba(18,122,90,0.35) 55%, rgba(19,22,21,0) 100%), #131615";

export function PantallaAcceso({ titulo, resaltado, descripcion, children, pie }: { titulo: ReactNode; resaltado?: ReactNode; descripcion: ReactNode; children: ReactNode; pie?: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10" style={{ background: fondo }}>
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -12, scale: 0.98 }}
        transition={{ type: 'spring', stiffness: 260, damping: 28 }}
        className="flex w-full max-w-[440px] flex-col gap-6 overflow-hidden rounded-[20px] bg-superficie px-10 pt-10 pb-9 shadow-modal"
      >
        <Logo tamano={44} />
        <div className="flex flex-col gap-2">
          <h1 className="text-[28px] leading-[1.2] font-bold text-texto">
            {resaltado && <span className="text-marca">{resaltado}</span>}
            {titulo}
          </h1>
          <p className="text-cuerpo text-texto-2">{descripcion}</p>
        </div>
        {children}
      </motion.div>
      {pie && <div className="mt-6 text-pequeno text-sobre-oscuro-tenue">{pie}</div>}
    </div>
  );
}

/** Pantalla completa de carga (mientras se verifica la sesión). */
export function CargandoPantalla() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-pagina">
      <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.15 }} className="flex flex-col items-center gap-4">
        <motion.div
          className="size-11 rounded-[12px] bg-marca"
          animate={{ scale: [1, 0.88, 1], opacity: [1, 0.7, 1] }}
          transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
        />
        <p className="text-pequeno text-texto-2">Cargando…</p>
      </motion.div>
    </div>
  );
}
