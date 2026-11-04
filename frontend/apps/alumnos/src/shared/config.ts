const env = import.meta.env;

export const ESCUELA = {
  nombre: 'Instituto Kairos Online',
  ciclo: 'Ciclo escolar 2026–2027',
  telefonoControlEscolar: '55 5951 8331',
  correoControlEscolar: (env.VITE_CORREO_CONTROL_ESCOLAR as string | undefined) ?? 'controlescolar@kairos.edu.mx',
  avisoPrivacidad: (env.VITE_AVISO_PRIVACIDAD_URL as string | undefined) ?? 'http://localhost:5175/aviso-de-privacidad',
  /** Datos que se muestran en "Métodos de pago aceptados". Se pueden cambiar con variables VITE_*. */
  pagos: {
    clabe: (env.VITE_CLABE as string | undefined) ?? '1234 0354 1635 7454 18',
    horarioCaja: (env.VITE_HORARIO_CAJA as string | undefined) ?? '8:00 a 15:00 h',
  },
};

/** Llave pública de Stripe (pk_test_… / pk_live_…). Sin ella el pago en línea se muestra deshabilitado. */
export const STRIPE_PK = (env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined) ?? '';
