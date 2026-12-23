// Portal alumnos · rol estudiante. TODO se filtra por req.user.id: nunca se acepta alumno_id del cliente.
const { Alumno, Curso, Inscripcion, Actividad, Entrega, Cargo, Pago, Aviso, Examen } = require('../../models');
const AppError = require('../../utils/AppError');
const { asegurarInscrito } = require('../../services/permisos');
const entregas = require('../../services/entrega.service');
const pagos = require('../../services/pago.service');
const reinscripciones = require('../../services/reinscripcion.service');

async function misCursoIds(alumnoId) {
  return Inscripcion.find({ alumno_id: alumnoId, estado: { $ne: 'baja' } }).distinct('curso_id');
}

// Avisos que le tocan al alumno: publicados y vigentes, y de algún segmento al que pertenece (RF16).
//   Aspirante: comunidad, aspirantes.
//   Estudiante: comunidad, alumnos, su grupo, sus cursos, su periodo, su semestre, su situación y nuevo ingreso.
//   Baja temporal / egresado: comunidad, su situación; egresado además "egresados".
async function filtroAvisos(alumnoId) {
  const alumno = await Alumno.findById(alumnoId).select('estado academico');
  const ahora = new Date();
  const vigente = [
    { $or: [{ estado: 'publicado' }, { estado: 'programado', fecha_publicacion: { $lte: ahora } }] },
    { $or: [{ fecha_limite: null }, { fecha_limite: { $gte: ahora } }] },
  ];
  const estado = alumno?.estado;
  const segmentos = [{ 'destinatarios.alcance': 'comunidad' }];
  if (estado === 'aspirante') {
    segmentos.push({ 'destinatarios.alcance': 'aspirantes' });
  } else {
    segmentos.push({ 'destinatarios.alcance': 'situacion', 'destinatarios.situaciones': estado });
    if (estado === 'egresado') segmentos.push({ 'destinatarios.alcance': 'egresados' });
    if (estado === 'estudiante') {
      const ac = alumno.academico || {};
      const cursoIds = await misCursoIds(alumnoId);
      segmentos.push({ 'destinatarios.alcance': 'alumnos' }, { 'destinatarios.alcance': 'curso', 'destinatarios.ids': { $in: cursoIds } });
      if (ac.grupo_actual_id) segmentos.push({ 'destinatarios.alcance': 'grupo', 'destinatarios.ids': ac.grupo_actual_id });
      if (ac.periodo_actual_id) segmentos.push({ 'destinatarios.alcance': 'periodo', 'destinatarios.ids': ac.periodo_actual_id });
      if (ac.nivel_actual) segmentos.push({ 'destinatarios.alcance': 'semestre', 'destinatarios.niveles': ac.nivel_actual });
      if (await esNuevoIngreso(alumnoId, ac)) segmentos.push({ 'destinatarios.alcance': 'nuevo_ingreso' });
    }
  }
  return { $and: [...vigente, { $or: segmentos }] };
}

// Nuevo ingreso = está en su primer periodo. Alumnos aceptados antes de guardar periodo_ingreso_id:
// se considera nuevo ingreso si solo tiene inscripciones de un periodo.
async function esNuevoIngreso(alumnoId, ac) {
  if (ac.periodo_ingreso_id) return Boolean(ac.periodo_actual_id && String(ac.periodo_ingreso_id) === String(ac.periodo_actual_id));
  return (await Inscripcion.distinct('periodo_id', { alumno_id: alumnoId })).length <= 1;
}

// Calificaciones visibles para el alumno: solo las publicadas.
function soloPublicadas(insc) {
  const o = insc.toObject();
  o.calificaciones = o.calificaciones.filter((c) => c.estado === 'publicada');
  return o;
}

