const cicloActual = (d = new Date()) => {
  const a = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1;
  return `${a}–${a + 1}`;
};

const env = import.meta.env;

export const ESCUELA = {
  nombre: 'Instituto Kairos Online',
  // El ciclo empieza en agosto (semestres Ago–Ene y Feb–Jul, ver backend/src/services/periodo.service.js).
  ciclo: `Ciclo escolar ${cicloActual()}`,
  telefonoControlEscolar: '55 5951 8331',
  correoControlEscolar: (env.VITE_CORREO_CONTROL_ESCOLAR as string | undefined) ?? 'controlescolar@kairos.edu.mx',
  avisoPrivacidad: (env.VITE_AVISO_PRIVACIDAD_URL as string | undefined) ?? 'http://localhost:5175/aviso-de-privacidad',
  /** Texto de las condiciones de inscripción (HU05). Vacío = se muestra sin enlace. [POR CONFIRMAR] el documento oficial. */
  condicionesInscripcion: (env.VITE_CONDICIONES_INSCRIPCION_URL as string | undefined) ?? '',
  /** Datos que se muestran en "Métodos de pago aceptados". Se pueden cambiar con variables VITE_*. */
  pagos: {
    clabe: (env.VITE_CLABE as string | undefined) ?? '1234 0354 1635 7454 18',
    horarioCaja: (env.VITE_HORARIO_CAJA as string | undefined) ?? '8:00 a 15:00 h',
  },
};

/** Llave pública de Stripe (pk_test_… / pk_live_…). Sin ella el pago en línea se muestra deshabilitado. */
const pk = ((env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined) ?? '').trim();
// Beta: solo modo prueba. Fuera de un build de producción se ignora una llave live.
export const STRIPE_PK = pk.startsWith('pk_live_') && !env.PROD ? '' : pk;
