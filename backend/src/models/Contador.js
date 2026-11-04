// Secuencias atómicas (folios de aspirante, folios de recibo).
const { Schema, model } = require('mongoose');

const contadorSchema = new Schema({ _id: String, valor: { type: Number, default: 0 } }, { versionKey: false });
const Contador = model('Contador', contadorSchema, 'contadores');

async function siguiente(nombre, session) {
  const doc = await Contador.findOneAndUpdate(
    { _id: nombre },
    { $inc: { valor: 1 } },
    { upsert: true, returnDocument: 'after', session }
  );
  return doc.valor;
}

module.exports = { Contador, siguiente };
