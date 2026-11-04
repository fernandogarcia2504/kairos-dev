// Estudiantes (ficha, expediente, baja, mover). Solo admin modifica o borra expedientes, con bitácora.
const { Alumno, Inscripcion, Cargo, Pago, Bitacora, Personal } = require('../../models');
const AppError = require('../../utils/AppError');
const { pick, paginacion } = require('../../utils/helpers');
const bitacora = require('../../services/bitacora.service');
const escolar = require('../../services/escolar.service');

const EDITABLES = ['nombre_completo', 'expediente', 'medios_contacto', 'contacto_emergencia'];

async function estudiante(id) {
  const a = await Alumno.findOne({ _id: id, estado: { $ne: 'aspirante' } });
  if (!a) throw AppError.notFound('Estudiante no encontrado');
  return a;
}

module.exports = {
  // ?estado=estudiante&grupo_id=…&q=texto
  async listar(req, res) {
    const { page, limit, skip } = paginacion(req.query);
    const filtro = { estado: typeof req.query.estado === 'string' ? req.query.estado : 'estudiante' };
    if (filtro.estado === 'aspirante') throw AppError.badRequest('Usa /aspirantes');
    if (typeof req.query.grupo_id === 'string') filtro['academico.grupo_actual_id'] = req.query.grupo_id;
    if (typeof req.query.q === 'string' && req.query.q.trim()) {
      // Búsqueda parcial ("Fern", "A0164") por nombre, matrícula o folio
      const re = new RegExp(req.query.q.trim().slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filtro.$or = [{ nombre_completo: re }, { matricula: re }, { folio: re }];
    }
    const [datos, total] = await Promise.all([
      Alumno.find(filtro).select('matricula nombre_completo estado academico medios_contacto').populate('academico.grupo_actual_id', 'nombre').sort({ nombre_completo: 1 }).skip(skip).limit(limit),
      Alumno.countDocuments(filtro),
    ]);
    res.json({ datos, total, page, paginas: Math.ceil(total / limit) });
  },

  // Ficha completa: expediente + historial académico + pagos
  async ficha(req, res) {
    const alumno = await estudiante(req.params.id);
    await alumno.populate([
      { path: 'academico.grupo_actual_id', select: 'nombre nivel' },
      { path: 'academico.periodo_actual_id', select: 'nombre ciclo fecha_inicio fecha_fin estado' },
    ]);
    const [inscripciones, cargos, pagos] = await Promise.all([
      Inscripcion.find({ alumno_id: alumno._id })
        .populate({ path: 'curso_id', select: 'materia_id docente_id periodo_id', populate: [{ path: 'materia_id', select: 'nombre clave nivel' }, { path: 'docente_id', select: 'nombre_completo' }] })
        .populate('periodo_id', 'nombre ciclo fecha_inicio fecha_fin estado')
        .select('-avance_material'),
      Cargo.find({ alumno_id: alumno._id }).sort({ fecha_vencimiento: -1 }),
      Pago.find({ alumno_id: alumno._id }).sort({ fecha_pago: -1 }),
    ]);
    const pagado = cargos.reduce((s, c) => s + (c.monto_pagado || 0), 0);
    const pendiente = cargos.filter((c) => c.estado !== 'cancelado').reduce((s, c) => s + c.saldo, 0);
    res.json({ alumno, inscripciones, cargos, pagos, totales: { pagado, pendiente } });
  },

  async actualizar(req, res) {
    const alumno = await estudiante(req.params.id);
    const data = pick(req.body, EDITABLES);
    const antes = pick(alumno.toObject(), Object.keys(data));
    alumno.set(data);
    await alumno.save();
    const cambios = bitacora.diferencias(antes, pick(alumno.toObject(), Object.keys(data)));
    if (cambios) {
      await bitacora.registrar({ entidad: 'alumno', entidad_id: alumno._id, alumno_id: alumno._id, accion: 'expediente_actualizado', user: req.user, cambios, motivo: req.body.motivo });
    }
    res.json(alumno);
  },

  // Baja o egreso (no borra nada; corta el acceso)
  async cambiarEstado(req, res) {
    const { estado, motivo } = req.body;
    if (!['estudiante', 'baja', 'egresado'].includes(estado)) throw AppError.badRequest('Estado inválido');
    if (!motivo) throw AppError.badRequest('Indica el motivo');
    const alumno = await estudiante(req.params.id);
    const antes = alumno.estado;
    alumno.estado = estado;
    alumno.set('acceso.activo', estado === 'estudiante');
    await alumno.save();
    if (estado === 'baja') await Inscripcion.updateMany({ alumno_id: alumno._id, estado: 'cursando' }, { $set: { estado: 'baja' } });
    await bitacora.registrar({ entidad: 'alumno', entidad_id: alumno._id, alumno_id: alumno._id, accion: 'estado_cambiado', user: req.user, cambios: { antes, despues: estado }, motivo });
    res.json({ estado: alumno.estado });
  },

  async mover(req, res) {
    res.json(await escolar.moverEstudiantes(req.body, req.user));
  },

  async historial(req, res) {
    const eventos = await Bitacora.find({ alumno_id: req.params.id }).sort({ fecha: -1 }).limit(200).lean();
    // Nombre de quien hizo cada acción (personal) para mostrarlo en la bitácora
    const ids = [...new Set(eventos.filter((e) => e.actor?.tipo === 'personal' && e.actor.id).map((e) => String(e.actor.id)))];
    const nombres = Object.fromEntries((await Personal.find({ _id: { $in: ids } }).select('nombre_completo').lean()).map((p) => [String(p._id), p.nombre_completo]));
    res.json(eventos.map((e) => ({ ...e, actor: { ...e.actor, nombre: e.actor?.tipo === 'personal' ? nombres[String(e.actor.id)] : e.actor?.tipo === 'alumno' ? 'Aspirante' : 'Sistema' } })));
  },

  // Borrado definitivo: solo admin, y solo si no tiene historial académico ni pagos.
  async eliminar(req, res) {
    const alumno = await Alumno.findById(req.params.id);
    if (!alumno) throw AppError.notFound();
    if ((await Inscripcion.exists({ alumno_id: alumno._id })) || (await Pago.exists({ alumno_id: alumno._id }))) {
      throw AppError.conflict('Tiene historial académico o pagos: usa baja en lugar de borrar');
    }
    await Cargo.deleteMany({ alumno_id: alumno._id });
    await alumno.deleteOne();
    await bitacora.registrar({ entidad: 'alumno', entidad_id: alumno._id, accion: 'alumno_eliminado', user: req.user, cambios: { antes: alumno.toObject() }, motivo: req.body?.motivo });
    res.status(204).end();
  },
};
