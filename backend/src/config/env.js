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

// Duración de un JWT. jsonwebtoken lee un texto solo con números como MILISEGUNDOS ("900" = 0.9 s),
// lo que cerraba la sesión en segundos. Aquí un número sin unidad se toma como segundos y se exige
// un formato claro: 30s, 15m, 1h, 7d (con o sin espacio). Un valor inválido detiene el arranque.
const duracion = (porDefecto) =>
  z
    .string()
    .trim()
    .default(porDefecto)
    .refine((v) => /^\d+\s*(s|m|h|d|w)?$/i.test(v), 'Usa un número con unidad: 30s, 15m, 1h o 7d')
    .transform((v) => (/^\d+$/.test(v) ? `${v}s` : v.replace(/\s+/g, '').toLowerCase()));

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
  JWT_ACCESS_EXPIRA: duracion('1h'),
  JWT_REFRESH_EXPIRA: duracion('7d'),
  COOKIE_SECURE: bool,

  BCRYPT_ROUNDS: z.coerce.number().min(10).default(12),
  LOGIN_MAX_INTENTOS: z.coerce.number().default(5),
  LIMITE_GENERAL_POR_MIN: z.coerce.number().int().positive().default(300), // peticiones por IP por minuto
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
  // RN04: máximo de materias reprobadas en el último periodo cerrado para poder reinscribirse
  REINSCRIPCION_MAX_REPROBADAS: z.coerce.number().int().min(0).default(2),
  // Versiones vigentes del aviso de privacidad (RNF2) y de las condiciones de inscripción (HU05).
  // Cambiarlas cuando cambie el texto: queda guardada la versión que aceptó cada persona.
  AVISO_PRIVACIDAD_VERSION: z.string().min(1).default('2026-01'),
  CONDICIONES_INSCRIPCION_VERSION: z.string().min(1).default('2026-01'),

  // Archivos (S3 o compatible: R2, MinIO, DigitalOcean Spaces). Vacío = subidas responden 503
  S3_BUCKET: z.string().default(''),
  S3_REGION: z.string().default('us-east-1'),
  S3_ACCESS_KEY_ID: z.string().default(''),
  S3_SECRET_ACCESS_KEY: z.string().default(''),
  S3_ENDPOINT: z.string().default(''),

  // Pagos en línea (opcional: si está vacío, el checkout responde 503)
  STRIPE_SECRET_KEY: z.string().trim().default(''),
  STRIPE_WEBHOOK_SECRET: z.string().trim().default(''),
  // Beta: solo modo prueba. Una clave live solo se acepta en producción y con este interruptor explícito.
  STRIPE_PERMITIR_LIVE: bool,

  // Dashboard: meta de ingresos mensual en MXN (opcional; dibuja la línea punteada de la gráfica)
  META_INGRESOS_MENSUAL: z.coerce.number().nonnegative().optional(),
});

const parsed = schema
  .superRefine((e, ctx) => {
    const live = /^(sk|rk)_live_/.test(e.STRIPE_SECRET_KEY);
    if (live && !(e.NODE_ENV === 'production' && e.STRIPE_PERMITIR_LIVE)) {
      ctx.addIssue({ code: 'custom', path: ['STRIPE_SECRET_KEY'], message: 'Clave live de Stripe: en beta solo se usan claves de prueba (sk_test_…)' });
    }
    // R19: en producción las cookies de sesión solo viajan por HTTPS
    if (e.NODE_ENV === 'production' && !e.COOKIE_SECURE) {
      ctx.addIssue({ code: 'custom', path: ['COOKIE_SECURE'], message: 'En producción COOKIE_SECURE debe ser true (las cookies de sesión solo por HTTPS)' });
    }
  })
  .safeParse(process.env);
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
