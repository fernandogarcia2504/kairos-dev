// Operaciones escolares: inscribir, mover estudiantes, pasar lista, cerrar periodo.
const mongoose = require('mongoose');
const AppError = require('../utils/AppError');
const { Alumno, Grupo, Curso, Inscripcion, Periodo } = require('../models');
const bitacora = require('./bitacora.service');
const calificacion = require('./calificacion.service');
const { asegurarCursoAbierto, asegurarPeriodoAbierto } = require('./permisos');

async function inscribir(cursoId, alumnoIds) {
  const curso = await Curso.findById(cursoId);
  if (!curso) throw AppError.notFound('Curso no encontrado');
  await asegurarCursoAbierto(curso); // RN06
  const validos = await Alumno.find({ _id: { $in: alumnoIds }, estado: 'estudiante' }).distinct('_id');
  if (curso.cupo_maximo) {
    const ocupados = await Inscripcion.countDocuments({ curso_id: cursoId, estado: { $ne: 'baja' } });
    if (ocupados + validos.length > curso.cupo_maximo) throw AppError.conflict('Se excede el cupo del curso');
  }
  const ops = validos.map((alumno_id) => ({
    updateOne: {
      filter: { alumno_id, curso_id: cursoId },
      update: { $setOnInsert: { alumno_id, curso_id: cursoId, periodo_id: curso.periodo_id, estado: 'cursando' } },
      upsert: true,
    },
  }));
  const r = ops.length ? await Inscripcion.bulkWrite(ops) : { upsertedCount: 0 };
  return { inscritos: r.upsertedCount, ignorados: alumnoIds.length - validos.length };
}

// "Mover estudiantes": solo este curso o todo el grupo. Conserva calificaciones si se pide.
async function moverEstudiantes({ alumno_ids, curso_origen_id, destino_id, alcance, conservar_calificaciones, motivo }, user) {
  const resultado = { movidos: 0 };
  await mongoose.connection.transaction(async (session) => {
    if (alcance === 'curso') {
      const origen = await Curso.findById(curso_origen_id).session(session);
      const destino = await Curso.findById(destino_id).session(session);
      if (!origen || !destino) throw AppError.notFound('Curso no encontrado');
      await asegurarCursoAbierto(origen); // RN06
      await asegurarCursoAbierto(destino);
      if (!origen.materia_id.equals(destino.materia_id)) throw AppError.badRequest('El curso destino debe ser de la misma materia');
      for (const alumno_id of alumno_ids) {
        const insc = await Inscripcion.findOne({ alumno_id, curso_id: origen._id }).session(session);
        if (!insc) continue;
        if (conservar_calificaciones) {
          insc.curso_id = destino._id; // se lleva calificaciones, asistencias y avance
          insc.periodo_id = destino.periodo_id; // RN03: la inscripción pertenece al periodo de su curso
          await insc.save({ session });
        } else {
          insc.estado = 'baja';
          await insc.save({ session });
          await Inscripcion.create([{ alumno_id, curso_id: destino._id, periodo_id: destino.periodo_id }], { session });
        }
        resultado.movidos += 1;
      }
    } else {
      // Todo el grupo: cambia el grupo del alumno y todas sus inscripciones del periodo
      const grupo = await Grupo.findById(destino_id).session(session);
      if (!grupo) throw AppError.notFound('Grupo no encontrado');
      await asegurarPeriodoAbierto(grupo.periodo_id); // RN06
      const cursosDestino = await Curso.find({ grupo_id: grupo._id }).session(session);
      for (const alumno_id of alumno_ids) {
        const alumno = await Alumno.findById(alumno_id).session(session);
        if (!alumno || alumno.estado !== 'estudiante') continue;
        const inscs = await Inscripcion.find({ alumno_id, periodo_id: grupo.periodo_id, estado: 'cursando' }).populate('curso_id').session(session);
        for (const insc of inscs) {
          const equivalente = cursosDestino.find((c) => c.materia_id.equals(insc.curso_id.materia_id));
          if (!equivalente) continue;
          insc.curso_id = equivalente._id;
          if (!conservar_calificaciones) {
            insc.calificaciones = [];
            insc.asistencias = [];
          }
          await insc.save({ session });
        }
        alumno.academico.grupo_actual_id = grupo._id;
        await alumno.save({ session });
        resultado.movidos += 1;
      }
    }
    for (const alumno_id of alumno_ids) {
      await bitacora.registrar(
        { entidad: 'alumno', entidad_id: alumno_id, alumno_id, accion: 'alumno_movido', descripcion: `Cambio de ${alcance}`, user, motivo },
        session
      );
    }
  });
  return resultado;
}

// El docente pasa lista de una sesión. Si ya existe registro de esa fecha, se reemplaza.
async function pasarLista(cursoId, fecha, registros) {
  const dia = new Date(fecha);
  dia.setHours(0, 0, 0, 0);
  for (const { alumno_id, estado } of registros) {
    await Inscripcion.updateOne({ curso_id: cursoId, alumno_id }, { $pull: { asistencias: { fecha: dia } } });
    await Inscripcion.updateOne({ curso_id: cursoId, alumno_id }, { $push: { asistencias: { fecha: dia, estado } } });
  }
  await calificacion.recalcularCurso(cursoId);
  return { registrados: registros.length };
}

async function cerrarPeriodo(periodoId, user) {
  const periodo = await Periodo.findById(periodoId);
  if (!periodo) throw AppError.notFound('Periodo no encontrado');
  if (periodo.estado === 'cerrado') throw AppError.conflict('El periodo ya está cerrado');
  const cursos = await Curso.find({ periodo_id: periodoId, estado: 'activo' });
  for (const c of cursos) await calificacion.cerrarCurso(c._id);
  periodo.estado = 'cerrado';
  await periodo.save();
  await bitacora.registrar({ entidad: 'periodo', entidad_id: periodo._id, accion: 'periodo_cerrado', descripcion: periodo.nombre, user });
  return { cursos_cerrados: cursos.length };
}

module.exports = { inscribir, moverEstudiantes, pasarLista, cerrarPeriodo };
