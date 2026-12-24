// Entregas de tareas y exámenes (lado alumno) y calificación (lado docente).
const crypto = require('crypto');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const { Actividad, Examen, Entrega, Curso } = require('../models');
const { asegurarInscrito, asegurarDocenteDelCurso, asegurarCursoAbierto } = require('./permisos');
const calificacion = require('./calificacion.service');
const { asegurarRefEnPrefijo } = require('./archivo.service');
const bitacora = require('./bitacora.service');

async function actividadPublicada(actividadId) {
  const act = await Actividad.findById(actividadId);
  if (!act || act.estado !== 'publicada') throw AppError.notFound('Actividad no disponible');
  return act;
}

// Lo que ve el alumno de un examen: sin respuestas correctas, y mezclado si así se configuró.
function preguntasParaAlumno(examen) {
  let preguntas = examen.preguntas.map((p) => ({
    _id: p._id, tipo: p.tipo, enunciado: p.enunciado, imagen_url: p.imagen_url, opciones: p.opciones, puntos: p.puntos,
  }));
  if (examen.config_examen?.mezclar_preguntas) {
    preguntas = preguntas
      .map((p) => ({ p, r: crypto.randomInt(0, 1e9) }))
      .sort((a, b) => a.r - b.r)
      .map(({ p }) => p);
  }
  return preguntas;
}

// ---------- TAREA ----------
async function entregarTarea(alumnoId, actividadId, archivos) {
  const act = await actividadPublicada(actividadId);
  if (act.tipo !== 'tarea') throw AppError.badRequest('Esta actividad no es una tarea');
  await asegurarInscrito(alumnoId, act.curso_id, { editar: true });

  const ahora = new Date();
  if (ahora < act.fecha_apertura) throw AppError.conflict('La tarea aún no está abierta');
  const aTiempo = ahora <= act.fecha_limite;
  if (!aTiempo && !act.aceptar_tardias) throw AppError.conflict('La fecha límite ya pasó');

  for (const a of archivos) asegurarRefEnPrefijo(a.url, `entregas/${act.curso_id}/${act._id}/${alumnoId}/`);

  const existente = await Entrega.findOne({ actividad_id: act._id, alumno_id: alumnoId, intento: 1 });
  if (existente?.estado === 'calificada') throw AppError.conflict('La tarea ya fue calificada');

  return Entrega.findOneAndUpdate(
    { actividad_id: act._id, alumno_id: alumnoId, intento: 1 },
    { $set: { curso_id: act.curso_id, archivos, fecha_entrega: ahora, a_tiempo: aTiempo, estado: 'entregada' } },
    { upsert: true, returnDocument: 'after', runValidators: true }
  );
}

// ---------- EXAMEN ----------
async function iniciarExamen(alumnoId, actividadId) {
  const act = await actividadPublicada(actividadId);
  if (act.tipo !== 'examen') throw AppError.badRequest('Esta actividad no es un examen');
  await asegurarInscrito(alumnoId, act.curso_id, { editar: true });

  const ahora = new Date();
  if (ahora < act.fecha_apertura || ahora > act.fecha_limite) throw AppError.conflict('El examen no está abierto');

  const curso = await Curso.findById(act.curso_id).populate('materia_id', 'nombre');
  const info = {
    titulo: act.titulo,
    materia: curso?.materia_id?.nombre,
    curso_id: act.curso_id,
    duracion_min: act.config_examen.duracion_min,
    permitir_regresar: act.config_examen.permitir_regresar,
    fecha_limite: act.fecha_limite,
  };
  const abierta = await Entrega.findOne({ actividad_id: act._id, alumno_id: alumnoId, estado: 'en_curso' });
  if (abierta) {
    return { ...info, entrega_id: abierta._id, fecha_inicio: abierta.fecha_inicio, preguntas: preguntasParaAlumno(act) };
  }
  const usados = await Entrega.countDocuments({ actividad_id: act._id, alumno_id: alumnoId });
  if (usados >= act.config_examen.intentos) throw AppError.conflict('Ya usaste todos tus intentos');

  let entrega;
  try {
    entrega = await Entrega.create({
      actividad_id: act._id, alumno_id: alumnoId, curso_id: act.curso_id,
      intento: usados + 1, fecha_inicio: ahora, estado: 'en_curso',
    });
  } catch (e) {
    // Dos clics/pestañas al mismo tiempo: el otro ya creó el intento; se retoma ese.
    if (e.code !== 11000) throw e;
    const otro = await Entrega.findOne({ actividad_id: act._id, alumno_id: alumnoId, estado: 'en_curso' });
    if (!otro) throw e;
    return { ...info, entrega_id: otro._id, fecha_inicio: otro.fecha_inicio, preguntas: preguntasParaAlumno(act) };
  }
  return { ...info, entrega_id: entrega._id, fecha_inicio: ahora, preguntas: preguntasParaAlumno(act) };
}

