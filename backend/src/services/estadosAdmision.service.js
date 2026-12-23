// Estados del proceso de admisión (RF07): los del sistema + los configurables de la colección estados_admision.
const AppError = require('../utils/AppError');
const C = require('../config/constantes');
const { EstadoAdmision, Alumno } = require('../models');
const bitacora = require('./bitacora.service');

// Textos por defecto de los estados del sistema. Control Escolar puede cambiarlos (no la clave).
const POR_DEFECTO = {
  registrada: { nombre: 'Registrada', color: 'neutro', orden: 10, mensaje_aspirante: 'Recibimos tu registro. Completa tus datos y sube tus documentos.' },
  en_revision: { nombre: 'En revisión', color: 'info', orden: 20, mensaje_aspirante: 'Control Escolar está revisando tus documentos.' },
  con_observaciones: { nombre: 'Con observaciones', color: 'advertencia', orden: 30, mensaje_aspirante: 'Alguno de tus documentos necesita corrección.' },
  lista: { nombre: 'Lista para aceptar', color: 'info', orden: 40, mensaje_aspirante: 'Tus documentos fueron aprobados. Pronto te daremos una respuesta.' },
  en_espera: { nombre: 'En espera', color: 'advertencia', orden: 50, mensaje_aspirante: 'Tu solicitud está en espera. Te avisaremos en cuanto haya novedades.' },
  aceptada: { nombre: 'Aceptada', color: 'exito', orden: 90, mensaje_aspirante: '¡Fuiste aceptado! Revisa tu correo o WhatsApp para tus nuevas claves.' },
  rechazada: { nombre: 'Rechazada', color: 'peligro', orden: 95, mensaje_aspirante: 'Tu solicitud no fue aceptada.' },
};

// Catálogo completo: sistema (con textos personalizados si existen) + personalizados activos (o todos).
async function listar({ incluirInactivos = false } = {}) {
  const guardados = await EstadoAdmision.find().lean();
  const porClave = new Map(guardados.map((e) => [e.clave, e]));
  const sistema = C.ESTADOS_SOLICITUD_SISTEMA.map((clave) => ({
    clave,
    ...POR_DEFECTO[clave],
    ...(porClave.get(clave) ? pickTextos(porClave.get(clave)) : {}),
    sistema: true,
    automatico: C.ESTADOS_SOLICITUD_AUTOMATICOS.includes(clave),
    activo: true,
  }));
  const extra = guardados
    .filter((e) => !C.ESTADOS_SOLICITUD_SISTEMA.includes(e.clave) && (incluirInactivos || e.activo))
    .map((e) => ({ ...e, sistema: false, automatico: false }));
  return [...sistema, ...extra].sort((a, b) => (a.orden ?? 100) - (b.orden ?? 100));
}

function pickTextos(e) {
  const out = {};
  for (const k of ['nombre', 'descripcion', 'mensaje_aspirante', 'color', 'orden']) if (e[k] !== undefined && e[k] !== null) out[k] = e[k];
  return out;
}

async function obtener(clave) {
  return (await listar({ incluirInactivos: true })).find((e) => e.clave === clave) || null;
}

// Estados que Control Escolar puede asignar a mano: "en espera" y los personalizados activos.
// (Aceptar y rechazar tienen su propio endpoint; los automáticos dependen de los documentos.)
async function asignablesManualmente() {
  return (await listar()).filter((e) => e.clave === 'en_espera' || !e.sistema);
}

const esManual = (clave) => !C.ESTADOS_SOLICITUD_AUTOMATICOS.includes(clave) && !C.ESTADOS_SOLICITUD_FINALES.includes(clave);

// ---------- Administración del catálogo ----------
async function crear(datos, user) {
  if (C.ESTADOS_SOLICITUD_SISTEMA.includes(datos.clave)) throw AppError.conflict('Esa clave es de un estado del sistema');
  const doc = await EstadoAdmision.create({ ...datos, sistema: false });
  await bitacora.registrar({ entidad: 'estado_admision', entidad_id: doc._id, accion: 'estado_admision_creado', descripcion: doc.clave, user });
  return doc;
}

async function actualizar(clave, datos, user) {
  const esSistema = C.ESTADOS_SOLICITUD_SISTEMA.includes(clave);
  const permitidos = esSistema ? ['nombre', 'descripcion', 'mensaje_aspirante', 'color', 'orden'] : ['nombre', 'descripcion', 'mensaje_aspirante', 'color', 'orden', 'activo'];
  const cambios = {};
  for (const k of permitidos) if (datos[k] !== undefined) cambios[k] = datos[k];
  let doc = await EstadoAdmision.findOne({ clave });
  if (!doc) {
    if (!esSistema) throw AppError.notFound('Estado no encontrado');
    doc = new EstadoAdmision({ clave, nombre: POR_DEFECTO[clave].nombre, sistema: true });
  }
  const antes = pickTextos(doc.toObject());
  doc.set(cambios);
  await doc.save();
  await bitacora.registrar({ entidad: 'estado_admision', entidad_id: doc._id, accion: 'estado_admision_actualizado', descripcion: clave, user, cambios: bitacora.diferencias(antes, pickTextos(doc.toObject())) });
  return obtener(clave);
}

async function eliminar(clave, user) {
  if (C.ESTADOS_SOLICITUD_SISTEMA.includes(clave)) throw AppError.conflict('Los estados del sistema no se pueden borrar');
  const doc = await EstadoAdmision.findOne({ clave });
  if (!doc) throw AppError.notFound('Estado no encontrado');
  if (await Alumno.exists({ 'solicitud.estado': clave })) throw AppError.conflict('Hay aspirantes en este estado: desactívalo en lugar de borrarlo');
  await doc.deleteOne();
  await bitacora.registrar({ entidad: 'estado_admision', entidad_id: doc._id, accion: 'estado_admision_eliminado', descripcion: clave, user });
}

module.exports = { listar, obtener, asignablesManualmente, esManual, crear, actualizar, eliminar, POR_DEFECTO };
