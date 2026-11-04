// Cálculo de calificaciones: Entregas (puntos) + ponderación del curso → Inscripcion.calificaciones[corte].
const env = require('../config/env');
const AppError = require('../utils/AppError');
const { redondear } = require('../utils/helpers');
const { CORTES, CATEGORIAS_PONDERACION } = require('../config/constantes');
const { Curso, Actividad, Entrega, Inscripcion } = require('../models');
const bitacora = require('./bitacora.service');
const notificar = require('./notificacion.service');

/**
 * Calificación (0–10) de un conjunto de actividades.
 * Por categoría: puntos obtenidos / puntos posibles. Luego se pondera con el % del curso.
 * Si una categoría no tiene actividades calificadas, su peso se reparte entre las demás.
 * Función pura (sin BD) para poder probarla fácil.
 */
function calcular(actividades, entregasPorActividad, ponderacion) {
  const porCat = {};
  for (const act of actividades) {
    const e = entregasPorActividad.get(String(act._id));
    if (!e || e.puntos == null) continue; // sin calificar todavía: no cuenta
    const c = (porCat[act.categoria_ponderacion] ||= { obtenidos: 0, posibles: 0 });
    c.obtenidos += e.puntos;
    c.posibles += act.valor_puntos;
  }
  let suma = 0;
  let pesos = 0;
  for (const cat of CATEGORIAS_PONDERACION) {
    const c = porCat[cat];
    const peso = ponderacion?.[cat] ?? 0;
    if (!c || c.posibles === 0 || peso === 0) continue;
    suma += (c.obtenidos / c.posibles) * 10 * peso;
    pesos += peso;
  }
  return pesos ? redondear(suma / pesos) : null;
}

// La mejor entrega calificada de cada actividad (si hubo varios intentos).
function mapaEntregas(entregas) {
  const m = new Map();
  for (const e of entregas) {
    const k = String(e.actividad_id);
    const prev = m.get(k);
    if (!prev || (e.puntos ?? -1) > (prev.puntos ?? -1)) m.set(k, e);
  }
  return m;
}

async function recalcularInscripcion(alumnoId, cursoId) {
  const [curso, insc] = await Promise.all([
    Curso.findById(cursoId),
    Inscripcion.findOne({ alumno_id: alumnoId, curso_id: cursoId }),
  ]);
  if (!curso || !insc) return null;

  const actividades = await Actividad.find({ curso_id: cursoId, estado: 'publicada' });
  const entregas = await Entrega.find({ alumno_id: alumnoId, curso_id: cursoId, estado: { $in: ['calificada', 'sin_entregar'] } });
  const mapa = mapaEntregas(entregas);

  for (const corte of CORTES) {
    const delCorte = actividades.filter((a) => a.corte === corte);
    if (!delCorte.length) continue;
    let reg = insc.calificaciones.find((c) => c.corte === corte);
    if (!reg) {
      insc.calificaciones.push({ corte });
      reg = insc.calificaciones[insc.calificaciones.length - 1];
    }
    // Lo publicado o ajustado a mano por el docente no se pisa.
    if (reg.estado === 'publicada' || reg.editada_manual) continue;
    reg.calificacion = calcular(delCorte, mapa, curso.ponderacion);
  }

  // Resumen para tablas y alertas
  const ahora = new Date();
  const abiertas = actividades.filter((a) => a.fecha_apertura <= ahora);
  const todasEntregas = await Entrega.find({ alumno_id: alumnoId, curso_id: cursoId, estado: { $in: ['entregada', 'calificada'] } }).distinct('actividad_id');
  const asist = insc.asistencias;
  const presentes = asist.filter((a) => ['presente', 'retardo', 'justificada'].includes(a.estado)).length;

  insc.resumen.promedio_actual = calcular(actividades, mapa, curso.ponderacion);
  insc.resumen.porcentaje_asistencia = asist.length ? redondear((presentes / asist.length) * 100, 0) : null;
  insc.resumen.entregas_hechas = todasEntregas.length;
  insc.resumen.entregas_total = abiertas.length;
  const enRiesgo =
    (insc.resumen.promedio_actual != null && insc.resumen.promedio_actual < env.RIESGO_PROMEDIO) ||
    (insc.resumen.porcentaje_asistencia != null && insc.resumen.porcentaje_asistencia < env.RIESGO_ASISTENCIA);
  insc.resumen.riesgo = enRiesgo ? 'en_riesgo' : 'regular';

  await insc.save();
  return insc;
}

