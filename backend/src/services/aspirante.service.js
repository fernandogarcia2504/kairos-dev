// Flujo de admisión: landing → claves → documentos → revisión → aceptar (pasa a estudiante).
const crypto = require('crypto');
const mongoose = require('mongoose');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const { pick, passwordTemporal, sumarDias } = require('../utils/helpers');
const { Alumno, Grupo, Curso, Inscripcion, ConceptoPago, Cargo, siguiente } = require('../models');
const { hashPassword } = require('./auth.service');
const bitacora = require('./bitacora.service');
const notificar = require('./notificacion.service');
const { asegurarRefEnPrefijo } = require('./archivo.service');
const estadosAdmision = require('./estadosAdmision.service');
const C = require('../config/constantes');

// El aspirante puede editar mientras la solicitud no esté lista, aceptada o rechazada
// (incluye "en espera" y los estados configurables).
const NO_EDITABLES = ['lista', ...C.ESTADOS_SOLICITUD_FINALES];
const esEditable = (estado) => !NO_EDITABLES.includes(estado);

async function obtenerAspirante(id, session) {
  const a = await Alumno.findOne({ _id: id, estado: 'aspirante' }).select('+acceso.token_version').session(session || null);
  if (!a) throw AppError.notFound('Aspirante no encontrado');
  return a;
}

// 1. Landing: nombre, teléfono y nivel de interés. Exige aceptar el aviso de privacidad (RNF2).
// RN11: por ahora no hay ingresos tardíos; todos solicitan el 1.er semestre (se ignora lo que mande el cliente).
async function registrarDesdeLanding({ nombre_completo, telefono, email, acepto_privacidad }, { ip } = {}) {
  const nivel_solicitado = C.NIVEL_INGRESO;
  if (acepto_privacidad !== true) throw AppError.badRequest('Debes aceptar el aviso de privacidad');
  const n = await siguiente(`folio-${new Date().getFullYear()}`);
  const folio = `${env.FOLIO_PREFIJO}-${new Date().getFullYear()}-${String(n).padStart(4, '0')}`;
  const alumno = await Alumno.create({
    folio,
    nombre_completo,
    medios_contacto: { telefono, email },
    solicitud: { nivel_solicitado, estado: 'registrada' },
    documentos: env.DOCUMENTOS_REQUERIDOS.map((tipo) => ({ tipo })),
    privacidad: { version: env.AVISO_PRIVACIDAD_VERSION, fecha_aceptacion: new Date(), ip },
  });
  return { folio: alumno.folio };
}

// 2. Admin genera la clave temporal y la manda por WhatsApp. Se devuelve UNA vez para que la pueda copiar.
async function generarCredenciales(alumnoId, user) {
  const alumno = await obtenerAspirante(alumnoId);
  const username = `asp-${crypto.randomBytes(3).toString('hex')}`;
  const password = passwordTemporal();
  alumno.set('acceso.username', username);
  alumno.set('acceso.password_hash', await hashPassword(password));
  alumno.set('acceso.debe_cambiar_password', true);
  alumno.set('acceso.activo', true);
  alumno.set('acceso.clave_expira_en', sumarDias(new Date(), env.ASPIRANTE_CLAVE_DIAS));
  alumno.set('acceso.token_version', (alumno.acceso?.token_version ?? 0) + 1); // invalida claves anteriores
  await alumno.save();
  await bitacora.registrar({
    entidad: 'alumno', entidad_id: alumno._id, alumno_id: alumno._id,
    accion: 'credenciales_generadas', descripcion: 'Claves de aspirante generadas', user,
  });
  await notificar.credencialesAspirante(alumno, username, password);
  return { username, password, expira_en: alumno.acceso.clave_expira_en };
}

// 3. El aspirante llena sus datos (pasos 1–3 del registro).
async function actualizarDatos(alumnoId, datos) {
  const alumno = await obtenerAspirante(alumnoId);
  if (!esEditable(alumno.solicitud.estado)) {
    throw AppError.conflict('Tu solicitud ya no se puede modificar');
  }
  alumno.set(pick(datos, ['nombre_completo', 'expediente', 'medios_contacto', 'contacto_emergencia']));
  await alumno.save();
  return alumno;
}

