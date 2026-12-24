// Variables de entorno de prueba. Se definen TODAS antes de cargar la app:
// src/config/env.js carga backend/.env con dotenv, y dotenv no pisa variables que ya existen.
// Así ninguna prueba puede usar la base, las llaves S3 ni los secretos reales.
// Este archivo se carga primero en cada prueba (lo hace test/helpers.js).
// MONGODB_URI no se usa en pruebas: helpers.conectar() levanta un MongoDB en memoria.
const fijas = {
  NODE_ENV: 'test',
  PORT: '0',
  TRUST_PROXY: '0',
  MONGODB_URI: 'mongodb://127.0.0.1:1/no-usar',
  ALUMNOS_HOST: 'alumnos.test',
  ADMIN_HOST: 'admin.test',
  PORTALES_POR_RUTA: 'true',
  CORS_ORIGINS: '',
  JWT_ALUMNOS_ACCESS_SECRET: 'prueba-alumnos-access-0123456789abcdef',
  JWT_ALUMNOS_REFRESH_SECRET: 'prueba-alumnos-refresh-0123456789abcdef',
  JWT_ADMIN_ACCESS_SECRET: 'prueba-admin-access-0123456789abcdefgh',
  JWT_ADMIN_REFRESH_SECRET: 'prueba-admin-refresh-0123456789abcdefg',
  JWT_ACCESS_EXPIRA: '15m',
  JWT_REFRESH_EXPIRA: '7d',
  COOKIE_SECURE: 'false',
  BCRYPT_ROUNDS: '10',
  LOGIN_MAX_INTENTOS: '50',
  LIMITE_GENERAL_POR_MIN: '100000', // las pruebas de acceso recorren todas las rutas
  LOGIN_VENTANA_MIN: '15',
  FOLIO_PREFIJO: 'TST',
  ASPIRANTE_CLAVE_DIAS: '15',
  CORRECCION_DOCUMENTO_DIAS: '5',
  INSCRIPCION_VENCE_DIAS: '7',
  CALIFICACION_APROBATORIA: '6',
  RIESGO_PROMEDIO: '7',
  RIESGO_ASISTENCIA: '80',
  EXAMEN_GRACIA_MIN: '2',
  DOCUMENTOS_REQUERIDOS: 'acta,curp',
  REINSCRIPCION_MAX_REPROBADAS: '2',
  AVISO_PRIVACIDAD_VERSION: 'test-1',
  CONDICIONES_INSCRIPCION_VERSION: 'test-1',
  // Stripe de prueba falso: el cliente se crea, pero las llamadas a la API se simulan en cada prueba.
  STRIPE_SECRET_KEY: 'sk_test_falso_para_pruebas',
  STRIPE_WEBHOOK_SECRET: 'whsec_falso_para_pruebas',
  // Sin S3: las subidas responden 503.
  S3_BUCKET: '',
  S3_REGION: 'us-east-1',
  S3_ACCESS_KEY_ID: '',
  S3_SECRET_ACCESS_KEY: '',
  S3_ENDPOINT: '',
};

for (const [k, v] of Object.entries(fijas)) process.env[k] = v;
