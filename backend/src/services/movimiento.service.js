// Movimientos escolares (RF19) y egreso (HU23).
//   baja_temporal    estudiante            → baja_temporal  (conserva acceso de consulta; puede volver por reingreso)
//   baja_definitiva  estudiante | baja_temp → baja           (sin acceso; solo vuelve por reincorporación)
//   reingreso        baja_temporal          → estudiante
//   reincorporacion  baja                   → estudiante     (requiere grupo)
//   egreso           estudiante             → egresado       (sin materias en curso ni adeudos; conserva acceso de consulta)
// Nada se borra: cada movimiento queda en Alumno.movimientos y en la bitácora (expediente integral, RF11).
// Los requisitos de certificación (RF20, RF21) siguen pendientes: dependen del tipo de incorporación (SEP o UNAM).
const mongoose = require('mongoose');
const AppError = require('../utils/AppError');
const { Alumno, Grupo, Curso, Inscripcion, Cargo, Periodo } = require('../models');
const bitacora = require('./bitacora.service');
const { asegurarPeriodoAbierto } = require('./permisos');
const C = require('../config/constantes');

const ORIGEN = {
  baja_temporal: ['estudiante'],
  baja_definitiva: ['estudiante', 'baja_temporal'],
  reingreso: ['baja_temporal'],
  reincorporacion: ['baja'],
  egreso: ['estudiante'],
};
const DESTINO = { baja_temporal: 'baja_temporal', baja_definitiva: 'baja', reingreso: 'estudiante', reincorporacion: 'estudiante', egreso: 'egresado' };

// Coloca al alumno en un grupo (periodo abierto, con cupo) y lo inscribe en sus cursos activos.
async function colocarEnGrupo(alumno, grupoId, session) {
  const grupo = await Grupo.findById(grupoId).session(session);
  if (!grupo) throw AppError.notFound('Grupo no encontrado');
  await asegurarPeriodoAbierto(grupo.periodo_id);
  const ocupados = await Alumno.countDocuments({ _id: { $ne: alumno._id }, estado: 'estudiante', 'academico.grupo_actual_id': grupo._id }).session(session);
  if (ocupados >= grupo.cupo_maximo) throw AppError.conflict('El grupo ya no tiene lugares');
  alumno.set('academico.grupo_actual_id', grupo._id);
  alumno.set('academico.periodo_actual_id', grupo.periodo_id);
  alumno.set('academico.nivel_actual', grupo.nivel);
  const cursos = await Curso.find({ grupo_id: grupo._id, estado: 'activo' }).session(session);
  for (const c of cursos) {
    await Inscripcion.updateOne(
      { alumno_id: alumno._id, curso_id: c._id },
      { $set: { estado: 'cursando' }, $setOnInsert: { alumno_id: alumno._id, curso_id: c._id, periodo_id: c.periodo_id } },
      { upsert: true, session }
    );
  }
  return { grupo, cursos_inscritos: cursos.length };
}

