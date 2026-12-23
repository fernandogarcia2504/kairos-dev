// Pantallas del maestro que necesitan datos combinados (resumen, tareas con métricas, material con vistas, ficha).
const { Types } = require('mongoose');
const { Actividad, Entrega, Inscripcion, Alumno, Curso } = require('../../models');
const AppError = require('../../utils/AppError');
const { asegurarDocenteDelCurso } = require('../../services/permisos');
const docente = require('../../services/docente.service');

const r1 = (n) => (n == null ? null : Math.round(n * 10) / 10);
const oid = (id) => new Types.ObjectId(String(id));

module.exports = {
  async resumen(req, res) {
    res.json(await docente.resumen(req.user._id));
  },

  // Tareas / Evaluaciones de un curso con sus métricas: entregas, por calificar, promedio (0–10) y preguntas por revisar.
  async actividadesCurso(req, res) {
    await asegurarDocenteDelCurso(req.user, req.params.id);
    const filtro = { curso_id: req.params.id };
    if (req.query.tipo === 'tarea' || req.query.tipo === 'examen') filtro.tipo = req.query.tipo;
    const [actividades, inscritos, stats] = await Promise.all([
      Actividad.find(filtro).sort({ fecha_limite: -1 }).lean({ virtuals: true }),
      Inscripcion.countDocuments({ curso_id: req.params.id, estado: { $ne: 'baja' } }),
      Entrega.aggregate([
        { $match: { curso_id: oid(req.params.id) } },
        {
          $group: {
            _id: '$actividad_id',
            entregadas: { $sum: { $cond: [{ $in: ['$estado', ['entregada', 'calificada']] }, 1, 0] } },
            por_calificar: { $sum: { $cond: [{ $eq: ['$estado', 'entregada'] }, 1, 0] } },
            puntos: { $avg: { $cond: [{ $eq: ['$estado', 'calificada'] }, '$puntos', null] } },
            preguntas_por_revisar: {
              $sum: { $size: { $filter: { input: { $ifNull: ['$respuestas', []] }, cond: { $eq: ['$$this.puntos_obtenidos', null] } } } },
            },
          },
        },
      ]),
    ]);
    const s = Object.fromEntries(stats.map((x) => [String(x._id), x]));
    const ahora = new Date();
    res.json({
      inscritos,
      datos: actividades.map((a) => {
        const x = s[String(a._id)];
        const estado_actual =
          a.estado === 'borrador' ? 'borrador' : ahora < a.fecha_apertura ? 'programada' : ahora <= a.fecha_limite ? 'abierta' : 'cerrada';
        return {
          _id: a._id,
          tipo: a.tipo,
          titulo: a.titulo,
          unidad: a.unidad,
          corte: a.corte,
          categoria_ponderacion: a.categoria_ponderacion,
          valor_puntos: a.valor_puntos,
          fecha_apertura: a.fecha_apertura,
          fecha_limite: a.fecha_limite,
          estado: a.estado,
          estado_actual,
          formatos_permitidos: a.formatos_permitidos,
          config_examen: a.config_examen,
          num_preguntas: a.preguntas?.length ?? 0,
          preguntas_abiertas: (a.preguntas || []).filter((p) => p.tipo !== 'opcion_multiple').length,
          entregadas: x?.entregadas ?? 0,
          por_calificar: x?.por_calificar ?? 0,
          preguntas_por_revisar: a.tipo === 'examen' ? (x?.preguntas_por_revisar ?? 0) : 0,
          promedio: x?.puntos != null && a.valor_puntos ? r1((x.puntos / a.valor_puntos) * 10) : null,
        };
      }),
    });
  },

  // Material del curso con cuántos alumnos lo vieron (≥ 90 % = completo) y el avance promedio.
  async materialCurso(req, res) {
    const curso = await asegurarDocenteDelCurso(req.user, req.params.id);
    const inscripciones = await Inscripcion.find({ curso_id: curso._id, estado: { $ne: 'baja' } }).select('avance_material').lean();
    const material = curso.material.map((m) => {
      const vistas = inscripciones.map((i) => (i.avance_material || []).find((a) => String(a.material_id) === String(m._id))?.porcentaje_visto ?? 0);
      return {
        ...m.toObject(),
        vistos: vistas.filter((v) => v >= 90).length,
        avance_promedio: vistas.length ? Math.round(vistas.reduce((a, b) => a + b, 0) / vistas.length) : 0,
      };
    });
    res.json({ inscritos: inscripciones.length, unidades: curso.unidades || [], material });
  },

  // Detalle de un material: quién lo vio y hasta dónde (todos los inscritos, también los que no lo abrieron).
  async vistasMaterial(req, res) {
    const curso = await asegurarDocenteDelCurso(req.user, req.params.id);
    const m = curso.material.id(req.params.materialId);
    if (!m) throw AppError.notFound('Material no encontrado');
    const inscripciones = await Inscripcion.find({ curso_id: curso._id, estado: { $ne: 'baja' } })
      .select('alumno_id avance_material')
      .populate('alumno_id', 'nombre_completo matricula')
      .lean();
    const alumnos = inscripciones
      .map((i) => {
        const a = (i.avance_material || []).find((x) => String(x.material_id) === String(m._id));
        return { alumno: i.alumno_id, porcentaje: a?.porcentaje_visto ?? 0, fecha: a?.fecha ?? null };
      })
      .sort((a, b) => b.porcentaje - a.porcentaje);
    res.json({ material: m, alumnos });
  },

  // El maestro organiza el temario de su curso (unidades). La estructura del curso la sigue controlando admin.
  async guardarUnidades(req, res) {
    const curso = await asegurarDocenteDelCurso(req.user, req.params.id, { editar: true });
    const unidades = Array.isArray(req.body?.unidades) ? req.body.unidades : null;
    if (!unidades) throw AppError.badRequest('Envía unidades');
    curso.unidades = unidades.slice(0, 30).map((u, i) => ({
      numero: Number(u.numero) || i + 1,
      titulo: String(u.titulo ?? '').slice(0, 120),
      fecha_inicio: u.fecha_inicio || undefined,
      fecha_fin: u.fecha_fin || undefined,
    }));
    await curso.save();
    res.json(curso.unidades);
  },

  // Ficha del alumno vista por SU maestro: solo datos académicos de los cursos de ese maestro.
  async fichaAlumno(req, res) {
    const curso = await asegurarDocenteDelCurso(req.user, req.params.id);
    const insc = await Inscripcion.findOne({ curso_id: curso._id, alumno_id: req.params.alumnoId }).lean();
    if (!insc) throw AppError.notFound('El alumno no está en este curso');

    const misCursos = await Curso.find(req.user.rol === 'admin' ? { _id: curso._id } : { docente_id: req.user._id, estado: 'activo' })
      .select('_id materia_id grupo_id horario')
      .populate('materia_id', 'nombre')
      .populate('grupo_id', 'nombre')
      .lean();
    const [alumno, otras, actividades, entregas] = await Promise.all([
      Alumno.findById(req.params.alumnoId).select('nombre_completo matricula estado academico.nivel_actual academico.grupo_actual_id acceso.ultimo_acceso').populate('academico.grupo_actual_id', 'nombre').lean(),
      Inscripcion.find({ alumno_id: req.params.alumnoId, curso_id: { $in: misCursos.map((c) => c._id) }, estado: { $ne: 'baja' } }).select('curso_id resumen').lean(),
      Actividad.find({ curso_id: curso._id, estado: 'publicada' }).select('titulo tipo unidad corte valor_puntos fecha_limite config_examen preguntas._id').sort({ fecha_limite: -1 }).lean(),
      Entrega.find({ curso_id: curso._id, alumno_id: req.params.alumnoId }).select('actividad_id estado puntos fecha_entrega a_tiempo intento fecha_inicio').lean(),
    ]);
    const porAct = new Map();
    for (const e of entregas) {
      const k = String(e.actividad_id);
      const prev = porAct.get(k);
      if (!prev || (e.puntos ?? -1) > (prev.puntos ?? -1)) porAct.set(k, { ...e, intentos: (prev?.intentos ?? 0) + 1 });
      else prev.intentos = (prev.intentos ?? 1) + 1;
    }
    const nombreCurso = (id) => misCursos.find((c) => String(c._id) === String(id));
    const asist = insc.asistencias || [];

    res.json({
      alumno,
      inscripcion: { _id: insc._id, estado: insc.estado, resumen: insc.resumen, calificaciones: insc.calificaciones, observaciones: insc.observaciones ?? '' },
      asistencia: {
        total: asist.length,
        presentes: asist.filter((a) => ['presente', 'retardo', 'justificada'].includes(a.estado)).length,
        ultimas: asist.slice(-4).map((a) => a.estado),
      },
      cursos: otras.map((o) => {
        const c = nombreCurso(o.curso_id);
        return { curso_id: o.curso_id, materia: c?.materia_id?.nombre, grupo: c?.grupo_id?.nombre, horario: c?.horario ?? [], resumen: o.resumen };
      }),
      material: curso.material
        .filter((m) => m.estado === 'publicado')
        .map((m) => {
          const a = (insc.avance_material || []).find((x) => String(x.material_id) === String(m._id));
          return { _id: m._id, titulo: m.titulo, tipo: m.tipo, unidad: m.unidad, duracion: m.duracion, porcentaje: a?.porcentaje_visto ?? 0, fecha: a?.fecha ?? null };
        }),
      unidades: curso.unidades || [],
      actividades: actividades.map((a) => {
        const e = porAct.get(String(a._id));
        return {
          _id: a._id,
          titulo: a.titulo,
          tipo: a.tipo,
          unidad: a.unidad,
          corte: a.corte,
          valor_puntos: a.valor_puntos,
          fecha_limite: a.fecha_limite,
          num_preguntas: a.preguntas?.length ?? 0,
          duracion_min: a.config_examen?.duracion_min,
          intentos_permitidos: a.config_examen?.intentos,
          entrega: e ? { _id: e._id, estado: e.estado, puntos: e.puntos, fecha_entrega: e.fecha_entrega, fecha_inicio: e.fecha_inicio, a_tiempo: e.a_tiempo, intentos: e.intentos ?? 1 } : null,
        };
      }),
    });
  },
};