// 4. El aspirante sube (o vuelve a subir) un documento.
async function subirDocumento(alumnoId, tipo, url) {
  const alumno = await obtenerAspirante(alumnoId);
  if (!esEditable(alumno.solicitud.estado)) throw AppError.conflict('Tu solicitud ya no se puede modificar');

  const doc = alumno.documentos.find((d) => d.tipo === tipo);
  if (!doc) throw AppError.badRequest('Tipo de documento no requerido');
  asegurarRefEnPrefijo(url, `aspirantes/${alumno._id}/${tipo}/`);
  if (doc.estado === 'aceptado') throw AppError.conflict('Este documento ya fue aceptado');
  if (doc.estado === 'rechazado' && doc.fecha_limite_correccion && doc.fecha_limite_correccion < new Date()) {
    throw AppError.conflict('Venció el plazo para corregir este documento. Contacta a Control Escolar.');
  }
  const urlAnterior = doc.url;
  Object.assign(doc, { url, estado: 'pendiente', fecha_subida: new Date(), motivo_rechazo: undefined, mensaje_para_aspirante: undefined });
  recalcularEstadoSolicitud(alumno);
  await alumno.save();
  if (urlAnterior) {
    await bitacora.registrar({
      entidad: 'documento', entidad_id: alumno._id, alumno_id: alumno._id, accion: 'documento_resubido',
      descripcion: `${tipo} subido de nuevo`, user: { tipo: 'alumno', _id: alumno._id, rol: 'aspirante' },
      cambios: { antes: { url: urlAnterior }, despues: { url } },
    });
  }
  return alumno.documentos;
}

// El aspirante confirma el paso 5 (revisión y envío). Puede aceptar ahí mismo las condiciones (HU05).
async function enviarSolicitud(alumnoId, { acepto_condiciones } = {}, { ip } = {}) {
  const alumno = await obtenerAspirante(alumnoId);
  if (C.ESTADOS_SOLICITUD_FINALES.includes(alumno.solicitud.estado)) throw AppError.conflict('Tu solicitud ya fue resuelta');
  if (alumno.documentos.some((d) => !d.url)) throw AppError.badRequest('Faltan documentos por subir');
  if (acepto_condiciones === true) registrarCondiciones(alumno, ip);
  alumno.solicitud.fecha_envio = alumno.solicitud.fecha_envio || new Date();
  if (alumno.solicitud.estado === 'registrada') alumno.solicitud.estado = 'en_revision';
  await alumno.save();
  return alumno.solicitud;
}

function registrarCondiciones(alumno, ip) {
  alumno.solicitud.condiciones = { version: env.CONDICIONES_INSCRIPCION_VERSION, fecha_aceptacion: new Date(), ip };
}

// HU05: el aspirante acepta las condiciones de inscripción (si no lo hizo al enviar).
// Se puede volver a aceptar cuando cambia la versión.
async function aceptarCondiciones(alumnoId, { ip } = {}) {
  const alumno = await obtenerAspirante(alumnoId);
  if (C.ESTADOS_SOLICITUD_FINALES.includes(alumno.solicitud.estado)) throw AppError.conflict('Tu solicitud ya fue resuelta');
  registrarCondiciones(alumno, ip);
  await alumno.save();
  await bitacora.registrar({
    entidad: 'alumno', entidad_id: alumno._id, alumno_id: alumno._id, accion: 'condiciones_aceptadas',
    descripcion: `Condiciones de inscripción v${env.CONDICIONES_INSCRIPCION_VERSION}`, user: { tipo: 'alumno', _id: alumno._id, rol: 'aspirante' },
  });
  return alumno.solicitud.condiciones;
}

const condicionesVigentes = (alumno) => alumno.solicitud?.condiciones?.version === env.CONDICIONES_INSCRIPCION_VERSION;

// Estado de la solicitud a partir de los documentos. Aquí está la parte AUTOMÁTICA:
// cuando todos quedan aceptados, pasa a 'lista' sin que nadie lo haga a mano.
// Si Control Escolar puso un estado manual ("en espera" o uno configurable), se respeta.
function recalcularEstadoSolicitud(alumno) {
  if (!C.ESTADOS_SOLICITUD_AUTOMATICOS.includes(alumno.solicitud.estado)) return;
  const docs = alumno.documentos;
  if (docs.some((d) => d.estado === 'rechazado')) alumno.solicitud.estado = 'con_observaciones';
  else if (docs.length && docs.every((d) => d.estado === 'aceptado')) alumno.solicitud.estado = 'lista';
  else if (docs.some((d) => d.url)) alumno.solicitud.estado = 'en_revision';
}

