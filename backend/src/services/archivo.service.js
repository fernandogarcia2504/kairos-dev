// Archivos en S3 con URLs prefirmadas:
//  1. El front pide permiso: POST /archivos/subir → { url_subida, ref }
//  2. El front sube el archivo DIRECTO a S3 con PUT (el archivo no pasa por el API).
//  3. El front guarda `ref` ("s3:<clave>") en el endpoint de siempre (documento, entrega, material…).
//  4. Para verlo: GET /archivos/url?ref=s3:… → URL temporal de descarga (5 min), solo si tienes permiso.
// La clave incluye a quién pertenece (alumno, curso…) y eso es lo que se usa para autorizar.
const crypto = require('crypto');
const path = require('path');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const { Actividad, Curso, Entrega } = require('../models');
const { asegurarInscrito, asegurarDocenteDelCurso } = require('./permisos');

let s3 = null;
let PutObjectCommand;
let GetObjectCommand;
let getSignedUrl;
if (env.S3_BUCKET) {
  const sdk = require('@aws-sdk/client-s3');
  ({ PutObjectCommand, GetObjectCommand } = sdk);
  ({ getSignedUrl } = require('@aws-sdk/s3-request-presigner'));
  s3 = new sdk.S3Client({
    region: env.S3_REGION,
    ...(env.S3_ENDPOINT && { endpoint: env.S3_ENDPOINT, forcePathStyle: true }),
    ...(env.S3_ACCESS_KEY_ID && {
      credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
    }),
  });
}

const MB = 1024 * 1024;
const TIPOS = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  zip: 'application/zip',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
};

// Reglas por propósito: extensiones permitidas y tamaño máximo
const REGLAS = {
  documento: { ext: ['pdf', 'jpg', 'jpeg', 'png', 'heic'], maxMb: 15 },
  comprobante: { ext: ['pdf', 'jpg', 'jpeg', 'png', 'heic', 'webp'], maxMb: 15 },
  entrega: { ext: ['pdf', 'docx', 'pptx', 'xlsx', 'jpg', 'jpeg', 'png', 'heic', 'zip'], maxMb: 50 },
  corregido: { ext: ['pdf', 'docx', 'jpg', 'jpeg', 'png'], maxMb: 50 },
  apoyo: { ext: ['pdf', 'docx', 'pptx', 'xlsx', 'jpg', 'jpeg', 'png', 'zip'], maxMb: 50 },
  material: { ext: Object.keys(TIPOS), maxMb: 2048 },
  aviso: { ext: ['pdf', 'docx', 'xlsx', 'jpg', 'jpeg', 'png'], maxMb: 20 },
  portada: { ext: ['jpg', 'jpeg', 'png', 'webp'], maxMb: 5 }, // imagen de la tarjeta de materia (la ve todo el mundo)
};

function asegurarConfigurado() {
  if (!s3) throw new AppError(503, 'El almacenamiento de archivos no está configurado (S3_BUCKET)');
}

const esRefS3 = (ref) => typeof ref === 'string' && ref.startsWith('s3:');
const claveDe = (ref) => ref.slice(3);

// Calcula la carpeta (prefijo) según el propósito y verifica que quien sube tenga derecho.
async function prefijoPara(user, proposito, ref) {
  if (user.tipo === 'alumno') {
    if (proposito === 'documento') {
      if (user.rol !== 'aspirante') throw AppError.forbidden();
      return `aspirantes/${user.id}/${ref}/`;
    }
    if (proposito === 'entrega') {
      if (user.rol !== 'estudiante') throw AppError.forbidden();
      const act = await Actividad.findById(ref).select('curso_id tipo estado');
      if (!act || act.estado !== 'publicada') throw AppError.notFound('Actividad no disponible');
      await asegurarInscrito(user._id, act.curso_id);
      return `entregas/${act.curso_id}/${act._id}/${user.id}/`;
    }
    throw AppError.forbidden('Propósito no permitido');
  }

  // Personal
  switch (proposito) {
    case 'material':
    case 'apoyo':
      await asegurarDocenteDelCurso(user, ref);
      return `cursos/${ref}/${proposito}/`;
    case 'corregido': {
      const e = await Entrega.findById(ref).select('curso_id actividad_id alumno_id');
      if (!e) throw AppError.notFound('Entrega no encontrada');
      await asegurarDocenteDelCurso(user, e.curso_id);
      return `entregas/${e.curso_id}/${e.actividad_id}/${e.alumno_id}/corregido/`;
    }
    case 'comprobante':
      if (user.rol !== 'admin') throw AppError.forbidden();
      return `comprobantes/${ref}/`;
    case 'aviso':
      return 'avisos/';
    case 'portada':
      if (user.rol !== 'admin') throw AppError.forbidden();
      return 'publico/materias/';
    default:
      throw AppError.forbidden('Propósito no permitido');
  }
}