async function recalcularCurso(cursoId) {
  const alumnos = await Inscripcion.find({ curso_id: cursoId, estado: { $ne: 'baja' } }).distinct('alumno_id');
  for (const a of alumnos) await recalcularInscripcion(a, cursoId);
}

// Quien no entregó una actividad ya cerrada recibe un 0 (registro sin_entregar).
async function cerrarActividadesVencidas(cursoId, corte) {
  const vencidas = await Actividad.find({ curso_id: cursoId, corte, estado: 'publicada', fecha_limite: { $lt: new Date() } });
  const inscritos = await Inscripcion.find({ curso_id: cursoId, estado: { $ne: 'baja' } }).distinct('alumno_id');
  for (const act of vencidas) {
    const conEntrega = new Set((await Entrega.find({ actividad_id: act._id }).distinct('alumno_id')).map(String));
    const faltantes = inscritos.filter((id) => !conEntrega.has(String(id)));
    if (faltantes.length) {
      await Entrega.insertMany(
        faltantes.map((alumno_id) => ({ actividad_id: act._id, alumno_id, curso_id: cursoId, estado: 'sin_entregar', puntos: 0, a_tiempo: false })),
        { ordered: false }
      ).catch((e) => { if (e.code !== 11000) throw e; });
    }
  }
}

// Libreta: ajuste manual del docente ANTES de publicar.
async function ajustarCalificacion(inscripcionId, corte, calificacion, user) {
  const insc = await Inscripcion.findById(inscripcionId);
  if (!insc) throw AppError.notFound('Inscripción no encontrada');
  let reg = insc.calificaciones.find((c) => c.corte === corte);
  if (!reg) {
    insc.calificaciones.push({ corte });
    reg = insc.calificaciones[insc.calificaciones.length - 1];
  }
  const antes = reg.calificacion;
  if (reg.estado === 'publicada' && user.rol !== 'admin') {
    throw AppError.forbidden('Ya está publicada: solo Control Escolar puede cambiarla');
  }
  reg.calificacion = calificacion;
  reg.editada_manual = true;
  await insc.save();
  if (reg.estado === 'publicada') {
    await bitacora.registrar({
      entidad: 'inscripcion', entidad_id: insc._id, alumno_id: insc.alumno_id, accion: 'calificacion_corregida',
      descripcion: `${corte}: ${antes} → ${calificacion}`, user, cambios: { antes, despues: calificacion },
    });
  }
  return insc;
}

async function publicarCorte(cursoId, corte, user) {
  await cerrarActividadesVencidas(cursoId, corte);
  await recalcularCurso(cursoId);
  const res = await Inscripcion.updateMany(
    { curso_id: cursoId, estado: { $ne: 'baja' }, 'calificaciones.corte': corte },
    {
      $set: {
        'calificaciones.$.estado': 'publicada',
        'calificaciones.$.publicada_por': user._id,
        'calificaciones.$.fecha_publicacion': new Date(),
      },
    }
  );
  await bitacora.registrar({
    entidad: 'curso', entidad_id: cursoId, accion: 'calificaciones_publicadas', descripcion: `Corte ${corte}`, user,
  });
  await notificar.calificacionesPublicadas({ _id: cursoId }, corte);
  const enRiesgo = await Inscripcion.countDocuments({ curso_id: cursoId, 'resumen.riesgo': 'en_riesgo' });
  return { publicadas: res.modifiedCount, en_riesgo: enRiesgo };
}

// Al cerrar el periodo: calificación final y aprobada/reprobada (kárdex).
async function cerrarCurso(cursoId) {
  const curso = await Curso.findById(cursoId);
  await recalcularCurso(cursoId);
  const inscripciones = await Inscripcion.find({ curso_id: cursoId, estado: 'cursando' });
  for (const insc of inscripciones) {
    const vals = insc.calificaciones.map((c) => c.calificacion).filter((v) => v != null);
    insc.calificacion_final = vals.length ? redondear(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
    insc.estado = insc.calificacion_final != null && insc.calificacion_final >= env.CALIFICACION_APROBATORIA ? 'aprobada' : 'reprobada';
    await insc.save();
  }
  curso.estado = 'cerrado';
  await curso.save();
}

module.exports = {
  calcular,
  recalcularInscripcion,
  recalcularCurso,
  ajustarCalificacion,
  publicarCorte,
  cerrarCurso,
};
