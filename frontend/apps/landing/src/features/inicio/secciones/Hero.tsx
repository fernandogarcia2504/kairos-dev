import { motion } from 'motion/react';
import { Chip, ProgressBar } from '@kairos/ui';

const aparece = (d: number) => ({ initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { delay: d, duration: 0.5, ease: [0.22, 1, 0.36, 1] as const } });

/** Vista previa del portal hecha con los mismos componentes del sistema de diseño. */
function VistaPortal() {
  return (
    <div className="relative mx-auto w-full max-w-[460px]">
      <motion.div {...aparece(0.35)} className="rounded-[18px] border border-white/10 bg-pagina p-4 shadow-[0_30px_80px_rgb(0_0_0/0.35)]">
        <div className="flex flex-col gap-3">
          <div className="rounded-tarjeta border border-borde bg-superficie p-4 shadow-tarjeta">
            <p className="text-pequeno text-texto-2">Promedio actual</p>
            <div className="flex items-baseline gap-2">
              <p className="text-[28px] leading-[1.2] font-semibold text-texto">8.9</p>
              <span className="rounded-full bg-exito-fondo px-2 py-0.5 text-chip text-exito">▲ 0.3</span>
            </div>
          </div>
          <div className="rounded-[12px] bg-sidebar p-4">
            <p className="text-encabezado-tabla text-sobre-oscuro-tenue">Tu próxima clase</p>
            <p className="mt-1 text-subtitulo text-sobre-oscuro">Pensamiento matemático I</p>
            <p className="text-pequeno text-sobre-oscuro-tenue">Hoy 18:00 – 19:30 · en vivo</p>
            <div className="mt-3 flex h-9 items-center justify-center rounded-control bg-marca-fuerte text-boton text-white">Entrar a clase</div>
          </div>
          <div className="rounded-tarjeta border border-borde bg-superficie p-4 shadow-tarjeta">
            <div className="flex items-center justify-between">
              <p className="text-cuerpo-fuerte text-texto">Lengua y comunicación</p>
              <Chip estado="exito">9.2</Chip>
            </div>
            <ProgressBar valor={78} className="mt-3" />
            <p className="mt-2 text-etiqueta text-texto-2">78 % del material visto</p>
          </div>
        </div>
      </motion.div>
      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0, y: [0, -6, 0] }}
        transition={{ opacity: { delay: 0.8 }, x: { delay: 0.8 }, y: { repeat: Infinity, duration: 4, ease: 'easeInOut' } }}
        className="absolute -right-3 -bottom-5 flex items-center gap-3 rounded-tarjeta border border-borde bg-superficie px-4 py-3 shadow-modal sm:-right-8"
      >
        <span className="flex size-9 items-center justify-center rounded-full bg-exito-fondo">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
            <path d="M3.5 8.5l3 3 6-7" stroke="#155F45" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <div>
          <p className="text-cuerpo-fuerte text-texto">Tarea entregada</p>
          <p className="text-etiqueta text-texto-2">Ensayo · Mi comunidad</p>
        </div>
      </motion.div>
    </div>
  );
}

export function Hero() {
  return (
    <section id="inicio" className="relative overflow-hidden bg-sidebar pt-[120px] pb-20 sm:pb-28">
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 size-[720px] -translate-x-1/2 rounded-full bg-marca/20 blur-[120px]" />
      <div className="relative mx-auto grid max-w-[1200px] items-center gap-14 px-4 sm:px-6 lg:grid-cols-[1.1fr_1fr]">
        <div className="flex flex-col items-start gap-6">
          <motion.span {...aparece(0)} className="rounded-full border border-sidebar-activo bg-sidebar-activo/60 px-3 py-1.5 text-chip text-sobre-oscuro">
            Bachillerato en línea · Plan de estudios alineado a la SEP
          </motion.span>
          <motion.h1 {...aparece(0.08)} className="text-[44px] leading-[1.08] font-normal tracking-[-0.01em] text-sobre-oscuro sm:text-[60px]">
            Tu prepa, en línea
            <br />
            <span className="font-bold text-marca">y a tu ritmo.</span>
          </motion.h1>
          <motion.p {...aparece(0.16)} className="max-w-[520px] text-[17px] leading-[1.55] text-sobre-oscuro-tenue">
            Clases en vivo y grabadas, maestros que te acompañan y todo tu proceso —tareas, exámenes, pagos y calificaciones— en un solo portal, desde tu celular o computadora.
          </motion.p>
          <motion.div {...aparece(0.24)} className="flex flex-wrap gap-3">
            <a href="#registro" className="flex h-12 items-center rounded-control bg-marca px-6 text-[15px] font-semibold text-white transition-colors hover:bg-marca-fuerte">
              Empieza tu proceso
            </a>
            <a href="#proceso" className="flex h-12 items-center rounded-control border border-sidebar-activo px-6 text-[15px] font-semibold text-sobre-oscuro transition-colors hover:bg-sidebar-activo">
              ¿Cómo funciona?
            </a>
          </motion.div>
          <motion.dl {...aparece(0.32)} className="mt-4 grid w-full max-w-[520px] grid-cols-3 gap-4 border-t border-sidebar-activo pt-6">
            {[
              ['100 %', 'en línea'],
              ['6', 'cuatrimestres'],
              ['24/7', 'acceso al material'],
            ].map(([n, t]) => (
              <div key={t}>
                <dt className="text-[26px] leading-[1.2] font-semibold text-sobre-oscuro">{n}</dt>
                <dd className="text-pequeno text-sobre-oscuro-tenue">{t}</dd>
              </div>
            ))}
          </motion.dl>
        </div>
        <VistaPortal />
      </div>
    </section>
  );
}
