// Indicadores del "Resumen del negocio" (dashboard de administración).
// Todo sale de agregaciones sobre pagos, cargos, alumnos e inscripciones; nada se guarda aparte.
const env = require('../config/env');
const { Alumno, Pago, Cargo, Curso, Aviso, Periodo, Inscripcion, ConceptoPago } = require('../models');

const DIA = 864e5;
const r2 = (n) => Math.round((n ?? 0) * 100) / 100;
const pct = (a, b) => (b ? r2((a / b) * 100) : null);
const saldoExpr = { $max: [0, { $subtract: [{ $subtract: ['$monto', { $ifNull: ['$descuento', 0] }] }, { $ifNull: ['$monto_pagado', 0] }] }] };

function rangoMes(mes) {
  const [y, m] = (mes && /^\d{4}-\d{2}$/.test(mes) ? mes : new Date().toISOString().slice(0, 7)).split('-').map(Number);
  return { ini: new Date(y, m - 1, 1), fin: new Date(y, m, 1), y, m };
}

async function ingresos(ini, fin) {
  const r = await Pago.aggregate([
    { $match: { estado: 'validado', fecha_pago: { $gte: ini, $lt: fin } } },
    { $group: { _id: '$metodo', total: { $sum: '$monto' } } },
  ]);
  const por = Object.fromEntries(r.map((x) => [x._id, x.total]));
  return { total: r.reduce((s, x) => s + x.total, 0), por };
}

// Alumnos con cargos vencidos hace más de `dias` días (para "Adeudos" y para el recordatorio)
async function morosos(dias = 30, limite = 0) {
  const corte = new Date(Date.now() - dias * DIA);
  const pipeline = [
    { $match: { estado: 'vencido', fecha_vencimiento: { $lt: corte } } },
    { $project: { alumno_id: 1, descripcion: 1, fecha_vencimiento: 1, saldo: saldoExpr } },
    { $match: { saldo: { $gt: 0 } } },
    { $sort: { fecha_vencimiento: 1 } },
    { $group: { _id: '$alumno_id', total: { $sum: '$saldo' }, cargos: { $sum: 1 }, mas_antiguo: { $first: '$fecha_vencimiento' }, conceptos: { $push: '$descripcion' } } },
    { $sort: { total: -1, mas_antiguo: 1 } },
    { $lookup: { from: 'alumnos', localField: '_id', foreignField: '_id', as: 'a', pipeline: [{ $project: { nombre_completo: 1, matricula: 1, medios_contacto: 1, 'academico.grupo_actual_id': 1 } }] } },
    { $unwind: '$a' },
    { $lookup: { from: 'grupos', localField: 'a.academico.grupo_actual_id', foreignField: '_id', as: 'g', pipeline: [{ $project: { nombre: 1 } }] } },
  ];
  if (limite) pipeline.push({ $limit: limite });
  const r = await Cargo.aggregate(pipeline);
  return r.map((x) => ({
    alumno_id: x._id,
    nombre_completo: x.a.nombre_completo,
    matricula: x.a.matricula,
    contacto: x.a.medios_contacto,
    grupo: x.g[0]?.nombre ?? null,
    total: r2(x.total),
    cargos: x.cargos,
    concepto: x.cargos > 1 ? `${x.cargos} cargos` : x.conceptos[0]?.split(' · ')[0],
    dias: Math.floor((Date.now() - new Date(x.mas_antiguo)) / DIA),
  }));
}

async function inicioCiclo() {
  const activo = (await Periodo.findOne({ estado: 'activo' }).sort({ fecha_inicio: -1 }).lean()) ?? (await Periodo.findOne().sort({ fecha_inicio: -1 }).lean());
  if (!activo) return { inicio: new Date(new Date().getFullYear(), 0, 1), periodo: null, ciclo: null };
  const primero = await Periodo.findOne({ ciclo: activo.ciclo }).sort({ fecha_inicio: 1 }).lean();
  return { inicio: primero.fecha_inicio, periodo: activo, ciclo: activo.ciclo };
}

