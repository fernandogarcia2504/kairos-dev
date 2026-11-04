// Dashboard del maestro: lo que tiene que hacer hoy y a quién atender.
const { Curso, Periodo, Inscripcion, Actividad, Entrega, Alumno } = require('../models');

const DIA = 864e5;
const DIAS_JS = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'];
const r1 = (n) => (n == null ? null : Math.round(n * 10) / 10);

async function cursosDelDocente(docenteId) {
  const periodo = await Periodo.findOne({ estado: 'activo' }).sort({ fecha_inicio: -1 }).lean();
  const cursos = await Curso.find({ docente_id: docenteId, estado: 'activo', ...(periodo && { periodo_id: periodo._id }) })
    .select('materia_id grupo_id horario aula_virtual_url')
    .populate('materia_id', 'nombre clave')
    .populate('grupo_id', 'nombre')
    .lean();
  return { periodo, cursos };
}

async function resumen(docenteId) {
  const { cursos } = await cursosDelDocente(docenteId);
  const ids = cursos.map((c) => c._id);
  const nombre = (cid) => {
    const c = cursos.find((x) => String(x._id) === String(cid));
    return c ? `${c.materia_id?.nombre} · ${c.grupo_id?.nombre}` : '';
  };
  const corto = (cid) => {
    const c = cursos.find((x) => String(x._id) === String(cid));
    return c ? `${c.materia_id?.clave} · ${c.grupo_id?.nombre}` : '';
  };
  const ahora = new Date();
  const hoyIni = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  const hoyFin = new Date(hoyIni.getTime() + DIA);

  const [porCalificar, inscripciones, cierranHoy, ultimas, examenes] = await Promise.all([
    Entrega.aggregate([
      { $match: { curso_id: { $in: ids }, estado: 'entregada' } },
      { $group: { _id: '$actividad_id', n: { $sum: 1 }, curso_id: { $first: '$curso_id' }, desde: { $min: '$fecha_entrega' } } },
      { $sort: { desde: 1 } },
      { $lookup: { from: 'actividades', localField: '_id', foreignField: '_id', as: 'a', pipeline: [{ $project: { titulo: 1, tipo: 1 } }] } },
      { $unwind: '$a' },
    ]),
    Inscripcion.find({ curso_id: { $in: ids }, estado: { $ne: 'baja' } }).select('alumno_id curso_id resumen calificaciones').populate('alumno_id', 'nombre_completo matricula acceso.ultimo_acceso').lean(),
    Actividad.find({ curso_id: { $in: ids }, estado: 'publicada', fecha_limite: { $gte: hoyIni, $lt: hoyFin } }).select('titulo tipo curso_id fecha_limite').lean(),
    Entrega.find({ curso_id: { $in: ids }, fecha_entrega: { $gte: new Date(ahora.getTime() - 21 * DIA) } }).select('a_tiempo').lean(),
    Actividad.find({ curso_id: { $in: ids }, tipo: 'examen', fecha_limite: { $gte: ahora } }).select('titulo curso_id fecha_apertura fecha_limite estado config_examen preguntas').sort({ fecha_apertura: 1 }).limit(6).lean(),
  ]);

  // Entregas de las actividades que cierran hoy
  const entregadasHoy = await Entrega.aggregate([
    { $match: { actividad_id: { $in: cierranHoy.map((a) => a._id) }, estado: { $in: ['entregada', 'calificada'] } } },
    { $group: { _id: '$actividad_id', n: { $sum: 1 } } },
  ]);
  const inscritosPorCurso = {};
  inscripciones.forEach((i) => (inscritosPorCurso[String(i.curso_id)] = (inscritosPorCurso[String(i.curso_id)] ?? 0) + 1));

  // Clases de hoy según el horario
  const hoy = DIAS_JS[ahora.getDay()];
  const clases = cursos
    .flatMap((c) => (c.horario || []).filter((h) => h.dia === hoy).map((h) => ({ tipo: 'clase', hora: h.hora_inicio, hora_fin: h.hora_fin, titulo: `${c.materia_id?.nombre} · ${c.grupo_id?.nombre}`, curso_id: c._id, aula: c.aula_virtual_url })))
    .sort((a, b) => a.hora.localeCompare(b.hora));
  const cierres = cierranHoy.map((a) => ({
    tipo: 'cierre',
    hora: `${String(new Date(a.fecha_limite).getHours()).padStart(2, '0')}:${String(new Date(a.fecha_limite).getMinutes()).padStart(2, '0')}`,
    titulo: `Cierra ${a.titulo} · ${cursos.find((c) => String(c._id) === String(a.curso_id))?.grupo_id?.nombre ?? ''}`,
    detalle: `${entregadasHoy.find((e) => String(e._id) === String(a._id))?.n ?? 0} de ${inscritosPorCurso[String(a.curso_id)] ?? 0} entregados`,
    curso_id: a.curso_id,
    actividad_id: a._id,
  }));

  // Alumnos que necesitan atención
  const atencion = [];
  for (const i of inscripciones) {
    const a = i.alumno_id;
    if (!a) continue;
    const r = i.resumen || {};
    const sinEntregar = Math.max(0, (r.entregas_total ?? 0) - (r.entregas_hechas ?? 0));
    const pubs = (i.calificaciones || []).filter((c) => c.estado === 'publicada' && c.calificacion != null);
    const baja = pubs.length >= 2 ? pubs[pubs.length - 2].calificacion - pubs[pubs.length - 1].calificacion : 0;
    const diasSinEntrar = a.acceso?.ultimo_acceso ? Math.floor((ahora - new Date(a.acceso.ultimo_acceso)) / DIA) : null;
    let motivo = null;
    let peso = 0;
    if (r.promedio_actual != null && r.promedio_actual < 6) (motivo = `Promedio ${r1(r.promedio_actual)}${sinEntregar ? ` · ${sinEntregar} tareas sin entregar` : ''}`), (peso = 4);
    else if (baja >= 1.5) (motivo = `Bajó ${r1(baja)} puntos en el último parcial`), (peso = 3);
    else if (r.porcentaje_asistencia != null && r.porcentaje_asistencia < 85) (motivo = `Asistencia ${Math.round(r.porcentaje_asistencia)} %`), (peso = 2);
    else if (diasSinEntrar != null && diasSinEntrar >= 7) (motivo = `${diasSinEntrar} días sin entrar a la plataforma`), (peso = 1);
    else if (r.riesgo === 'en_riesgo') (motivo = 'Marcado en riesgo'), (peso = 1);
    if (motivo) atencion.push({ alumno_id: a._id, nombre_completo: a.nombre_completo, curso: corto(i.curso_id), curso_id: i.curso_id, motivo, gravedad: peso >= 3 ? 'alta' : 'media', peso });
  }
  atencion.sort((x, y) => y.peso - x.peso);

  // Rendimiento por grupo
  const porCurso = {};
  for (const i of inscripciones) {
    if (i.resumen?.promedio_actual == null) continue;
    const k = String(i.curso_id);
    (porCurso[k] ??= []).push(i.resumen.promedio_actual);
  }
  const rendimiento = cursos
    .map((c) => {
      const l = porCurso[String(c._id)] ?? [];
      return { curso_id: c._id, nombre: corto(c._id), promedio: l.length ? r1(l.reduce((s, x) => s + x, 0) / l.length) : null };
    })
    .sort((a, b) => (b.promedio ?? 0) - (a.promedio ?? 0));

  // Promedio general y comparación con el corte anterior publicado
  const proms = inscripciones.map((i) => i.resumen?.promedio_actual).filter((x) => x != null);
  const promedio = proms.length ? r1(proms.reduce((s, x) => s + x, 0) / proms.length) : null;
  const p1 = inscripciones.map((i) => i.calificaciones?.find((c) => c.corte === 'parcial_1' && c.estado === 'publicada')?.calificacion).filter((x) => x != null);
  const promP1 = p1.length ? p1.reduce((s, x) => s + x, 0) / p1.length : null;

  return {
    kpis: {
      por_calificar: porCalificar.reduce((s, x) => s + x.n, 0),
      por_calificar_cursos: new Set(porCalificar.map((x) => String(x.curso_id))).size,
      en_riesgo: new Set(inscripciones.filter((i) => i.resumen?.riesgo === 'en_riesgo').map((i) => String(i.alumno_id?._id))).size,
      promedio,
      promedio_variacion: promedio != null && promP1 != null ? r1(promedio - promP1) : null,
      a_tiempo: ultimas.length ? Math.round((ultimas.filter((e) => e.a_tiempo !== false).length / ultimas.length) * 100) : null,
    },
    dia: [...clases, ...cierres].sort((a, b) => a.hora.localeCompare(b.hora)),
    por_calificar: porCalificar.slice(0, 5).map((x) => ({ actividad_id: x._id, curso_id: x.curso_id, titulo: x.a.titulo, tipo: x.a.tipo, curso: nombre(x.curso_id), entregas: x.n, desde: x.desde })),
    atencion: { total: atencion.length, lista: atencion.slice(0, 6).map(({ peso: _p, ...a }) => a) },
    rendimiento,
    proximas_evaluaciones: examenes.map((e) => ({
      actividad_id: e._id,
      curso_id: e.curso_id,
      titulo: e.titulo,
      curso: corto(e.curso_id),
      fecha: e.fecha_apertura,
      duracion_min: e.config_examen?.duracion_min,
      estado: e.estado,
      preguntas: e.preguntas?.length ?? 0,
    })),
  };
}

module.exports = { resumen, cursosDelDocente };