async function registrar(alumnoId, { tipo, motivo, grupo_id }, user) {
  if (!ORIGEN[tipo] || tipo === 'egreso') throw AppError.badRequest('Tipo de movimiento inválido');
  let resultado;
  await mongoose.connection.transaction(async (session) => {
    const alumno = await Alumno.findById(alumnoId).select('+acceso.token_version').session(session);
    if (!alumno || alumno.estado === 'aspirante') throw AppError.notFound('Estudiante no encontrado');
    if (!ORIGEN[tipo].includes(alumno.estado)) throw AppError.conflict(`No se puede aplicar "${tipo}" a un alumno en estado "${alumno.estado}"`);
    if (tipo === 'reincorporacion' && !grupo_id) throw AppError.badRequest('Indica el grupo al que se reincorpora');

    const antes = alumno.estado;
    const extra = {};
    if (tipo === 'baja_temporal' || tipo === 'baja_definitiva') {
      await Inscripcion.updateMany({ alumno_id: alumno._id, estado: 'cursando' }, { $set: { estado: 'baja' } }, { session });
    }
    if (grupo_id) Object.assign(extra, await colocarEnGrupo(alumno, grupo_id, session));

    alumno.estado = DESTINO[tipo];
    // Baja definitiva: sin acceso y se cierran sus sesiones. Los demás conservan el acceso (consulta o completo).
    alumno.set('acceso.activo', tipo !== 'baja_definitiva');
    if (tipo === 'baja_definitiva') alumno.set('acceso.token_version', (alumno.acceso?.token_version ?? 0) + 1);
    alumno.movimientos.push({ tipo, estado_anterior: antes, estado_nuevo: alumno.estado, motivo, grupo_id, registrado_por: user?._id });
    await alumno.save({ session });
    await bitacora.registrar(
      { entidad: 'alumno', entidad_id: alumno._id, alumno_id: alumno._id, accion: `movimiento_${tipo}`, descripcion: `${antes} → ${alumno.estado}`, user, motivo, cambios: { antes: { estado: antes }, despues: { estado: alumno.estado } } },
      session
    );
    resultado = { estado: alumno.estado, movimiento: alumno.movimientos.at(-1), cursos_inscritos: extra.cursos_inscritos ?? 0 };
  });
  return resultado;
}

// HU23: condiciones mínimas para egresar. Las condiciones académicas completas (créditos, asistencias) son RF20, pendiente.
async function verificarEgreso(alumnoId) {
  const alumno = await Alumno.findById(alumnoId).select('estado');
  if (!alumno || alumno.estado === 'aspirante') throw AppError.notFound('Estudiante no encontrado');
  const [cursando, adeudos] = await Promise.all([
    Inscripcion.countDocuments({ alumno_id: alumnoId, estado: 'cursando' }),
    Cargo.find({ alumno_id: alumnoId, estado: { $in: ['pendiente', 'vencido', 'por_validar'] } }).select('monto descuento monto_pagado'),
  ]);
  const montoAdeudo = adeudos.reduce((s, c) => s + Math.max(0, c.monto - (c.descuento || 0) - (c.monto_pagado || 0)), 0);
  const motivos = [];
  if (alumno.estado !== 'estudiante') motivos.push(`El alumno está en estado "${alumno.estado}"`);
  if (cursando) motivos.push(`Tiene ${cursando} materia(s) en curso`);
  if (adeudos.length) motivos.push(`Tiene ${adeudos.length} adeudo(s) por $${montoAdeudo.toFixed(2)}`);
  return { puede_egresar: motivos.length === 0, motivos, materias_en_curso: cursando, adeudos: adeudos.length, monto_adeudo: montoAdeudo };
}

async function egresar(alumnoId, { observaciones, fecha } = {}, user) {
  const v = await verificarEgreso(alumnoId);
  if (!v.puede_egresar) throw new AppError(409, 'El alumno no cumple las condiciones de egreso', v.motivos);
  const alumno = await Alumno.findById(alumnoId);
  const antes = alumno.estado;
  alumno.estado = 'egresado';
  alumno.set('acceso.activo', true); // consulta de expediente, documentos y avisos para egresados
  alumno.egreso = { fecha: fecha || new Date(), registrado_por: user?._id, observaciones };
  alumno.movimientos.push({ tipo: 'egreso', estado_anterior: antes, estado_nuevo: 'egresado', motivo: observaciones, registrado_por: user?._id });
  await alumno.save();
  await bitacora.registrar({ entidad: 'alumno', entidad_id: alumno._id, alumno_id: alumno._id, accion: 'movimiento_egreso', descripcion: `${antes} → egresado`, user, motivo: observaciones, cambios: { antes: { estado: antes }, despues: { estado: 'egresado' } } });
  return { estado: alumno.estado, egreso: alumno.egreso };
}