// 5. Control Escolar acepta o rechaza un documento.
async function revisarDocumento(alumnoId, tipo, { estado, motivo_rechazo, mensaje_para_aspirante, dias_correccion }, user) {
  const alumno = await obtenerAspirante(alumnoId);
  const doc = alumno.documentos.find((d) => d.tipo === tipo);
  if (!doc || !doc.url) throw AppError.badRequest('El documento no ha sido subido');

  const estadoAntes = alumno.solicitud.estado;
  Object.assign(doc, {
    estado,
    revisado_por: user._id,
    fecha_revision: new Date(),
    motivo_rechazo: estado === 'rechazado' ? motivo_rechazo : undefined,
    mensaje_para_aspirante: estado === 'rechazado' ? mensaje_para_aspirante : undefined,
    fecha_limite_correccion: estado === 'rechazado' ? sumarDias(new Date(), dias_correccion ?? env.CORRECCION_DOCUMENTO_DIAS) : undefined,
  });
  recalcularEstadoSolicitud(alumno);
  await alumno.save();

  await bitacora.registrar({
    entidad: 'documento', entidad_id: alumno._id, alumno_id: alumno._id,
    accion: estado === 'aceptado' ? 'documento_aceptado' : 'documento_rechazado',
    descripcion: `${tipo} ${estado}${motivo_rechazo ? ` · ${motivo_rechazo}` : ''}`,
    user, motivo: motivo_rechazo,
  });
  if (estado === 'rechazado') await notificar.documentoRechazado(alumno, doc);
  if (alumno.solicitud.estado === 'lista' && estadoAntes !== 'lista') await notificar.solicitudLista(alumno);
  return { documentos: alumno.documentos, solicitud: alumno.solicitud };
}

async function generarMatriculaUnica(session) {
  for (let i = 0; i < 30; i += 1) {
    const m = `A${crypto.randomInt(0, 10000).toString().padStart(4, '0')}`;
    if (!(await Alumno.exists({ matricula: m }).session(session))) return m;
  }
  throw AppError.conflict('No se pudo generar una matrícula libre (el formato A + 4 dígitos se está llenando)');
}

// 6. Aceptar aspirante: TODO en una transacción. Si algo falla, no se guarda nada.
async function aceptar(alumnoId, { grupo_id, fecha_inicio, fecha_vencimiento_inscripcion }, user) {
  let resultado;
  await mongoose.connection.transaction(async (session) => {
    const alumno = await obtenerAspirante(alumnoId, session);
    if (C.ESTADOS_SOLICITUD_FINALES.includes(alumno.solicitud.estado)) throw AppError.conflict('La solicitud ya fue resuelta');
    if (!alumno.documentos.length || alumno.documentos.some((d) => d.estado !== 'aceptado')) {
      throw AppError.conflict('La solicitud no está lista: todos los documentos deben estar aceptados');
    }
    if (!condicionesVigentes(alumno)) {
      throw AppError.conflict('El aspirante aún no acepta las condiciones de inscripción vigentes');
    }

    const grupo = await Grupo.findById(grupo_id).populate('periodo_id', 'estado').session(session);
    if (!grupo) throw AppError.notFound('Grupo no encontrado');
    if (grupo.periodo_id?.estado === 'cerrado') throw AppError.conflict('El grupo pertenece a un periodo cerrado');
    if (grupo.nivel !== C.NIVEL_INGRESO) throw AppError.conflict(`Todo estudiante nuevo inicia en ${C.NIVEL_INGRESO}.er semestre: elige un grupo de ese semestre (RN11)`);
    const periodoId = grupo.periodo_id?._id ?? grupo.periodo_id;
    const ocupados = await Alumno.countDocuments({ estado: 'estudiante', 'academico.grupo_actual_id': grupo._id }).session(session);
    if (ocupados >= grupo.cupo_maximo) throw AppError.conflict('El grupo ya no tiene lugares');

    const matricula = await generarMatriculaUnica(session);
    const password = passwordTemporal();

    alumno.estado = 'estudiante';
    alumno.matricula = matricula;
    alumno.solicitud.estado = 'aceptada';
    alumno.solicitud.aceptado_por = user._id;
    alumno.solicitud.fecha_aceptacion = new Date();
    alumno.academico = {
      nivel_actual: grupo.nivel,
      nivel_ingreso: grupo.nivel,
      grupo_actual_id: grupo._id,
      periodo_actual_id: periodoId,
      periodo_ingreso_id: periodoId,
      fecha_ingreso: fecha_inicio || new Date(),
    };
    alumno.set('acceso.username', matricula);
    alumno.set('acceso.password_hash', await hashPassword(password));
    alumno.set('acceso.debe_cambiar_password', true);
    alumno.set('acceso.activo', true);
    alumno.set('acceso.clave_expira_en', undefined);
    alumno.set('acceso.token_version', (alumno.acceso?.token_version ?? 0) + 1); // cierra la sesión de aspirante
    await alumno.save({ session });

    // Inscribir en todos los cursos del grupo
    const cursos = await Curso.find({ grupo_id: grupo._id, estado: 'activo' }).session(session);
    if (cursos.length) {
      await Inscripcion.insertMany(
        cursos.map((c) => ({ alumno_id: alumno._id, curso_id: c._id, periodo_id: c.periodo_id })),
        { session }
      );
    }

    // Cargo de inscripción
    const concepto = await ConceptoPago.findOne({ tipo: 'inscripcion', activo: true }).session(session);
    if (concepto) {
      await Cargo.create(
        [{
          alumno_id: alumno._id, concepto_id: concepto._id, descripcion: concepto.nombre,
          periodo_id: periodoId, monto: concepto.monto, origen: 'sistema',
          fecha_vencimiento: fecha_vencimiento_inscripcion || sumarDias(new Date(), env.INSCRIPCION_VENCE_DIAS),
        }],
        { session }
      );
    }

    await bitacora.registrar(
      {
        entidad: 'alumno', entidad_id: alumno._id, alumno_id: alumno._id, accion: 'aspirante_aceptado',
        descripcion: `Aceptado en grupo ${grupo.nombre} con matrícula ${matricula}`, user,
      },
      session
    );
    resultado = { alumno, matricula, password, cursos_inscritos: cursos.length, cargo_creado: Boolean(concepto) };
  });

  // Fuera de la transacción: si falla el envío no se deshace la aceptación.
  await notificar.aspiranteAceptado(resultado.alumno, resultado.password);
  return {
    matricula: resultado.matricula,
    password_temporal: resultado.password,
    cursos_inscritos: resultado.cursos_inscritos,
    cargo_inscripcion_creado: resultado.cargo_creado,
  };
}

