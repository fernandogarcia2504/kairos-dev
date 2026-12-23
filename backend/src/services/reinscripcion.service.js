// Reinscripción (RF10, HU11, HU20) con las condiciones de RN04.
// Flujo: el estudiante solicita → Control Escolar aprueba o rechaza → Control Escolar registra (grupo + cursos + cargo).
//
// Condiciones de RN04 (configurables donde se indica):
//   Administrativa: sin cargos vencidos.
//   Académicas:     estar como "estudiante"; sin materias en curso (el periodo actual ya cerró);
//                   materias reprobadas en el último periodo cerrado ≤ REINSCRIPCION_MAX_REPROBADAS.
//   Periodo destino: planeado o activo, posterior al periodo actual y distinto de él.
// Se verifican al solicitar, al aprobar y otra vez al registrar.
const mongoose = require('mongoose');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const { sumarDias } = require('../utils/helpers');
const { Alumno, Periodo, Inscripcion, Cargo, ConceptoPago, Grupo, Reinscripcion } = require('../models');
const bitacora = require('./bitacora.service');
const notificar = require('./notificacion.service');
const { colocarEnGrupo } = require('./movimiento.service');

async function ultimoPeriodoCerrado(alumnoId) {
  const periodos = await Inscripcion.distinct('periodo_id', { alumno_id: alumnoId });
  if (!periodos.length) return null;
  return Periodo.findOne({ _id: { $in: periodos }, estado: 'cerrado' }).sort({ fecha_inicio: -1 });
}

// Periodos a los que se puede pedir reinscripción.
async function periodosDisponibles(alumno) {
  const actual = alumno.academico?.periodo_actual_id ? await Periodo.findById(alumno.academico.periodo_actual_id) : null;
  const filtro = { estado: { $in: ['planeado', 'activo'] } };
  if (actual) Object.assign(filtro, { _id: { $ne: actual._id }, fecha_inicio: { $gt: actual.fecha_inicio } });
  return Periodo.find(filtro).sort({ fecha_inicio: 1 }).select('nombre ciclo fecha_inicio fecha_fin estado');
}

// RN04: ¿cumple hoy las condiciones? Devuelve el detalle para mostrarlo y guardarlo.
async function verificar(alumnoId) {
  const alumno = await Alumno.findById(alumnoId).select('estado academico');
  if (!alumno) throw AppError.notFound('Alumno no encontrado');
  const ahora = new Date();
  const [vencidos, cursando, ultimo] = await Promise.all([
    Cargo.find({ alumno_id: alumnoId, $or: [{ estado: 'vencido' }, { estado: 'pendiente', fecha_vencimiento: { $lt: ahora } }] }).select('monto descuento monto_pagado'),
    Inscripcion.countDocuments({ alumno_id: alumnoId, estado: 'cursando' }),
    ultimoPeriodoCerrado(alumnoId),
  ]);
  const reprobadas = ultimo ? await Inscripcion.countDocuments({ alumno_id: alumnoId, periodo_id: ultimo._id, estado: 'reprobada' }) : 0;
  const montoVencido = vencidos.reduce((s, c) => s + Math.max(0, c.monto - (c.descuento || 0) - (c.monto_pagado || 0)), 0);
  const motivos = [];
  if (alumno.estado !== 'estudiante') motivos.push(`Tu situación escolar es "${alumno.estado}"`);
  if (vencidos.length) motivos.push(`Tienes ${vencidos.length} pago(s) vencido(s) por $${montoVencido.toFixed(2)}`);
  if (cursando) motivos.push(`Tienes ${cursando} materia(s) en curso: espera a que cierre el periodo`);
  if (reprobadas > env.REINSCRIPCION_MAX_REPROBADAS) motivos.push(`Reprobaste ${reprobadas} materia(s); el máximo para reinscribirte es ${env.REINSCRIPCION_MAX_REPROBADAS}`);
  return {
    alumno,
    verificacion: {
      cumple: motivos.length === 0,
      adeudos_vencidos: vencidos.length,
      monto_adeudo_vencido: montoVencido,
      materias_cursando: cursando,
      materias_reprobadas: reprobadas,
      max_reprobadas: env.REINSCRIPCION_MAX_REPROBADAS,
      motivos,
      fecha: ahora,
    },
  };
}

// ---------- Estudiante ----------
async function resumenAlumno(alumnoId) {
  const { alumno, verificacion } = await verificar(alumnoId);
  const [periodos, solicitudes] = await Promise.all([
    alumno.estado === 'estudiante' ? periodosDisponibles(alumno) : [],
    Reinscripcion.find({ alumno_id: alumnoId }).sort({ createdAt: -1 }).populate('periodo_destino_id', 'nombre ciclo fecha_inicio').populate('grupo_id', 'nombre nivel').lean(),
  ]);
  return { verificacion, periodos_disponibles: periodos, solicitudes };
}

