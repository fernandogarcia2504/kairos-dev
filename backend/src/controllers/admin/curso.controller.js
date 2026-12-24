const { Curso, Inscripcion, Actividad, Entrega, Periodo } = require('../../models');
const crearCrud = require('../crud.factory');
const AppError = require('../../utils/AppError');
const { asegurarDocenteDelCurso, asegurarCursoAbierto, asegurarPeriodoAbierto } = require('../../services/permisos');
const escolar = require('../../services/escolar.service');
const calificacion = require('../../services/calificacion.service');
const bitacora = require('../../services/bitacora.service');
const { asegurarRefEnPrefijo } = require('../../services/archivo.service');

const CAMPOS = [
  'materia_id', 'grupo_id', 'periodo_id', 'docente_id', 'horario', 'aula_virtual_url', 'cupo_maximo',
  'ponderacion', 'descripcion_alumnos', 'visible', 'estado', 'unidades',
];

const crud = crearCrud(Curso, {
  campos: CAMPOS,
  filtros: ['periodo_id', 'grupo_id', 'materia_id', 'docente_id', 'estado'],
  populate: [
    { path: 'materia_id', select: 'clave nombre nivel' },
    { path: 'grupo_id', select: 'nombre nivel' },
    { path: 'docente_id', select: 'nombre_completo email' },
    { path: 'periodo_id', select: 'nombre ciclo fecha_inicio fecha_fin estado' },
  ],
  entidad: 'curso',
  // Un docente solo ve sus cursos
  alcance: (req) => (req.user.rol === 'docente' ? { docente_id: req.user._id } : {}),
  // RN06: un curso cerrado o de un periodo cerrado es solo histórico
  antesDeGuardar: async (data, req, doc) => {
    if (doc) await asegurarCursoAbierto(doc);
    await asegurarPeriodoAbierto(data.periodo_id);
    if (data.estado === 'cerrado') throw AppError.badRequest('Los cursos se cierran al cerrar el periodo');
  },
  antesDeEliminar: async (doc) => {
    await asegurarCursoAbierto(doc);
    if (await Inscripcion.exists({ curso_id: doc._id })) throw AppError.conflict('El curso tiene alumnos inscritos');
  },
});

