// Tareas y exámenes (lado docente). Mismo endpoint; `tipo` decide la forma.
const { Actividad, Examen, Entrega } = require('../../models');
const AppError = require('../../utils/AppError');
const { pick, paginacion } = require('../../utils/helpers');
const { asegurarDocenteDelCurso, filtroCursosVisibles } = require('../../services/permisos');
const calificacion = require('../../services/calificacion.service');
const { esRefS3 } = require('../../services/archivo.service');

const COMUNES = ['titulo', 'instrucciones', 'material_apoyo', 'unidad', 'corte', 'categoria_ponderacion', 'valor_puntos', 'fecha_apertura', 'fecha_limite', 'estado'];
const POR_TIPO = {
  tarea: ['formatos_permitidos', 'aceptar_tardias'],
  examen: ['config_examen', 'preguntas'],
};

// Reglas del examen: opción múltiple con respuesta válida; el valor = suma de puntos de las preguntas.
function prepararExamen(data) {
  if (!data.preguntas) return;
  for (const [i, p] of data.preguntas.entries()) {
    if (p.tipo === 'opcion_multiple') {
      if (!p.opciones?.length || p.opciones.length < 2) throw AppError.badRequest(`Pregunta ${i + 1}: agrega al menos 2 opciones`);
      if (!p.opciones.includes(p.respuesta_correcta)) throw AppError.badRequest(`Pregunta ${i + 1}: la respuesta correcta debe ser una de las opciones`);
    }
  }
  data.valor_puntos = data.preguntas.reduce((s, p) => s + Number(p.puntos || 0), 0);
}

async function cargar(id, user, conRespuestas = false, { editar = false } = {}) {
  const base = await Actividad.findById(id).select('tipo curso_id');
  if (!base) throw AppError.notFound('Actividad no encontrada');
  await asegurarDocenteDelCurso(user, base.curso_id, { editar });
  if (base.tipo === 'examen' && conRespuestas) return Examen.findById(id).select('+preguntas.respuesta_correcta');
  return Actividad.findById(id);
}

module.exports = {
  async listar(req, res) {
    const { page, limit, skip } = paginacion(req.query);
    const delUsuario = {};
    for (const k of ['curso_id', 'tipo', 'corte', 'estado']) if (typeof req.query[k] === 'string') delUsuario[k] = req.query[k];
    const filtro = { $and: [await filtroCursosVisibles(req.user), delUsuario] };
    const [datos, total] = await Promise.all([
      Actividad.find(filtro).sort({ fecha_limite: 1 }).skip(skip).limit(limit),
      Actividad.countDocuments(filtro),
    ]);
    res.json({ datos, total, page, paginas: Math.ceil(total / limit) });
  },

  async obtener(req, res) {
    res.json(await cargar(req.params.id, req.user, true));
  },

  // Acepta `curso_ids` para crear la misma actividad en varios grupos (3A, 3B…): una copia por curso.
  async crear(req, res) {
    const tipo = req.body.tipo;
    if (!POR_TIPO[tipo]) throw AppError.badRequest('tipo debe ser "tarea" o "examen"');
    const cursoIds = req.body.curso_ids?.length ? req.body.curso_ids : [req.body.curso_id];
    if (!cursoIds[0]) throw AppError.badRequest('Indica curso_id o curso_ids');

    const data = pick(req.body, [...COMUNES, ...POR_TIPO[tipo]]);
    if (tipo === 'examen') prepararExamen(data);
    // El material de apoyo debe venir de la carpeta de alguno de los cursos donde se crea
    for (const m of data.material_apoyo || []) {
      if (esRefS3(m.url) && !cursoIds.some((id) => m.url.startsWith(`s3:cursos/${id}/apoyo/`))) {
        throw AppError.forbidden('El material de apoyo no corresponde a este curso');
      }
    }

    const creadas = [];
    for (const cursoId of cursoIds) {
      await asegurarDocenteDelCurso(req.user, cursoId, { editar: true });
      creadas.push(await Actividad.create({ ...data, tipo, curso_id: cursoId, creado_por: req.user._id }));
    }
    res.status(201).json(creadas.length === 1 ? creadas[0] : creadas);
  },

  // El tipo no se cambia: para convertir una tarea en examen se crea una actividad nueva.
  async actualizar(req, res) {
    const act = await cargar(req.params.id, req.user, true, { editar: true });
    if (req.body.tipo && req.body.tipo !== act.tipo) throw AppError.badRequest('No se puede cambiar el tipo; crea una actividad nueva');
    const data = pick(req.body, [...COMUNES, ...POR_TIPO[act.tipo]]);
    if (act.tipo === 'examen') {
      const yaIniciado = await Entrega.exists({ actividad_id: act._id });
      if (yaIniciado && data.preguntas) throw AppError.conflict('Ya hay alumnos que respondieron: no se pueden cambiar las preguntas');
      prepararExamen(data);
    }
    act.set(data);
    await act.save();
    await calificacion.recalcularCurso(act.curso_id);
    res.json(act);
  },

  async eliminar(req, res) {
    const act = await cargar(req.params.id, req.user, false, { editar: true });
    if (await Entrega.exists({ actividad_id: act._id })) {
      throw AppError.conflict('La actividad ya tiene entregas; cámbiala a borrador en lugar de borrarla');
    }
    await act.deleteOne();
    res.status(204).end();
  },
};
