import { motion } from 'motion/react';

const PASOS = [
  { t: 'Regístrate aquí', d: 'Déjanos tu nombre y tu WhatsApp. Te damos un folio de registro al instante.' },
  { t: 'Recibe tus claves', d: 'Control Escolar te manda por WhatsApp tu usuario y una contraseña temporal.' },
  { t: 'Completa tu expediente', d: 'Entra al portal, llena tus datos en 5 pasos y sube tus documentos.' },
  { t: 'Te inscribimos', d: 'Revisamos tus documentos; cuando todo está en orden recibes tu matrícula.' },
];

export function Proceso() {
  return (
    <section id="proceso" className="scroll-mt-20 bg-superficie py-20 sm:py-28">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        <div className="mb-14 max-w-[640px]">
          <p className="text-cuerpo-fuerte text-marca-fuerte">Proceso de inscripción</p>
          <h2 className="mt-2 text-[32px] leading-[1.2] font-semibold text-texto sm:text-[40px]">Cuatro pasos y empiezas tus clases.</h2>
        </div>
        <ol className="relative grid gap-8 md:grid-cols-4 md:gap-6">
          <div aria-hidden className="absolute top-[22px] right-[12%] left-[12%] hidden h-0.5 bg-pista md:block">
            <motion.div className="h-full origin-left bg-marca" initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: 1.2, ease: 'easeInOut' }} />
          </div>
          {PASOS.map((p, i) => (
            <motion.li
              key={p.t}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.15 + i * 0.25 }}
              className="relative flex gap-4 md:flex-col md:items-center md:text-center"
            >
              <span className="relative z-10 flex size-11 shrink-0 items-center justify-center rounded-full border-4 border-superficie bg-sidebar text-cuerpo-fuerte text-marca">
                {String(i + 1).padStart(2, '0')}
              </span>
              <div className="flex flex-col gap-1.5">
                <h3 className="text-subtitulo text-texto">{p.t}</h3>
                <p className="text-cuerpo text-texto-2">{p.d}</p>
              </div>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}