/**
 * Asigna a un grupo a estudiantes que no tienen grupo (p. ej. registrados antes de que existiera el grupo).
 * Los inscribe en los cursos activos del grupo. Reglas: estado estudiante, sin grupo actual, grupo de un periodo
 * abierto con cupo, y del semestre que le toca (sin historial = 1.er semestre, RN11).
 * Quien ya tiene grupo cambia con "Mover estudiantes"; el paso al siguiente semestre es por reinscripción (RN04).
 */
async function asignarGrupo(grupoId, alumnoIds, user) {
  const resultado = { asignados: 0, cursos_inscritos: 0 };
  await mongoose.connection.transaction(async (session) => {
    const grupo = await Grupo.findById(grupoId).session(session);
    if (!grupo) throw AppError.notFound('Grupo no encontrado');
    const alumnos = await Alumno.find({ _id: { $in: alumnoIds } }).session(session);
    if (alumnos.length !== alumnoIds.length) throw AppError.notFound('Algún estudiante no existe');
    for (const a of alumnos) {
      if (a.estado !== 'estudiante') throw AppError.conflict(`${a.nombre_completo} no está activo (${a.estado})`);
      if (!(await grupoEsHistorico(a.academico?.grupo_actual_id, session))) throw AppError.conflict(`${a.nombre_completo} ya tiene grupo; usa "Cambiar de salón"`);
      const nivel = a.academico?.nivel_actual ?? C.NIVEL_INGRESO;
      if (grupo.nivel !== nivel) throw AppError.conflict(`${a.nombre_completo} va en ${nivel}.º semestre y el grupo ${grupo.nombre} es de ${grupo.nivel}.º`);
    }
    const ocupados = await Alumno.countDocuments({ estado: 'estudiante', 'academico.grupo_actual_id': grupo._id }).session(session);
    if (ocupados + alumnos.length > grupo.cupo_maximo) throw AppError.conflict(`El grupo ${grupo.nombre} solo tiene ${Math.max(0, grupo.cupo_maximo - ocupados)} lugar(es)`);
    for (const a of alumnos) {
      const { cursos_inscritos } = await colocarEnGrupo(a, grupo._id, session);
      if (!a.academico?.periodo_ingreso_id) a.set('academico.periodo_ingreso_id', grupo.periodo_id);
      if (!a.academico?.nivel_ingreso) a.set('academico.nivel_ingreso', grupo.nivel);
      await a.save({ session });
      await bitacora.registrar({ entidad: 'alumno', entidad_id: a._id, alumno_id: a._id, accion: 'grupo_asignado', descripcion: `Grupo ${grupo.nombre}`, user }, session);
      resultado.asignados += 1;
      resultado.cursos_inscritos += cursos_inscritos;
    }
  });
  return resultado;
}

/**
 * Grupo "histórico": no hay grupo, o el grupo ya no existe, o es de un periodo cerrado (RN06).
 * Cerrar un periodo no borra `grupo_actual_id`; quien quedó en un grupo cerrado cuenta como sin grupo actual.
 */
async function grupoEsHistorico(grupoId, session) {
  if (!grupoId) return true;
  const g = await Grupo.findById(grupoId).select('periodo_id').session(session ?? null);
  if (!g) return true;
  const p = await Periodo.findById(g.periodo_id).select('estado').session(session ?? null);
  return !p || p.estado === 'cerrado';
}

/** Ids de grupos de periodos cerrados (para el filtro "Sin grupo"). */
async function gruposHistoricos() {
  const cerrados = await Periodo.find({ estado: 'cerrado' }).distinct('_id');
  return Grupo.find({ periodo_id: { $in: cerrados } }).distinct('_id');
}

