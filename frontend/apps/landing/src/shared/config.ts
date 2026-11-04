const env = import.meta.env;

export const ESCUELA = {
  nombre: 'Instituto Kairos Online',
  ciclo: 'Ciclo escolar 2026–2027',
  telefono: '55 5951 8331',
  whatsapp: (env.VITE_WHATSAPP as string | undefined) ?? '525559518331',
  correo: (env.VITE_CORREO_CONTROL_ESCOLAR as string | undefined) ?? 'controlescolar@kairos.edu.mx',
  /** Portal de alumnos (los aspirantes entran ahí con las claves que reciben por WhatsApp) */
  portalAlumnos: (env.VITE_URL_ALUMNOS as string | undefined) ?? 'http://alumnos.localhost:5173',
};
