const env = require('./config/env');
const { conectar, desconectar } = require('./config/db');
const app = require('./app');

async function iniciar() {
  await conectar();
  const server = app.listen(env.PORT, () => {
    console.log(`🚀 API Kairos en puerto ${env.PORT} (${env.NODE_ENV})`);
    console.log(`   alumnos → ${env.ALUMNOS_HOST} · admin → ${env.ADMIN_HOST}`);
  });

  // Cierre ordenado: deja terminar las peticiones en curso y cierra la conexión a Mongo.
  const cerrar = (senal) => {
    console.log(`${senal} recibido, cerrando…`);
    server.close(async () => {
      await desconectar();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGINT', cerrar);
  process.on('SIGTERM', cerrar);
}

process.on('unhandledRejection', (err) => {
  console.error('unhandledRejection', err);
});

iniciar().catch((err) => {
  console.error('No se pudo iniciar el servidor:', err);
  process.exit(1);
});
