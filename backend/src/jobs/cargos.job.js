// Tarea programada: genera colegiaturas del mes y marca cargos vencidos.
// Ejemplo de cron en el servidor (todos los días a las 2:00):
//   0 2 * * * cd /ruta/backend && npm run job:cargos >> logs/cargos.log 2>&1
// Es idempotente: si corre varias veces en el mes no duplica colegiaturas.
const { conectar, desconectar } = require('../config/db');
const cargos = require('../services/cargo.service');

(async () => {
  try {
    await conectar();
    const colegiaturas = await cargos.generarColegiaturas();
    const vencidos = await cargos.marcarVencidos();
    console.log('[job:cargos]', { ...colegiaturas, ...vencidos });
  } catch (err) {
    console.error('[job:cargos] error', err);
    process.exitCode = 1;
  } finally {
    await desconectar();
  }
})();