// HU04: el aspirante rechazado conserva el acceso (solo consulta) para ver el resultado y el motivo.
// Su clave sigue venciendo: se le dan ASPIRANTE_CLAVE_DIAS desde el rechazo para consultarlo.
async function rechazar(alumnoId, motivo, user) {
  const alumno = await obtenerAspirante(alumnoId);
  if (C.ESTADOS_SOLICITUD_FINALES.includes(alumno.solicitud.estado)) throw AppError.conflict('La solicitud ya fue resuelta');
  const estadoAntes = alumno.solicitud.estado;
  alumno.solicitud.estado = 'rechazada';
  alumno.solicitud.motivo_rechazo = motivo;
  alumno.solicitud.fecha_rechazo = new Date();
  if (alumno.acceso?.username) {
    const consulta = sumarDias(new Date(), env.ASPIRANTE_CLAVE_DIAS);
    if (!alumno.acceso.clave_expira_en || alumno.acceso.clave_expira_en < consulta) alumno.set('acceso.clave_expira_en', consulta);
  }
  await alumno.save();
  await notificar.solicitudRechazada(alumno);
  await bitacora.registrar({
    entidad: 'alumno', entidad_id: alumno._id, alumno_id: alumno._id, accion: 'aspirante_rechazado',
    descripcion: 'Solicitud rechazada', user, motivo, cambios: { antes: { estado: estadoAntes }, despues: { estado: 'rechazada' } },
  });
  return alumno.solicitud;
}

// RF07: Control Escolar asigna a mano "en espera" o un estado configurable, o regresa la solicitud a su estado automático.
async function cambiarEstado(alumnoId, { estado, motivo }, user) {
  const alumno = await obtenerAspirante(alumnoId);
  const actual = alumno.solicitud.estado;
  if (C.ESTADOS_SOLICITUD_FINALES.includes(actual)) throw AppError.conflict('La solicitud ya fue resuelta');
  let nuevo;
  if (estado === 'automatico') {
    // Sale del estado manual: se recalcula a partir de los documentos.
    alumno.solicitud.estado = 'registrada';
    recalcularEstadoSolicitud(alumno);
    nuevo = alumno.solicitud.estado;
  } else {
    const permitidos = (await estadosAdmision.asignablesManualmente()).map((e) => e.clave);
    if (!permitidos.includes(estado)) throw AppError.badRequest('Ese estado no se puede asignar manualmente');
    nuevo = estado;
    alumno.solicitud.estado = estado;
  }
  alumno.solicitud.motivo_estado = motivo;
  await alumno.save();
  await bitacora.registrar({
    entidad: 'alumno', entidad_id: alumno._id, alumno_id: alumno._id, accion: 'solicitud_estado_cambiado',
    descripcion: `${actual} → ${nuevo}`, user, motivo, cambios: { antes: { estado: actual }, despues: { estado: nuevo } },
  });
  await notificar.estadoSolicitud(alumno, await estadosAdmision.obtener(nuevo));
  return alumno.solicitud;
}

module.exports = {
  registrarDesdeLanding,
  generarCredenciales,
  actualizarDatos,
  subirDocumento,
  enviarSolicitud,
  aceptarCondiciones,
  condicionesVigentes,
  cambiarEstado,
  revisarDocumento,
  aceptar,
  rechazar,
  recalcularEstadoSolicitud,
};