async function urlSubida(user, { proposito, ref, nombre, tamano }) {
  asegurarConfigurado();
  const regla = REGLAS[proposito];
  if (!regla) throw AppError.badRequest('Propósito inválido');
  const ext = path.extname(nombre || '').slice(1).toLowerCase();
  if (!regla.ext.includes(ext)) throw AppError.badRequest(`Formato no permitido. Usa: ${regla.ext.join(', ')}`);
  if (tamano > regla.maxMb * MB) throw AppError.badRequest(`El archivo excede ${regla.maxMb} MB`);

  const prefijo = await prefijoPara(user, proposito, ref);
  const clave = `${prefijo}${crypto.randomUUID()}.${ext}`;
  const contentType = TIPOS[ext];
  // Se firman tipo y tamaño: S3 rechaza el PUT si no coinciden con lo declarado.
  const url = await getSignedUrl(
    s3,
    new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: clave, ContentType: contentType, ContentLength: tamano }),
    { expiresIn: 600 }
  );
  return { url_subida: url, metodo: 'PUT', headers: { 'Content-Type': contentType }, ref: `s3:${clave}`, expira_en_s: 600 };
}

// ¿Puede este usuario leer este archivo?
async function puedeLeer(user, clave) {
  if (clave.startsWith('avisos/') || clave.startsWith('publico/')) return true;
  const partes = clave.split('/');
  if (user.tipo === 'personal') {
    if (user.rol === 'admin') return true;
    if (['cursos', 'entregas'].includes(partes[0])) {
      const curso = await Curso.findById(partes[1]).select('docente_id');
      return Boolean(curso?.docente_id?.equals(user._id));
    }
    return false;
  }
  // Alumno
  if (['aspirantes', 'comprobantes'].includes(partes[0])) return partes[1] === user.id;
  if (partes[0] === 'entregas') return partes[3] === user.id;
  if (partes[0] === 'cursos') {
    try {
      await asegurarInscrito(user._id, partes[1]);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

async function urlDescarga(user, ref, { descargar = false, nombre } = {}) {
  if (!esRefS3(ref)) return { url: ref }; // URL externa (enlaces, datos de prueba)
  asegurarConfigurado();
  const clave = claveDe(ref);
  if (clave.includes('..') || !(await puedeLeer(user, clave))) throw AppError.forbidden('No tienes acceso a este archivo');
  const url = await getSignedUrl(
    s3,
    new GetObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: clave,
      ...(descargar && { ResponseContentDisposition: `attachment; filename="${(nombre || path.basename(clave)).replace(/"/g, '')}"` }),
    }),
    { expiresIn: 300 }
  );
  return { url, expira_en_s: 300 };
}

/**
 * Al guardar una referencia que mandó el cliente (documento, entrega…), verifica que la clave esté
 * dentro de la carpeta que le corresponde. Sin esto, alguien podría "adjuntar" el archivo de otro.
 */
function asegurarRefEnPrefijo(ref, prefijo) {
  if (!esRefS3(ref)) return;
  const clave = claveDe(ref);
  if (clave.includes('..') || !clave.startsWith(prefijo)) throw AppError.forbidden('El archivo no corresponde a este registro');
}

module.exports = { urlSubida, urlDescarga, asegurarRefEnPrefijo, esRefS3, REGLAS };
