const mongoose = require('mongoose');
const env = require('./env');

// Protección contra NoSQL injection ({"$ne": …} desde el cliente):
//  - Express 5 usa el query parser "simple": ?a[$ne]=x NO se convierte en objeto.
//  - Los filtros de query solo aceptan strings (crud.factory y controladores).
//  - Todo body que llega a una consulta pasa antes por zod.
// No se usa mongoose.set('sanitizeFilter', true) porque también neutraliza los $in/$gte que arma el servidor.
mongoose.set('strictQuery', true);

async function conectar() {
  await mongoose.connect(env.MONGODB_URI, { autoIndex: !env.esProduccion });
  console.log('✅ MongoDB conectado');

  // Las transacciones (aceptar aspirante, validar pagos) requieren replica set.
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hello.setName) {
    console.warn('⚠️  MongoDB no corre como replica set: las transacciones van a fallar. Ver README.');
  }
}

async function desconectar() {
  await mongoose.disconnect();
}

module.exports = { conectar, desconectar };