/**
 * HU33: Control Escolar cambia de salón a un estudiante activo.
 * - Destino: grupo de un periodo abierto, con cupo y del mismo semestre que lleva (subir de semestre es reinscripción, RN04).
 * - Si su grupo actual es del mismo periodo: sus materias en curso pasan al curso equivalente del grupo nuevo
 *   (con o sin calificaciones); las que no existan en el grupo nuevo quedan en baja.
 * - Si su grupo actual es de otro periodo abierto: sus materias en curso de ese periodo quedan en baja.
 * - Si su grupo es histórico (periodo cerrado) o no tiene: solo se coloca; el historial no se toca (RN06).
 * En todos los casos se inscribe en los cursos activos del grupo nuevo y queda en bitácora con el motivo.
 */
async function cambiarGrupo(alumnoId, { grupo_id, motivo, conservar_calificaciones = true }, user) {
  let resultado;
  await mongoose.connection.transaction(async (session) => {
    const alumno = await Alumno.findById(alumnoId).session(session);
    if (!alumno || alumno.estado === 'aspirante') throw AppError.notFound('Estudiante no encontrado');
    if (alumno.estado !== 'estudiante') throw AppError.conflict(`El alumno no está activo (${alumno.estado})`);
    const destino = await Grupo.findById(grupo_id).session(session);
    if (!destino) throw AppError.notFound('Grupo no encontrado');
    const actualId = alumno.academico?.grupo_actual_id;
    if (actualId && actualId.equals(destino._id)) throw AppError.conflict('Ya está en ese grupo');
    const nivel = alumno.academico?.nivel_actual ?? C.NIVEL_INGRESO;
    if (destino.nivel !== nivel) throw AppError.conflict(`Va en ${nivel}.º semestre y el grupo ${destino.nombre} es de ${destino.nivel}.º. Para cambiar de semestre usa la reinscripción`);

    const historico = await grupoEsHistorico(actualId, session);
    const actual = actualId ? await Grupo.findById(actualId).session(session) : null;
    let materias_movidas = 0;
    let materias_baja = 0;
    if (!historico && actual) {
      const inscs = await Inscripcion.find({ alumno_id: alumno._id, periodo_id: actual.periodo_id, estado: 'cursando' }).populate('curso_id', 'materia_id').session(session);
      const mismoPeriodo = actual.periodo_id.equals(destino.periodo_id);
      const cursosDestino = mismoPeriodo ? await Curso.find({ grupo_id: destino._id, estado: 'activo' }).session(session) : [];
      for (const insc of inscs) {
        const eq = cursosDestino.find((c) => insc.curso_id && c.materia_id.equals(insc.curso_id.materia_id));
        if (eq && !(await Inscripcion.exists({ alumno_id: alumno._id, curso_id: eq._id }).session(session))) {
          insc.curso_id = eq._id;
          if (!conservar_calificaciones) {
            insc.calificaciones = [];
            insc.asistencias = [];
          }
          materias_movidas += 1;
        } else {
          insc.estado = 'baja';
          materias_baja += 1;
        }
        await insc.save({ session });
      }
    }
    const { cursos_inscritos } = await colocarEnGrupo(alumno, destino._id, session);
    await alumno.save({ session });
    await bitacora.registrar(
      {
        entidad: 'alumno', entidad_id: alumno._id, alumno_id: alumno._id, accion: 'grupo_cambiado',
        descripcion: `${actual ? `Grupo ${actual.nombre}${historico ? ' (histórico)' : ''}` : 'Sin grupo'} → Grupo ${destino.nombre}`,
        user, motivo,
        cambios: { antes: { grupo_actual_id: actualId ?? null }, despues: { grupo_actual_id: destino._id } },
      },
      session
    );
    resultado = { grupo: destino.nombre, cursos_inscritos, materias_movidas, materias_baja };
  });
  return resultado;
}

module.exports = { registrar, verificarEgreso, egresar, colocarEnGrupo, asignarGrupo, cambiarGrupo, grupoEsHistorico, gruposHistoricos, ORIGEN };
