// Carga y valida las variables de entorno una sola vez.
// Si falta algo obligatorio, la app no arranca (mejor fallar al inicio que en producción).
// El .env se busca en backend/ sin importar desde qué carpeta se ejecute node.
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env'), quiet: true });
const { z } = require('zod');

const bool = z
  .enum(['true', 'false'])
  .default('false')
  .transform((v) => v === 'true');

const lista = z
  .string()
  .default('')
  .transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean));

const secreto = z.string().min(32, 'Los secretos JWT deben tener al menos 32 caracteres');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3000),
  TRUST_PROXY: z.coerce.number().default(0),

  MONGODB_URI: z.string().min(1),

  // Portales (subdominios)
  ALUMNOS_HOST: z.string().min(1),
  ADMIN_HOST: z.string().min(1),
  PORTALES_POR_RUTA: bool,
  CORS_ORIGINS: lista,

  // JWT: secretos distintos por portal y por tipo de token
  JWT_ALUMNOS_ACCESS_SECRET: secreto,
  JWT_ALUMNOS_REFRESH_SECRET: secreto,
  JWT_ADMIN_ACCESS_SECRET: secreto,
  JWT_ADMIN_REFRESH_SECRET: secreto,
  JWT_ACCESS_EXPIRA: z.string().default('15m'),
  JWT_REFRESH_EXPIRA: z.string().default('7d'),
  COOKIE_SECURE: bool,

  BCRYPT_ROUNDS: z.coerce.number().min(10).default(12),
  LOGIN_MAX_INTENTOS: z.coerce.number().default(5),
  LOGIN_VENTANA_MIN: z.coerce.number().default(15),

  // Reglas de negocio
  ASPIRANTE_CLAVE_DIAS: z.coerce.number().default(15),
  CORRECCION_DOCUMENTO_DIAS: z.coerce.number().default(5),
  INSCRIPCION_VENCE_DIAS: z.coerce.number().default(7),
  CALIFICACION_APROBATORIA: z.coerce.number().default(6),
  RIESGO_PROMEDIO: z.coerce.number().default(7),
  RIESGO_ASISTENCIA: z.coerce.number().default(80),
  EXAMEN_GRACIA_MIN: z.coerce.number().default(2),
  FOLIO_PREFIJO: z.string().default('KAI'),
  DOCUMENTOS_REQUERIDOS: lista,

  // Archivos (S3 o compatible: R2, MinIO, DigitalOcean Spaces). Vacío = subidas responden 503
  S3_BUCKET: z.string().default(''),
  S3_REGION: z.string().default('us-east-1'),
  S3_ACCESS_KEY_ID: z.string().default(''),
  S3_SECRET_ACCESS_KEY: z.string().default(''),
  S3_ENDPOINT: z.string().default(''),

  // Pagos en línea (opcional: si está vacío, el checkout responde 503)
  STRIPE_SECRET_KEY: z.string().default(''),
  STRIPE_WEBHOOK_SECRET: z.string().default(''),

  // Dashboard: meta de ingresos mensual en MXN (opcional; dibuja la línea punteada de la gráfica)
  META_INGRESOS_MENSUAL: z.coerce.number().nonnegative().optional(),
  ZONA_HORARIA: z.string().default('America/Mexico_City'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('❌ Variables de entorno inválidas:');
  for (const issue of parsed.error.issues) console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

const env = parsed.data;
if (env.DOCUMENTOS_REQUERIDOS.length === 0) {
  env.DOCUMENTOS_REQUERIDOS = ['acta', 'curp', 'certificado_secundaria', 'comprobante_domicilio', 'fotografia', 'id_tutor'];
}
env.esProduccion = env.NODE_ENV === 'production';

module.exports = env;