module.exports = {
  async expediente(req, res) {
    const a = await Alumno.findById(req.user.id)
      .select('matricula folio nombre_completo edad expediente medios_contacto contacto_emergencia academico documentos.tipo documentos.estado documentos.url')
      .populate('academico.grupo_actual_id', 'nombre nivel')
      .populate('academico.periodo_actual_id', 'nombre');
    res.json(a);
  },

  async misCursos(req, res) {
    const insc = await Inscripcion.find({ alumno_id: req.user.id, estado: { $ne: 'baja' } })
      .select('curso_id estado calificaciones resumen periodo_id')
      .populate({
        path: 'curso_id',
        select: 'materia_id docente_id horario aula_virtual_url visible',
        match: { visible: true },
        populate: [{ path: 'materia_id', select: 'nombre clave imagen_url' }, { path: 'docente_id', select: 'nombre_completo' }],
      })
      .populate('periodo_id', 'nombre estado fecha_inicio fecha_fin');
    res.json(insc.filter((i) => i.curso_id).map(soloPublicadas));
  },

  // Pantalla "Materia": info del curso + material publicado + actividades + mi avance
  async detalleCurso(req, res) {
    const insc = await asegurarInscrito(req.user.id, req.params.cursoId);
    const curso = await Curso.findOne({ _id: req.params.cursoId, visible: true })
      .populate('materia_id', 'nombre clave descripcion imagen_url')
      .populate('docente_id', 'nombre_completo email')
      .populate('periodo_id', 'nombre fecha_inicio fecha_fin');
    if (!curso) throw AppError.notFound('Curso no disponible');
    const ahora = new Date();
    const material = curso.material.filter((m) => m.estado === 'publicado' || (m.estado === 'programado' && m.fecha_publicacion <= ahora));
    const actividades = await Actividad.find({ curso_id: curso._id, estado: 'publicada' })
      .select('tipo titulo instrucciones material_apoyo unidad corte categoria_ponderacion valor_puntos fecha_apertura fecha_limite formatos_permitidos aceptar_tardias config_examen')
      .sort({ fecha_limite: 1 });
    const { material: _m, ...info } = curso.toObject();
    res.json({ curso: info, material, actividades, inscripcion: soloPublicadas(insc) });
  },

  // Calendario / dashboard: actividades de TODAS mis materias. ?desde=&hasta=
  async misActividades(req, res) {
    const filtro = { curso_id: { $in: await misCursoIds(req.user.id) }, estado: 'publicada' };
    if (typeof req.query.desde === 'string') filtro.fecha_limite = { $gte: new Date(req.query.desde) };
    if (typeof req.query.hasta === 'string') filtro.fecha_limite = { ...filtro.fecha_limite, $lte: new Date(req.query.hasta) };
    const actividades = await Actividad.find(filtro)
      .select('tipo titulo curso_id corte fecha_apertura fecha_limite valor_puntos')
      .populate({ path: 'curso_id', select: 'materia_id', populate: { path: 'materia_id', select: 'nombre' } })
      .sort({ fecha_limite: 1 });
    const mias = await Entrega.find({ alumno_id: req.user.id, actividad_id: { $in: actividades.map((a) => a._id) } }).select('actividad_id estado');
    const estadoPorAct = new Map(mias.map((e) => [String(e.actividad_id), e.estado]));
    res.json(actividades.map((a) => ({ ...a.toJSON(), mi_estado: estadoPorAct.get(String(a._id)) || 'pendiente' })));
  },

  async entregarTarea(req, res) {
    res.status(201).json(await entregas.entregarTarea(req.user.id, req.params.id, req.body.archivos));
  },
  async iniciarExamen(req, res) {
    res.status(201).json(await entregas.iniciarExamen(req.user.id, req.params.id));
  },
  async enviarExamen(req, res) {
    res.json(await entregas.enviarExamen(req.user.id, req.params.id, req.body.respuestas));
  },

  // Mis entregas de un curso. Los puntos de un examen se muestran hasta que cierra (si así se configuró).
  async misEntregas(req, res) {
    await asegurarInscrito(req.user.id, req.params.cursoId);
    const lista = await Entrega.find({ alumno_id: req.user.id, curso_id: req.params.cursoId })
      .select('-respuestas.calificada_auto')
      .populate('actividad_id', 'tipo titulo fecha_limite config_examen.mostrar_resultados_al_cerrar');
    const ahora = new Date();
    res.json(
      lista.map((e) => {
        const o = e.toObject();
        const act = e.actividad_id;
        const ocultar = act?.tipo === 'examen' && (ahora <= act.fecha_limite || act.config_examen?.mostrar_resultados_al_cerrar === false);
        if (ocultar) {
          delete o.puntos;
          o.respuestas = o.respuestas?.map(({ pregunta_id, respuesta }) => ({ pregunta_id, respuesta }));
        }
        return o;
      })
    );
  },

  // Resultado de un examen ya cerrado, con respuestas correctas (si el docente lo permite)
  async resultadoExamen(req, res) {
    const entrega = await Entrega.findOne({ _id: req.params.id, alumno_id: req.user.id });
    if (!entrega) throw AppError.notFound();
    const examen = await Examen.findById(entrega.actividad_id).select('+preguntas.respuesta_correcta');
    if (!examen) throw AppError.notFound();
    if (new Date() <= examen.fecha_limite || !examen.config_examen.mostrar_resultados_al_cerrar) {
      throw AppError.forbidden('Los resultados aún no están disponibles');
    }
    res.json({ puntos: entrega.puntos, valor: examen.valor_puntos, preguntas: examen.preguntas, respuestas: entrega.respuestas });
  },

  async materialVisto(req, res) {
    const insc = await asegurarInscrito(req.user.id, req.params.cursoId, { editar: true });
    const existente = insc.avance_material.find((m) => String(m.material_id) === req.params.materialId);
    if (existente) {
      existente.porcentaje_visto = Math.max(existente.porcentaje_visto || 0, req.body.porcentaje_visto);
      existente.fecha = new Date();
    } else {
      insc.avance_material.push({ material_id: req.params.materialId, porcentaje_visto: req.body.porcentaje_visto, fecha: new Date() });
    }
    await insc.save();
    res.json({ ok: true });
  },

  async misCalificaciones(req, res) {
    const insc = await Inscripcion.find({ alumno_id: req.user.id })
      .select('curso_id periodo_id estado calificaciones calificacion_final extraordinario resumen')
      .populate({ path: 'curso_id', select: 'materia_id', populate: { path: 'materia_id', select: 'nombre clave nivel' } })
      .populate('periodo_id', 'nombre estado');
    res.json(insc.map(soloPublicadas));
  },

  // ---------- Pagos ----------
  async misCargos(req, res) {
    const filtro = { alumno_id: req.user.id, estado: { $ne: 'cancelado' } };
    if (typeof req.query.estado === 'string') filtro.estado = req.query.estado;
    res.json(await Cargo.find(filtro).sort({ fecha_vencimiento: 1 }));
  },
  async misPagos(req, res) {
    res.json(await Pago.find({ alumno_id: req.user.id }).select('-pasarela -registrado_por').sort({ fecha_pago: -1 }));
  },
  async checkout(req, res) {
    res.status(201).json(await pagos.crearCheckout(req.user.id, req.body.cargo_ids));
  },

  // ---------- Reinscripción (HU11, RN04) ----------
  async miReinscripcion(req, res) {
    res.json(await reinscripciones.resumenAlumno(req.user.id));
  },
  async solicitarReinscripcion(req, res) {
    res.status(201).json(await reinscripciones.solicitar(req.user.id, req.body));
  },
  async cancelarReinscripcion(req, res) {
    res.json(await reinscripciones.cancelar(req.user.id, req.params.id));
  },

  // ---------- Avisos ----------
  async misAvisos(req, res) {
    const filtro = await filtroAvisos(req.user.id);
    const avisos = await Aviso.find(filtro).select('-autor_id').sort({ fecha_publicacion: -1 }).limit(100).lean();
    // Una sola consulta extra para saber en cuáles ya reaccioné (sin traer las listas completas)
    const mios = await Aviso.find({ _id: { $in: avisos.map((a) => a._id) }, enterados: req.user._id }).distinct('_id');
    const set = new Set(mios.map(String));
    res.json(avisos.map((a) => ({ ...a, yo_enterado: set.has(String(a._id)) })));
  },
  // PUT marca "Enterado", DELETE lo quita. Idempotentes y atómicos (el contador nunca se descuadra).
  async marcarEnterado(req, res) {
    const aviso = await Aviso.findOne({ $and: [{ _id: req.params.id }, await filtroAvisos(req.user.id)] }).select('_id');
    if (!aviso) throw AppError.notFound('Aviso no encontrado');
    const quitar = req.method === 'DELETE';
    await Aviso.updateOne(
      quitar ? { _id: aviso._id, enterados: req.user._id } : { _id: aviso._id, enterados: { $ne: req.user._id } },
      quitar ? { $pull: { enterados: req.user._id }, $inc: { total_enterados: -1 } } : { $addToSet: { enterados: req.user._id }, $inc: { total_enterados: 1 } }
    );
    const { total_enterados } = await Aviso.findById(aviso._id).select('total_enterados').lean();
    res.json({ yo_enterado: !quitar, total_enterados });
  },
};
