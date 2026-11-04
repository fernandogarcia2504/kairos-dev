const { Alumno, Cargo, Pago } = require('../../models');
const AppError = require('../../utils/AppError');
const { pick, paginacion } = require('../../utils/helpers');
const pagos = require('../../services/pago.service');
const cargosSrv = require('../../services/cargo.service');
const bitacora = require('../../services/bitacora.service');

const escapar = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const listarCon = (Model, filtrosPermitidos, orden) => async (req, res) => {
  const { page, limit, skip } = paginacion(req.query);
  const filtro = {};
  for (const k of filtrosPermitidos) if (typeof req.query[k] === 'string') filtro[k] = req.query[k];
  // ?q= busca por nombre o matrícula del alumno (y folio de recibo en pagos)
  if (typeof req.query.q === 'string' && req.query.q.trim()) {
    const re = new RegExp(escapar(req.query.q.trim().slice(0, 60)), 'i');
    const ids = await Alumno.find({ $or: [{ nombre_completo: re }, { matricula: re }, { folio: re }] }).limit(200).distinct('_id');
    filtro.$or = [{ alumno_id: { $in: ids } }, ...(Model === Pago ? [{ folio_recibo: re }, { referencia: re }] : [])];
  }
  if (typeof req.query.desde === 'string' || typeof req.query.hasta === 'string') {
    const campo = Model === Pago ? 'fecha_pago' : 'fecha_vencimiento';
    filtro[campo] = {};
    if (req.query.desde) filtro[campo].$gte = new Date(req.query.desde);
    if (req.query.hasta) filtro[campo].$lte = new Date(req.query.hasta);
  }
  const [datos, total] = await Promise.all([
    Model.find(filtro)
      .sort(orden)
      .skip(skip)
      .limit(limit)
      .populate('alumno_id', 'nombre_completo matricula')
      .populate(Model === Pago ? [{ path: 'cargos.cargo_id', select: 'descripcion monto descuento monto_pagado fecha_vencimiento estado' }] : []),
    Model.countDocuments(filtro),
  ]);
  res.json({ datos, total, page, paginas: Math.ceil(total / limit) });
};

module.exports = {
  // ---------- Cargos ----------
  listarCargos: listarCon(Cargo, ['alumno_id', 'estado', 'concepto_id', 'periodo_id'], { fecha_vencimiento: -1 }),

  async crearCargo(req, res) {
    const data = pick(req.body, ['alumno_id', 'concepto_id', 'descripcion', 'periodo_id', 'monto', 'descuento', 'fecha_vencimiento']);
    const cargo = await Cargo.create({ ...data, origen: 'admin', creado_por: req.user._id });
    await bitacora.registrar({ entidad: 'cargo', entidad_id: cargo._id, alumno_id: cargo.alumno_id, accion: 'cargo_creado', descripcion: `${cargo.descripcion} · $${cargo.monto}`, user: req.user });
    res.status(201).json(cargo);
  },

  async actualizarCargo(req, res) {
    const cargo = await Cargo.findById(req.params.id);
    if (!cargo) throw AppError.notFound();
    if (cargo.monto_pagado > 0) throw AppError.conflict('El cargo ya tiene pagos aplicados');
    const data = pick(req.body, ['descripcion', 'monto', 'descuento', 'fecha_vencimiento']);
    const antes = pick(cargo.toObject(), Object.keys(data));
    cargo.set(data);
    cargo.estado = pagos.estadoCargo(cargo);
    await cargo.save();
    await bitacora.registrar({ entidad: 'cargo', entidad_id: cargo._id, alumno_id: cargo.alumno_id, accion: 'cargo_actualizado', user: req.user, cambios: bitacora.diferencias(antes, data) });
    res.json(cargo);
  },

  async cancelarCargo(req, res) {
    res.json(await cargosSrv.cancelar(req.params.id, req.body.motivo, req.user));
  },

  // ---------- Pagos ----------
  listarPagos: listarCon(Pago, ['alumno_id', 'estado', 'metodo'], { fecha_pago: -1 }),

  async obtenerPago(req, res) {
    const p = await Pago.findById(req.params.id).populate('alumno_id', 'nombre_completo matricula').populate('cargos.cargo_id');
    if (!p) throw AppError.notFound();
    res.json(p);
  },

  async registrarPago(req, res) {
    res.status(201).json(await pagos.registrarManual(req.body, req.user));
  },
  async validarPago(req, res) {
    res.json(await pagos.validar(req.params.id, req.user));
  },
  async rechazarPago(req, res) {
    res.json(await pagos.rechazar(req.params.id, req.body.motivo, req.user));
  },
};
