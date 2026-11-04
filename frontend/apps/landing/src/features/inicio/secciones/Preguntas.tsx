import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '@kairos/ui';
import { ESCUELA } from '@/shared/config';

const PREGUNTAS = [
  ['¿Las clases son en vivo?', 'Sí. Cada materia tiene sesiones en vivo con horario fijo y todas quedan grabadas en el portal, junto con el material de la unidad, para que las repases cuando quieras.'],
  ['¿Qué documentos necesito?', 'Acta de nacimiento, CURP, certificado de secundaria, comprobante de domicilio, una fotografía con fondo blanco e identificación de tu tutor. Los subes en PDF o foto desde el portal.'],
  ['¿Cómo me entero de si mis documentos están bien?', 'En el portal ves el estatus de cada documento. Si Control Escolar rechaza alguno, te dice el motivo y lo puedes subir de nuevo. Además te avisamos por correo.'],
  ['¿Cómo pago?', 'Con tarjeta desde el portal (se confirma al momento), por transferencia (subes tu comprobante) o en efectivo en caja. Siempre ves tu estado de cuenta actualizado.'],
  ['¿Puedo entrar si ya cursé parte de la prepa?', 'Sí. Elige en el pre-registro el cuatrimestre al que quieres entrar y Control Escolar revisará tu historial para la revalidación.'],
];

export function Preguntas() {
  const [abierta, setAbierta] = useState<number | null>(0);
  return (
    <section id="preguntas" className="scroll-mt-20 bg-superficie py-20 sm:py-28">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.6fr]">
        <div>
          <p className="text-cuerpo-fuerte text-marca-fuerte">Preguntas frecuentes</p>
          <h2 className="mt-2 text-[32px] leading-[1.2] font-semibold text-texto sm:text-[40px]">¿Tienes dudas?</h2>
          <p className="mt-3 text-[16px] leading-[1.55] text-texto-2">
            Escríbenos a{' '}
            <a href={`mailto:${ESCUELA.correo}`} className="text-marca-fuerte underline underline-offset-2">
              {ESCUELA.correo}
            </a>{' '}
            o llama a Control Escolar al {ESCUELA.telefono}.
          </p>
        </div>
        <div className="flex flex-col">
          {PREGUNTAS.map(([p, r], i) => {
            const activa = abierta === i;
            return (
              <div key={p} className="border-b border-borde">
                <button type="button" aria-expanded={activa} onClick={() => setAbierta(activa ? null : i)} className="flex w-full items-center justify-between gap-6 py-5 text-left">
                  <span className="text-subtitulo text-texto">{p}</span>
                  <motion.span animate={{ rotate: activa ? 45 : 0 }} className={cn('flex size-8 shrink-0 items-center justify-center rounded-full border transition-colors', activa ? 'border-marca bg-exito-fondo' : 'border-borde')}>
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
                      <path d="M6 1.5v9M1.5 6h9" stroke={activa ? '#155F45' : '#5C625E'} strokeWidth="1.6" strokeLinecap="round" />
                    </svg>
                  </motion.span>
                </button>
                <AnimatePresence initial={false}>
                  {activa && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }} className="overflow-hidden">
                      <p className="pb-5 text-cuerpo text-texto-2">{r}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