async function enviarExamen(alumnoId, entregaId, respuestas) {
  const entrega = await Entrega.findOne({ _id: entregaId, alumno_id: alumnoId });
  if (!entrega) throw AppError.notFound('Intento no encontrado');
  if (entrega.estado !== 'en_curso') throw AppError.conflict('Este intento ya fue enviado');
  await asegurarCursoAbierto(entrega.curso_id); // RN06

  // Aquí sí pedimos las respuestas correctas (solo en el servidor).
  const examen = await Examen.findById(entrega.actividad_id).select('+preguntas.respuesta_correcta');
  const ahora = new Date();
  const limiteTiempo = new Date(entrega.fecha_inicio.getTime() + (examen.config_examen.duracion_min + env.EXAMEN_GRACIA_MIN) * 60000);
  const limiteFecha = new Date(examen.fecha_limite.getTime() + env.EXAMEN_GRACIA_MIN * 60000);

  const porId = new Map(respuestas.map((r) => [String(r.pregunta_id), r.respuesta]));
  let pendientes = 0;
  entrega.respuestas = examen.preguntas.map((p) => {
    const resp = porId.get(String(p._id)) ?? null;
    if (p.tipo === 'opcion_multiple') {
      const correcta = resp != null && p.respuesta_correcta != null && String(resp).trim() === String(p.respuesta_correcta).trim();
      return { pregunta_id: p._id, respuesta: resp, puntos_obtenidos: correcta ? p.puntos : 0, calificada_auto: true };
    }
    pendientes += 1; // abierta o archivo: la califica el docente
    return { pregunta_id: p._id, respuesta: resp, puntos_obtenidos: null, calificada_auto: false };
  });
  entrega.fecha_entrega = ahora;
  entrega.a_tiempo = ahora <= limiteTiempo && ahora <= limiteFecha;
  if (!entrega.a_tiempo) {
    // R17: fuera de tiempo (duración + gracia, o la fecha límite) se califica con 0. Las respuestas se guardan
    // para que el docente las revise y, si lo justifica, las recalifique desde "Calificar".
    for (const r of entrega.respuestas) Object.assign(r, { puntos_obtenidos: 0, calificada_auto: true });
    entrega.puntos = 0;
    entrega.estado = 'calificada';
    entrega.fecha_calificacion = ahora;
    await entrega.save();
    const minutos = Math.round((ahora - entrega.fecha_inicio) / 60000);
    await bitacora.registrar({
      entidad: 'entrega', entidad_id: entrega._id, alumno_id: alumnoId, accion: 'examen_fuera_de_tiempo',
      descripcion: `Enviado ${minutos} min después de iniciar (duración ${examen.config_examen.duracion_min} min + ${env.EXAMEN_GRACIA_MIN} de gracia): calificado con 0`,
      user: { tipo: 'alumno', _id: alumnoId, rol: 'estudiante' },
    });
    await calificacion.recalcularInscripcion(alumnoId, entrega.curso_id);
    return { estado: entrega.estado, a_tiempo: false };
  }
  if (pendientes === 0) {
    entrega.puntos = entrega.respuestas.reduce((s, r) => s + (r.puntos_obtenidos || 0), 0);
    entrega.estado = 'calificada';
    entrega.fecha_calificacion = ahora;
  } else {
    entrega.estado = 'entregada';
  }
  await entrega.save();
  if (entrega.estado === 'calificada') await calificacion.recalcularInscripcion(alumnoId, entrega.curso_id);

  // No se devuelven puntos aquí: el alumno ve su resultado cuando el examen cierra (ver misEntregas).
  return { estado: entrega.estado, a_tiempo: entrega.a_tiempo };
}

// ---------- CALIFICAR (docente) ----------
async function calificar(entregaId, datos, user) {
  const entrega = await Entrega.findById(entregaId);
  if (!entrega) throw AppError.notFound('Entrega no encontrada');
  await asegurarDocenteDelCurso(user, entrega.curso_id, { editar: true });
  if (entrega.estado === 'en_curso') throw AppError.conflict('El alumno no ha enviado este intento');

  const act = await Actividad.findById(entrega.actividad_id);

  if (act.tipo === 'examen' && datos.respuestas?.length) {
    const examen = await Examen.findById(act._id);
    const maxPorPregunta = new Map(examen.preguntas.map((p) => [String(p._id), p.puntos]));
    for (const r of datos.respuestas) {
      const actual = entrega.respuestas.find((x) => String(x.pregunta_id) === String(r.pregunta_id));
      if (!actual) throw AppError.badRequest(`Pregunta ${r.pregunta_id} no existe en esta entrega`);
      const max = maxPorPregunta.get(String(r.pregunta_id));
      if (r.puntos_obtenidos > max) throw AppError.badRequest(`Máximo ${max} puntos en la pregunta ${r.pregunta_id}`);
      actual.puntos_obtenidos = r.puntos_obtenidos;
    }
    const sinCalificar = entrega.respuestas.some((r) => r.puntos_obtenidos == null);
    entrega.puntos = entrega.respuestas.reduce((s, r) => s + (r.puntos_obtenidos || 0), 0);
    entrega.estado = sinCalificar ? 'entregada' : 'calificada';
  } else if (datos.puntos != null) {
    if (datos.puntos > act.valor_puntos) throw AppError.badRequest(`El máximo es ${act.valor_puntos} puntos`);
    entrega.puntos = datos.puntos;
    entrega.estado = 'calificada';
  }

  if (datos.rubrica) entrega.rubrica = datos.rubrica;
  if (datos.comentarios !== undefined) entrega.comentarios = datos.comentarios;
  if (datos.archivo_corregido_url !== undefined) {
    asegurarRefEnPrefijo(datos.archivo_corregido_url, `entregas/${entrega.curso_id}/${entrega.actividad_id}/${entrega.alumno_id}/corregido/`);
    entrega.archivo_corregido_url = datos.archivo_corregido_url;
  }
  entrega.calificado_por = user._id;
  entrega.fecha_calificacion = new Date();
  await entrega.save();

  await calificacion.recalcularInscripcion(entrega.alumno_id, entrega.curso_id);
  return entrega;
}

module.exports = { preguntasParaAlumno, entregarTarea, iniciarExamen, enviarExamen, calificar };