async function resumen(mes) {
  const { ini, fin, y, m } = rangoMes(mes);
  const ahora = new Date();
  const { inicio: cicloIni, periodo, ciclo } = await inicioCiclo();

  const [actual, anterior, serie, porCobrarR, proxVence, matricula, nuevos, bajas, deudores, pendientesPago, docsPend, sinDocente, avisosVencen] = await Promise.all([
    ingresos(ini, fin),
    ingresos(new Date(y, m - 2, 1), ini),
    // Pagos de los últimos 6 meses; se agrupan por mes abajo con la hora local del servidor (igual que rangoMes).
    Pago.find({ estado: 'validado', fecha_pago: { $gte: new Date(y, m - 6, 1), $lt: fin } }).select('fecha_pago monto').lean(),
    Cargo.aggregate([
      { $match: { estado: { $in: ['pendiente', 'vencido'] }, fecha_vencimiento: { $lt: fin } } },
      { $project: { alumno_id: 1, saldo: saldoExpr } },
      { $group: { _id: null, total: { $sum: '$saldo' }, alumnos: { $addToSet: '$alumno_id' } } },
    ]),
    Cargo.findOne({ estado: 'pendiente', fecha_vencimiento: { $gte: ahora } }).sort({ fecha_vencimiento: 1 }).select('fecha_vencimiento').lean(),
    Alumno.countDocuments({ estado: 'estudiante' }),
    Alumno.countDocuments({ estado: 'estudiante', 'solicitud.fecha_aceptacion': { $gte: cicloIni } }),
    Alumno.countDocuments({ estado: { $in: ['baja', 'baja_temporal'] }, updatedAt: { $gte: cicloIni } }),
    morosos(30),
    Pago.countDocuments({ estado: 'por_validar' }),
    Alumno.aggregate([
      { $match: { estado: 'aspirante' } },
      { $unwind: '$documentos' },
      { $match: { 'documentos.url': { $exists: true, $ne: null }, 'documentos.estado': 'pendiente' } },
      { $count: 'n' },
    ]),
    Curso.countDocuments({ estado: 'activo', $or: [{ docente_id: null }, { docente_id: { $exists: false } }] }),
    Aviso.countDocuments({ estado: { $in: ['publicado', 'programado'] }, fecha_limite: { $gte: ahora, $lte: new Date(ahora.getTime() + 7 * DIA) } }),
  ]);

  // Serie de los últimos 6 meses (rellena con 0 los meses sin pagos)
  const claveMes = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const mapa = {};
  for (const p of serie) mapa[claveMes(new Date(p.fecha_pago))] = (mapa[claveMes(new Date(p.fecha_pago))] ?? 0) + p.monto;
  const meses = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(y, m - 6 + i, 1);
    return { mes: claveMes(d), total: r2(mapa[claveMes(d)] ?? 0) };
  });

  // Embudo de admisión del ciclo
  const conceptosInsc = await ConceptoPago.find({ tipo: 'inscripcion' }).distinct('_id');
  const [embudo] = await Alumno.aggregate([
    { $match: { createdAt: { $gte: cicloIni } } },
    {
      $group: {
        _id: null,
        iniciados: { $sum: 1 },
        enviadas: { $sum: { $cond: [{ $ifNull: ['$solicitud.fecha_envio', false] }, 1, 0] } },
        completos: { $sum: { $cond: [{ $or: [{ $in: ['$solicitud.estado', ['lista', 'aceptada']] }, { $eq: ['$estado', 'estudiante'] }] }, 1, 0] } },
        aceptados: { $sum: { $cond: [{ $or: [{ $eq: ['$solicitud.estado', 'aceptada'] }, { $eq: ['$estado', 'estudiante'] }] }, 1, 0] } },
        ids: { $push: '$_id' },
      },
    },
  ]);
  const pagaronInscripcion = embudo
    ? (await Cargo.distinct('alumno_id', { alumno_id: { $in: embudo.ids }, concepto_id: { $in: conceptosInsc }, estado: 'pagado' })).length
    : 0;

  // Salud académica del periodo activo
  const [salud] = periodo
    ? await Inscripcion.aggregate([
        { $match: { periodo_id: periodo._id, estado: { $ne: 'baja' } } },
        {
          $group: {
            _id: null,
            promedio: { $avg: '$resumen.promedio_actual' },
            asistencia: { $avg: '$resumen.porcentaje_asistencia' },
            enRiesgo: { $addToSet: { $cond: [{ $eq: ['$resumen.riesgo', 'en_riesgo'] }, '$alumno_id', null] } },
          },
        },
      ])
    : [];

  const enRiesgo = (salud?.enRiesgo ?? []).filter(Boolean).length;
  const porCobrar = porCobrarR[0] ?? { total: 0, alumnos: [] };
  const morosidadMonto = deudores.reduce((s, d) => s + d.total, 0);

  return {
    mes: `${y}-${String(m).padStart(2, '0')}`,
    actualizado: ahora,
    ciclo,
    kpis: {
      ingresos_mes: r2(actual.total),
      ingresos_variacion: anterior.total ? r2(((actual.total - anterior.total) / anterior.total) * 100) : null,
      por_cobrar: r2(porCobrar.total),
      por_cobrar_alumnos: porCobrar.alumnos.length,
      proximo_vencimiento: proxVence?.fecha_vencimiento ?? null,
      morosidad: pct(deudores.length, matricula),
      morosidad_monto: r2(morosidadMonto),
      matricula_activa: matricula,
      nuevos_ciclo: nuevos,
    },
    ingresos_por_mes: meses,
    meta_mensual: env.META_INGRESOS_MENSUAL ?? null,
    cobranza_por_metodo: ['en_linea', 'transferencia', 'efectivo'].map((k) => ({ metodo: k, total: r2(actual.por[k] ?? 0), porcentaje: pct(actual.por[k] ?? 0, actual.total) ?? 0 })),
    pendientes: {
      pagos_por_validar: pendientesPago,
      documentos_por_revisar: docsPend[0]?.n ?? 0,
      cursos_sin_docente: sinDocente,
      avisos_por_vencer: avisosVencen,
    },
    embudo: {
      iniciados: embudo?.iniciados ?? 0,
      enviadas: embudo?.enviadas ?? 0,
      completos: embudo?.completos ?? 0,
      aceptados: embudo?.aceptados ?? 0,
      pagaron_inscripcion: pagaronInscripcion,
    },
    adeudos: { total_alumnos: deudores.length, top: deudores.slice(0, 4).map(({ contacto: _c, ...d }) => d) },
    salud: {
      promedio_general: salud?.promedio != null ? r2(salud.promedio) : null,
      alumnos_en_riesgo: enRiesgo,
      porcentaje_riesgo: pct(enRiesgo, matricula),
      retencion: pct(matricula, matricula + bajas),
      bajas,
      asistencia_promedio: salud?.asistencia != null ? r2(salud.asistencia) : null,
    },
  };
}

module.exports = { resumen, morosos };
