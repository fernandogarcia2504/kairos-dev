const { Bitacora } = require('../models');

// actor: req.user ({ tipo, id, rol }) o null para acciones del sistema.
function actorDe(user) {
  if (!user) return { tipo: 'sistema' };
  return { tipo: user.tipo, id: user._id ?? user.id, rol: user.rol };
}

async function registrar({ entidad, entidad_id, alumno_id, accion, descripcion, user, cambios, motivo }, session) {
  await Bitacora.create(
    [{ entidad, entidad_id, alumno_id, accion, descripcion, actor: actorDe(user), cambios, motivo }],
    { session }
  );
}

// Solo los campos que cambiaron, para no llenar la bitácora de ruido.
function diferencias(antes = {}, despues = {}) {
  const a = {};
  const d = {};
  for (const k of Object.keys(despues)) {
    if (JSON.stringify(antes[k]) !== JSON.stringify(despues[k])) {
      a[k] = antes[k];
      d[k] = despues[k];
    }
  }
  return Object.keys(d).length ? { antes: a, despues: d } : null;
}

module.exports = { registrar, diferencias, actorDe };