module.exports = {
  ...crud,

  // Tabla de cursos del periodo (pantalla "Cursos"): cursos + inscritos + resumen. Sin paginar.
  async tablero(req, res) {
    // Sin periodo_id = "ciclo actual": el periodo activo o, si no hay, el planeado más próximo.
    // Nunca uno cerrado (esos se ven en "ciclos anteriores" pidiendo su periodo_id).
    const periodo =
      typeof req.query.periodo_id === 'string'
        ? await Periodo.findById(req.query.periodo_id).lean()
        : ((await Periodo.findOne({ estado: 'activo' }).sort({ fecha_inicio: -1 }).lean()) ?? (await Periodo.findOne({ estado: 'planeado' }).sort({ fecha_inicio: 1 }).lean()));
    if (!periodo) return res.json({ periodo: null, alumnos_inscritos: 0, cursos: [] });
    const filtro = { periodo_id: periodo._id, ...(req.user.rol === 'docente' && { docente_id: req.user._id }) };
    const cursos = await Curso.find(filtro)
      .select('-material')
      .populate([
        { path: 'materia_id', select: 'clave nombre nivel imagen_url' },
        { path: 'grupo_id', select: 'nombre nivel cupo_maximo' },
        { path: 'docente_id', select: 'nombre_completo' },
      ])
      .lean();
    const ids = cursos.map((c) => c._id);
    // Una sola pasada por las inscripciones del periodo: conteo y promedios por curso, y alumnos únicos.
    const [[{ porCurso: resumen = [], alumnos: [unicos] = [] } = {}], porCalificar] = await Promise.all([
      Inscripcion.aggregate([
        { $match: { curso_id: { $in: ids }, estado: { $ne: 'baja' } } },
        {
          $facet: {
            porCurso: [
              {
                $group: {
                  _id: '$curso_id',
                  n: { $sum: 1 },
                  promedio: { $avg: '$resumen.promedio_actual' },
                  asistencia: { $avg: '$resumen.porcentaje_asistencia' },
                  en_riesgo: { $sum: { $cond: [{ $eq: ['$resumen.riesgo', 'en_riesgo'] }, 1, 0] } },
                },
              },
            ],
            alumnos: [{ $group: { _id: '$alumno_id' } }, { $count: 'n' }],
          },
        },
      ]),
      Entrega.aggregate([{ $match: { curso_id: { $in: ids }, estado: 'entregada' } }, { $group: { _id: '$curso_id', n: { $sum: 1 } } }]),
    ]);
    const pc = Object.fromEntries(porCalificar.map((x) => [String(x._id), x.n]));
    // Avance del temario: unidades cuyo fin ya pasó; si no hay fechas, el avance del periodo
    const ahora = Date.now();
    const avance = (c) => {
      const u = (c.unidades || []).filter((x) => x.fecha_fin);
      if (u.length) return Math.round((u.filter((x) => +new Date(x.fecha_fin) <= ahora).length / c.unidades.length) * 100);
      if (!periodo) return null;
      const ini = +new Date(periodo.fecha_inicio);
      const fin = +new Date(periodo.fecha_fin);
      return Math.max(0, Math.min(100, Math.round(((ahora - ini) / (fin - ini)) * 100)));
    };
    const r = Object.fromEntries(resumen.map((x) => [String(x._id), x]));
    res.json({
      periodo,
      alumnos_inscritos: unicos?.n ?? 0,
      cursos: cursos.map((c) => {
        const x = r[String(c._id)];
        return {
          ...c,
          inscritos: x?.n ?? 0,
          promedio: x?.promedio != null ? Math.round(x.promedio * 10) / 10 : null,
          asistencia: x?.asistencia != null ? Math.round(x.asistencia) : null,
          en_riesgo: x?.en_riesgo ?? 0,
          por_calificar: pc[String(c._id)] ?? 0,
          avance: avance(c),
        };
      }),
    });
  },

  // "Quitar del curso": da de baja la inscripción (no se borra; queda en el kárdex y en la bitácora)
  async quitar(req, res) {
    const ids = Array.isArray(req.body?.alumno_ids) ? req.body.alumno_ids.map(String) : [];
    if (!ids.length) throw AppError.badRequest('Selecciona al menos un alumno');
    await asegurarCursoAbierto(req.params.id);
    const r = await Inscripcion.updateMany({ curso_id: req.params.id, alumno_id: { $in: ids }, estado: 'cursando' }, { $set: { estado: 'baja' } });
    for (const alumno_id of ids) {
      await bitacora.registrar({ entidad: 'inscripcion', entidad_id: req.params.id, alumno_id, accion: 'baja_de_curso', descripcion: 'Quitado del curso', user: req.user, motivo: req.body?.motivo });
    }
    res.json({ quitados: r.modifiedCount });
  },

  // ---------- Material (embebido en el curso) ----------
  async agregarMaterial(req, res) {
    const curso = await asegurarDocenteDelCurso(req.user, req.params.id, { editar: true });
    asegurarRefEnPrefijo(req.body.url, `cursos/${curso._id}/material/`);
    curso.material.push(req.body);
    await curso.save();
    res.status(201).json(curso.material[curso.material.length - 1]);
  },
  async actualizarMaterial(req, res) {
    const curso = await asegurarDocenteDelCurso(req.user, req.params.id, { editar: true });
    const m = curso.material.id(req.params.materialId);
    if (!m) throw AppError.notFound('Material no encontrado');
    if (req.body.url) asegurarRefEnPrefijo(req.body.url, `cursos/${curso._id}/material/`);
    m.set(req.body);
    await curso.save();
    res.json(m);
  },
  async eliminarMaterial(req, res) {
    const curso = await asegurarDocenteDelCurso(req.user, req.params.id, { editar: true });
    const m = curso.material.id(req.params.materialId);
    if (!m) throw AppError.notFound('Material no encontrado');
    m.deleteOne();
    await curso.save();
    res.status(204).end();
  },
  // Quién vio un material (pantalla "Detalle del material")
  async vistasMaterial(req, res) {
    await asegurarDocenteDelCurso(req.user, req.params.id);
    const vistas = await Inscripcion.find(
      { curso_id: req.params.id, 'avance_material.material_id': req.params.materialId },
      { alumno_id: 1, 'avance_material.$': 1 }
    ).populate('alumno_id', 'nombre_completo matricula');
    res.json(vistas);
  },

  // ---------- Alumnos del curso ----------
  async inscribir(req, res) {
    res.status(201).json(await escolar.inscribir(req.params.id, req.body.alumno_ids));
  },
  async estudiantes(req, res) {
    await asegurarDocenteDelCurso(req.user, req.params.id);
    const datos = await Inscripcion.find({ curso_id: req.params.id, estado: { $ne: 'baja' } })
      .select('alumno_id estado resumen calificaciones')
      .populate('alumno_id', 'nombre_completo matricula');
    datos.sort((a, b) => (a.alumno_id?.nombre_completo || '').localeCompare(b.alumno_id?.nombre_completo || '', 'es'));
    res.json(datos);
  },
  async pasarLista(req, res) {
    await asegurarDocenteDelCurso(req.user, req.params.id, { editar: true });
    res.json(await escolar.pasarLista(req.params.id, req.body.fecha, req.body.registros));
  },

  // ---------- Libreta de calificaciones ----------
  async libreta(req, res) {
    await asegurarDocenteDelCurso(req.user, req.params.id);
    const [actividades, inscripciones, entregas] = await Promise.all([
      Actividad.find({ curso_id: req.params.id }).select('titulo tipo corte categoria_ponderacion valor_puntos fecha_apertura fecha_limite estado').sort({ fecha_limite: 1 }),
      Inscripcion.find({ curso_id: req.params.id, estado: { $ne: 'baja' } }).select('alumno_id calificaciones resumen').populate('alumno_id', 'nombre_completo matricula'),
      Entrega.find({ curso_id: req.params.id }).select('actividad_id alumno_id puntos estado intento'),
    ]);
    res.json({ actividades, inscripciones, entregas });
  },
  async publicarCorte(req, res) {
    await asegurarDocenteDelCurso(req.user, req.params.id, { editar: true });
    res.json(await calificacion.publicarCorte(req.params.id, req.params.corte, req.user));
  },
  async recalcular(req, res) {
    await asegurarDocenteDelCurso(req.user, req.params.id, { editar: true });
    await calificacion.recalcularCurso(req.params.id);
    res.json({ ok: true });
  },

  // Asignar/cambiar docente queda en bitácora
  async asignarDocente(req, res) {
    const curso = await Curso.findById(req.params.id);
    if (!curso) throw AppError.notFound();
    await asegurarCursoAbierto(curso);
    const antes = curso.docente_id;
    curso.docente_id = req.body.docente_id;
    await curso.save();
    await bitacora.registrar({ entidad: 'curso', entidad_id: curso._id, accion: 'docente_asignado', user: req.user, cambios: { antes, despues: curso.docente_id } });
    res.json(curso);
  },
};
