const { Alumno } = require('../../models');
const AppError = require('../../utils/AppError');
const { paginacion } = require('../../utils/helpers');
const aspirantes = require('../../services/aspirante.service');
const estadosAdmision = require('../../services/estadosAdmision.service');

module.exports = {
  // ?estado=lista  (filtra por estado de la solicitud) · ?q=texto
  async listar(req, res) {
    const { page, limit, skip } = paginacion(req.query);
    const filtro = { estado: 'aspirante' };
    if (typeof req.query.estado === 'string') filtro['solicitud.estado'] = req.query.estado;
    // "por_revisar" agrupa las que tienen documentos esperando revisión
    if (req.query.estado === 'por_revisar') {
      delete filtro['solicitud.estado'];
      filtro.documentos = { $elemMatch: { url: { $exists: true, $ne: null }, estado: 'pendiente' } };
    }
    if (typeof req.query.q === 'string' && req.query.q.trim()) {
      const re = new RegExp(req.query.q.trim().slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filtro.$or = [{ nombre_completo: re }, { folio: re }, { 'medios_contacto.telefono': re }];
    }
    const [datos, total] = await Promise.all([
      Alumno.find(filtro)
        .select('folio nombre_completo solicitud documentos.tipo documentos.estado documentos.url medios_contacto acceso.username acceso.activo createdAt')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .then((l) => l.map(({ documentos, acceso, ...a }) => ({ ...a, tiene_claves: Boolean(acceso?.username), documentos: documentos.map((d) => ({ tipo: d.tipo, estado: d.estado, subido: Boolean(d.url) })) }))),
      Alumno.countDocuments(filtro),
    ]);
    res.json({ datos, total, page, paginas: Math.ceil(total / limit) });
  },

  // KPIs de la pantalla Aspirantes
  async resumen(req, res) {
    const hace7 = new Date(Date.now() - 7 * 864e5);
    const inicioAnio = new Date(new Date().getFullYear(), 0, 1);
    const [porEstado, nuevas, docs, aceptados] = await Promise.all([
      Alumno.aggregate([
        { $match: { estado: { $in: ['aspirante', 'estudiante'] }, 'solicitud.estado': { $exists: true } } },
        { $group: { _id: '$solicitud.estado', total: { $sum: 1 } } },
      ]),
      Alumno.countDocuments({ estado: 'aspirante', createdAt: { $gte: hace7 } }),
      Alumno.aggregate([
        { $match: { estado: 'aspirante' } },
        { $unwind: '$documentos' },
        { $match: { 'documentos.url': { $exists: true, $ne: null }, 'documentos.estado': 'pendiente' } },
        { $group: { _id: '$_id' } },
        { $group: { _id: null, aspirantes: { $sum: 1 } } },
      ]),
      Alumno.countDocuments({ 'solicitud.estado': 'aceptada', 'solicitud.fecha_aceptacion': { $gte: inicioAnio } }),
    ]);
    const docsPendientes = await Alumno.aggregate([
      { $match: { estado: 'aspirante' } },
      { $unwind: '$documentos' },
      { $match: { 'documentos.url': { $exists: true, $ne: null }, 'documentos.estado': 'pendiente' } },
      { $count: 'n' },
    ]);
    res.json({
      por_estado: Object.fromEntries(porEstado.map((e) => [e._id, e.total])),
      nuevas_7_dias: nuevas,
      documentos_por_revisar: docsPendientes[0]?.n ?? 0,
      aspirantes_con_documentos: docs[0]?.aspirantes ?? 0,
      aceptados_anio: aceptados,
    });
  },

  async obtener(req, res) {
    const a = await Alumno.findOne({ _id: req.params.id, estado: { $in: ['aspirante', 'estudiante'] }, 'solicitud.estado': { $exists: true } }).select('+acceso.username').lean();
    if (!a) throw AppError.notFound('Aspirante no encontrado');
    const { acceso, ...resto } = a;
    res.json({
      ...resto,
      tiene_claves: Boolean(acceso?.username),
      clave_expira_en: acceso?.clave_expira_en ?? null,
      condiciones_vigentes: aspirantes.condicionesVigentes(a),
      estado_info: await estadosAdmision.obtener(a.solicitud?.estado),
    });
  },
  // RF07: "en espera", estado configurable o "automatico" (volver al estado que dictan los documentos)
  async cambiarEstado(req, res) {
    res.json(await aspirantes.cambiarEstado(req.params.id, req.body, req.user));
  },

  async generarCredenciales(req, res) {
    res.json(await aspirantes.generarCredenciales(req.params.id, req.user));
  },
  async revisarDocumento(req, res) {
    res.json(await aspirantes.revisarDocumento(req.params.id, req.params.tipo, req.body, req.user));
  },
  async aceptar(req, res) {
    res.json(await aspirantes.aceptar(req.params.id, req.body, req.user));
  },
  async rechazar(req, res) {
    res.json(await aspirantes.rechazar(req.params.id, req.body.motivo, req.user));
  },
};
