import type { ReactNode } from 'react';
import { motion } from 'motion/react';

const ICONOS: Record<string, ReactNode> = {
  clases: <path d="M3 5.5h10v9H3zM13 8.5l4-2.5v8l-4-2.5" stroke="#155F45" strokeWidth="1.5" strokeLinejoin="round" />,
  maestros: <path d="M10 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4.5 16.5c.8-2.8 2.9-4.2 5.5-4.2s4.7 1.4 5.5 4.2" stroke="#264C8F" strokeWidth="1.5" strokeLinecap="round" />,
  avance: <path d="M3.5 15.5l4-4.5 3 2.5 6-7M12.5 6.5h4v4" stroke="#7A4F08" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />,
  pagos: <path d="M2.5 5.5h15v9h-15zM2.5 8.5h15M5.5 12h3" stroke="#3E4541" strokeWidth="1.5" strokeLinecap="round" />,
};

const BENEFICIOS = [
  { icono: 'clases', fondo: 'bg-exito-fondo', titulo: 'Clases en vivo y grabadas', texto: 'Entra a tu salón en línea a la hora de clase o repasa la grabación cuando quieras. El material de cada unidad queda disponible siempre.' },
  { icono: 'maestros', fondo: 'bg-info-fondo', titulo: 'Maestros que te acompañan', texto: 'Cada materia tiene un docente que califica tus tareas con comentarios y publica avisos para tu grupo.' },
  { icono: 'avance', fondo: 'bg-advertencia-fondo', titulo: 'Tu avance, siempre a la vista', texto: 'Calificaciones por parcial, asistencias, entregas pendientes y un calendario con todo lo que viene.' },
  { icono: 'pagos', fondo: 'bg-neutro-fondo', titulo: 'Pagos sin filas', texto: 'Paga con tarjeta desde el portal, por transferencia o en caja. Tu estado de cuenta se actualiza solo.' },
];

export function Modelo() {
  return (
    <section id="modelo" className="scroll-mt-20 py-20 sm:py-28">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        <div className="mb-12 max-w-[640px]">
          <p className="text-cuerpo-fuerte text-marca-fuerte">Nuestro modelo</p>
          <h2 className="mt-2 text-[32px] leading-[1.2] font-semibold text-texto sm:text-[40px]">Estudia la prepa sin dejar lo que haces.</h2>
          <p className="mt-3 text-[16px] leading-[1.55] text-texto-2">
            Un bachillerato pensado para quien trabaja, vive lejos de una escuela o simplemente aprende mejor a su ritmo, con la estructura y el acompañamiento de una escuela presencial.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {BENEFICIOS.map((b, i) => (
            <motion.article
              key={b.titulo}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ delay: i * 0.08, duration: 0.45 }}
              whileHover={{ y: -4 }}
              className="flex flex-col gap-4 rounded-tarjeta border border-borde bg-superficie p-6 shadow-tarjeta"
            >
              <span className={`flex size-11 items-center justify-center rounded-[12px] ${b.fondo}`}>
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
                  {ICONOS[b.icono]}
                </svg>
              </span>
              <h3 className="text-subtitulo text-texto">{b.titulo}</h3>
              <p className="text-cuerpo text-texto-2">{b.texto}</p>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}
