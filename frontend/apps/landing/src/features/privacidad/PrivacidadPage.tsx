import { Link } from 'react-router';
import { motion } from 'motion/react';
import { Logo } from '@kairos/ui';
import { ESCUELA } from '@/shared/config';

// Texto base del aviso de privacidad integral (LFPDPPP). Revísalo con tu área legal antes de publicarlo.
const SECCIONES: [string, string][] = [
  ['Responsable', `${ESCUELA.nombre} es responsable del tratamiento de tus datos personales y de los de tu tutor.`],
  ['Datos que recabamos', 'Identificación (nombre, fecha y lugar de nacimiento, sexo), contacto (teléfono, correo, domicilio), contacto de emergencia, documentos escolares y de identidad, y datos académicos y de pagos durante tu estancia.'],
  ['Para qué los usamos', 'Integrar tu expediente, validar tus documentos, inscribirte, darte acceso al portal, comunicarnos contigo, gestionar pagos y emitir constancias. No los usamos para fines publicitarios sin tu consentimiento.'],
  ['Con quién los compartimos', 'Solo con autoridades educativas cuando la ley lo exige y con proveedores que nos ayudan a operar el servicio (almacenamiento y procesamiento de pagos), obligados a protegerlos.'],
  ['Tus derechos ARCO', `Puedes acceder, rectificar, cancelar u oponerte al uso de tus datos escribiendo a ${ESCUELA.correo}. Te responderemos en un máximo de 20 días hábiles.`],
  ['Cambios a este aviso', 'Cualquier cambio se publicará en esta misma página.'],
];

export default function PrivacidadPage() {
  return (
    <div className="min-h-screen bg-pagina">
      <header className="bg-sidebar">
        <div className="mx-auto flex h-[72px] max-w-[820px] items-center gap-3 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-3">
            <Logo tamano={36} className="rounded-[9px]" />
            <span className="text-cuerpo-fuerte text-sobre-oscuro">{ESCUELA.nombre}</span>
          </Link>
        </div>
      </header>
      <motion.main initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-[820px] px-4 py-14 sm:px-6">
        <h1 className="text-[36px] leading-[1.2] font-normal text-texto">Aviso de privacidad</h1>
        <p className="mt-2 text-cuerpo text-texto-2">Última actualización: {new Date().toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })}</p>
        <div className="mt-8 flex flex-col gap-4">
          {SECCIONES.map(([t, d]) => (
            <section key={t} className="rounded-tarjeta border border-borde bg-superficie p-6 shadow-tarjeta">
              <h2 className="text-subtitulo text-texto">{t}</h2>
              <p className="mt-2 text-cuerpo text-texto-2">{d}</p>
            </section>
          ))}
        </div>
        <Link to="/" className="mt-8 inline-flex h-10 items-center rounded-control border border-borde bg-superficie px-4 text-boton text-texto hover:bg-sutil">
          ← Volver al inicio
        </Link>
      </motion.main>
    </div>
  );
}