async function solicitar(alumnoId, { periodo_destino_id, comentario }) {
  const { alumno, verificacion } = await verificar(alumnoId);
  if (!verificacion.cumple) throw AppError.conflict('No cumples las condiciones para reinscribirte', verificacion.motivos);
  const disponibles = await periodosDisponibles(alumno);
  if (!disponibles.some((p) => p._id.equals(periodo_destino_id))) throw AppError.badRequest('Ese periodo no está abierto a reinscripción');
  if (await Reinscripcion.exists({ alumno_id: alumnoId, periodo_destino_id, estado: { $in: ['solicitada', 'aprobada', 'registrada'] } })) {
    throw AppError.conflict('Ya tienes una solicitud de reinscripción para ese periodo');
  }
  const nivel = alumno.academico?.nivel_actual;
  const r = await Reinscripcion.create({
    alumno_id: alumnoId,
    periodo_origen_id: alumno.academico?.periodo_actual_id,
    periodo_destino_id,
    nivel_origen: nivel,
    nivel_destino: nivel ? Math.min(6, nivel + 1) : undefined,
    verificacion,
    comentario_alumno: comentario,
  });
  await bitacora.registrar({ entidad: 'reinscripcion', entidad_id: r._id, alumno_id: alumnoId, accion: 'reinscripcion_solicitada', user: { tipo: 'alumno', _id: alumnoId, rol: 'estudiante' } });
  return r;
}

async function cancelar(alumnoId, id) {
  const r = await Reinscripcion.findOne({ _id: id, alumno_id: alumnoId });
  if (!r) throw AppError.notFound('Solicitud no encontrada');
  if (r.estado !== 'solicitada') throw AppError.conflict('Solo puedes cancelar una solicitud que no ha sido revisada');
  r.estado = 'cancelada';
  await r.save();
  await bitacora.registrar({ entidad: 'reinscripcion', entidad_id: r._id, alumno_id: alumnoId, accion: 'reinscripcion_cancelada', user: { tipo: 'alumno', _id: alumnoId, rol: 'estudiante' } });
  return r;
}

// ---------- Control Escolar ----------
async function revisar(id, { decision, motivo }, user) {
  const r = await Reinscripcion.findById(id);
  if (!r) throw AppError.notFound('Reinscripción no encontrada');
  if (r.estado !== 'solicitada') throw AppError.conflict(`La reinscripción está ${r.estado}`);
  const antes = r.estado;
  if (decision === 'aprobar') {
    const { verificacion } = await verificar(r.alumno_id);
    r.verificacion = verificacion;
    if (!verificacion.cumple) throw AppError.conflict('El alumno ya no cumple las condiciones de reinscripción (RN04)', verificacion.motivos);
    r.estado = 'aprobada';
  } else {
    r.estado = 'rechazada';
    r.motivo_rechazo = motivo;
  }
  r.revisado_por = user._id;
  r.fecha_revision = new Date();
  await r.save();
  await bitacora.registrar({ entidad: 'reinscripcion', entidad_id: r._id, alumno_id: r.alumno_id, accion: `reinscripcion_${r.estado}`, user, motivo, cambios: { antes: { estado: antes }, despues: { estado: r.estado } } });
  const alumno = await Alumno.findById(r.alumno_id).select('matricula medios_contacto');
  await notificar.reinscripcion(alumno, r.estado, r.estado === 'rechazada' ? `Motivo: ${motivo}` : 'Control Escolar te asignará grupo.');
  return r;
}

async function registrar(id, { grupo_id }, user) {
  let r;
  let cargoCreado = false;
  let cursos = 0;
  await mongoose.connection.transaction(async (session) => {
    r = await Reinscripcion.findById(id).session(session);
    if (!r) throw AppError.notFound('Reinscripción no encontrada');
    if (r.estado !== 'aprobada') throw AppError.conflict('Solo se registra una reinscripción aprobada');
    const grupo = await Grupo.findById(grupo_id).session(session);
    if (!grupo) throw AppError.notFound('Grupo no encontrado');
    if (!grupo.periodo_id.equals(r.periodo_destino_id)) throw AppError.badRequest('El grupo no pertenece al periodo de la reinscripción');

    const { verificacion } = await verificar(r.alumno_id);
    if (!verificacion.cumple) throw AppError.conflict('El alumno ya no cumple las condiciones de reinscripción (RN04)', verificacion.motivos);

    const alumno = await Alumno.findById(r.alumno_id).session(session);
    ({ cursos_inscritos: cursos } = await colocarEnGrupo(alumno, grupo._id, session));
    await alumno.save({ session });

    const concepto = await ConceptoPago.findOne({ tipo: 'reinscripcion', activo: true }).session(session);
    if (concepto) {
      await Cargo.create(
        [{ alumno_id: alumno._id, concepto_id: concepto._id, descripcion: concepto.nombre, periodo_id: r.periodo_destino_id, monto: concepto.monto, origen: 'sistema', fecha_vencimiento: sumarDias(new Date(), env.INSCRIPCION_VENCE_DIAS) }],
        { session }
      );
      cargoCreado = true;
    }
    Object.assign(r, { estado: 'registrada', grupo_id: grupo._id, nivel_destino: grupo.nivel, verificacion, registrado_por: user._id, fecha_registro: new Date() });
    await r.save({ session });
    await bitacora.registrar(
      { entidad: 'reinscripcion', entidad_id: r._id, alumno_id: r.alumno_id, accion: 'reinscripcion_registrada', descripcion: `Grupo ${grupo.nombre}`, user, cambios: { antes: { estado: 'aprobada' }, despues: { estado: 'registrada' } } },
      session
    );
  });
  const alumno = await Alumno.findById(r.alumno_id).select('matricula medios_contacto');
  await notificar.reinscripcion(alumno, 'registrada', 'Ya puedes ver tus materias del nuevo periodo.');
  return { reinscripcion: r, cursos_inscritos: cursos, cargo_creado: cargoCreado };
}

module.exports = { verificar, resumenAlumno, solicitar, cancelar, revisar, registrar, periodosDisponibles };
