// Periodos escolares por semestre (RF24, RN06).
// Un ciclo escolar (ej. 2026–2027) tiene dos semestres que cubren el año completo, sin huecos:
//   Ago–Ene: 1 de agosto de 2026 al 31 de enero de 2027
//   Feb–Jul: 1 de febrero de 2027 al 31 de julio de 2027
// [POR CONFIRMAR] Fechas oficiales con los socios; Control Escolar puede ajustarlas mientras el periodo no esté cerrado.
// Solo puede haber un periodo activo. Cerrar es irreversible (RN06): el periodo queda como histórico.
const { Periodo } = require('../models');
const AppError = require('../utils/AppError');
const bitacora = require('./bitacora.service');
const escolar = require('./escolar.service');

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const nombreCiclo = (anio) => `${anio}–${anio + 1}`;

/** Año en que empezó el ciclo escolar de una fecha: de agosto en adelante es el ciclo que inicia ese año. */
const anioDelCiclo = (fecha = new Date()) => (fecha.getMonth() >= 7 ? fecha.getFullYear() : fecha.getFullYear() - 1);

/** Los dos semestres de un ciclo (fechas locales a medianoche; el fin es el último día completo). */
function semestresDelCiclo(anio) {
  const ciclo = nombreCiclo(anio);
  return [
    { nombre: `Semestre ${MESES[7]} ${anio}–${MESES[0]} ${anio + 1}`, ciclo, fecha_inicio: new Date(anio, 7, 1), fecha_fin: new Date(anio + 1, 0, 31, 23, 59, 59) },
    { nombre: `Semestre ${MESES[1]}–${MESES[6]} ${anio + 1}`, ciclo, fecha_inicio: new Date(anio + 1, 1, 1), fecha_fin: new Date(anio + 1, 6, 31, 23, 59, 59) },
  ];
}

const mismoDia = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/**
 * Crea los semestres del ciclo que falten (idempotente: no duplica ni toca los existentes).
 * Si hoy cae dentro de uno de ellos y no hay ningún periodo activo, ese queda activo.
 */
async function generarSemestres({ anio = anioDelCiclo() } = {}, user) {
  if (!Number.isInteger(anio) || anio < 2000 || anio > 2100) throw AppError.badRequest('Año de ciclo inválido');
  const existentes = await Periodo.find({ fecha_inicio: { $gte: new Date(anio, 6, 1), $lt: new Date(anio + 1, 6, 1) } }).lean();
  const hayActivo = await Periodo.exists({ estado: 'activo' });
  const hoy = new Date();
  const creados = [];
  let activado = false;
  for (const s of semestresDelCiclo(anio)) {
    if (existentes.some((p) => mismoDia(new Date(p.fecha_inicio), s.fecha_inicio))) continue;
    const enCurso = hoy >= s.fecha_inicio && hoy <= s.fecha_fin;
    const estado = enCurso && !hayActivo && !activado ? 'activo' : 'planeado';
    if (estado === 'activo') activado = true;
    creados.push(await Periodo.create({ ...s, estado }));
  }
  if (creados.length) {
    await bitacora.registrar({ entidad: 'periodo', entidad_id: creados[0]._id, accion: 'periodos_generados', descripcion: `Ciclo ${nombreCiclo(anio)}: ${creados.map((p) => p.nombre).join(', ')}`, user });
  }
  return { ciclo: nombreCiclo(anio), creados };
}

/** Activa un periodo planeado. Si ya hay otro activo, primero hay que cerrarlo (o usar "pasar al siguiente"). */
async function activar(id, user) {
  const p = await Periodo.findById(id);
  if (!p) throw AppError.notFound('Periodo no encontrado');
  if (p.estado !== 'planeado') throw AppError.conflict(`El periodo está ${p.estado}; solo se activa uno planeado`);
  const activo = await Periodo.findOne({ estado: 'activo' });
  if (activo) throw AppError.conflict(`Ya hay un periodo activo (${activo.nombre}). Ciérralo primero o usa "Pasar al siguiente semestre".`);
  p.estado = 'activo';
  await p.save();
  await bitacora.registrar({ entidad: 'periodo', entidad_id: p._id, accion: 'periodo_activado', descripcion: p.nombre, user });
  return p;
}

/** Siguiente periodo después de `actual` (lo genera si aún no existe). */
async function siguienteDe(actual, user) {
  let sig = await Periodo.findOne({ estado: 'planeado', fecha_inicio: { $gt: actual.fecha_inicio } }).sort({ fecha_inicio: 1 });
  if (!sig) {
    await generarSemestres({ anio: anioDelCiclo(new Date(actual.fecha_fin.getTime() + 864e5)) }, user);
    sig = await Periodo.findOne({ estado: 'planeado', fecha_inicio: { $gt: actual.fecha_inicio } }).sort({ fecha_inicio: 1 });
  }
  return sig;
}

/** Cambio de semestre: cierra el periodo activo (RN06, irreversible) y activa el siguiente. */
async function pasarAlSiguiente(user) {
  const actual = await Periodo.findOne({ estado: 'activo' }).sort({ fecha_inicio: -1 });
  if (!actual) throw AppError.conflict('No hay un periodo activo. Activa uno planeado.');
  const sig = await siguienteDe(actual, user);
  if (!sig) throw AppError.conflict('No se encontró el siguiente periodo');
  const cierre = await escolar.cerrarPeriodo(actual._id, user);
  sig.estado = 'activo';
  await sig.save();
  await bitacora.registrar({ entidad: 'periodo', entidad_id: sig._id, accion: 'periodo_activado', descripcion: `${actual.nombre} → ${sig.nombre}`, user });
  return { cerrado: { _id: actual._id, nombre: actual.nombre, ...cierre }, activo: sig };
}

module.exports = { anioDelCiclo, semestresDelCiclo, generarSemestres, activar, pasarAlSiguiente };
