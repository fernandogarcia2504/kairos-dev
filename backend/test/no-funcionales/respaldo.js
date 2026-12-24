// Prueba de respaldo y restauración de la base (RNF1). No toca la BD real: MongoDB en memoria con datos ficticios.
// Requiere las herramientas de MongoDB (mongodump y mongorestore) en el PATH: brew install mongodb-database-tools
// Uso: cd backend && npm run prueba:respaldo
// Hace exactamente lo que se haría en producción: mongodump --archive --gzip → borrar la BD → mongorestore,
// y verifica que cada colección vuelva con los mismos documentos (conteo y huella SHA-256) e índices.
const h = require('../helpers');
const mongoose = require('mongoose');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, execFile } = require('node:child_process');
const { promisify } = require('node:util');
// Asíncrono a propósito: mongod (en memoria) escribe su log en una tubería que Node debe seguir leyendo;
// con execFileSync la tubería se llena y mongorestore se queda esperando para siempre.
const correr = promisify(execFile);

const BD = 'kairos_respaldo';

function herramienta(nombre) {
  try {
    execFileSync(nombre, ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

async function huellas(db) {
  const res = {};
  for (const c of await db.listCollections().toArray()) {
    const col = db.collection(c.name);
    const docs = await col.find().sort({ _id: 1 }).toArray();
    const indices = (await col.indexes()).map((i) => i.name).sort();
    res[c.name] = { n: docs.length, sha: crypto.createHash('sha256').update(JSON.stringify(docs)).digest('hex').slice(0, 16), indices: indices.join(',') };
  }
  return res;
}

(async () => {
  if (!herramienta('mongodump') || !herramienta('mongorestore')) {
    console.error('✖ Faltan mongodump/mongorestore. Instálalos con: brew install mongodb-database-tools');
    process.exit(1);
  }
  await h.conectar(BD);
  // Datos ficticios con relaciones, fechas, decimales y subdocumentos
  const esc = await h.escenarioEscolar();
  await h.crearConcepto();
  for (let i = 0; i < 200; i++) {
    const e = await h.crearEstudiante({ academico: { grupo_actual_id: esc.grupo._id, periodo_actual_id: esc.periodo._id, nivel_actual: 1 } });
    await h.crearCargo(e._id, { monto: 1234.56 });
  }
  for (let i = 0; i < 20; i++) await h.crearAspirante();
  console.log('Datos ficticios listos');
  const db = mongoose.connection.db;
  const antes = await huellas(db);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kairos-respaldo-'));
  const archivo = path.join(dir, `${BD}.archive.gz`);
  const uri = h.uri(BD);
  let t = Date.now();
  console.log('Respaldando con mongodump…');
  await correr('mongodump', [`--uri=${uri}`, `--archive=${archivo}`, '--gzip', '--quiet'], { timeout: 120000 });
  const tRespaldo = Date.now() - t;
  const tamano = fs.statSync(archivo).size;

  console.log('Borrando la base de prueba…');
  await db.dropDatabase();
  if ((await db.listCollections().toArray()).length) throw new Error('La BD no quedó vacía');

  t = Date.now();
  console.log('Restaurando con mongorestore…');
  await correr('mongorestore', [`--uri=${uri}`, `--archive=${archivo}`, '--gzip', '--quiet', '--drop'], { timeout: 120000 });
  const tRestaura = Date.now() - t;
  const despues = await huellas(db);
  fs.rmSync(dir, { recursive: true, force: true });

  const diferencias = Object.keys({ ...antes, ...despues }).filter((c) => JSON.stringify(antes[c]) !== JSON.stringify(despues[c]));
  console.log(`\n${'Colección'.padEnd(22)} ${'docs'.padStart(6)}  huella            índices`);
  for (const [c, v] of Object.entries(despues)) console.log(`${c.padEnd(22)} ${String(v.n).padStart(6)}  ${v.sha}  ${v.indices}`);
  console.log(`\nRespaldo: ${tRespaldo} ms (${(tamano / 1024).toFixed(1)} KB comprimido) · Restauración: ${tRestaura} ms`);
  console.log(diferencias.length ? `✖ No coinciden tras restaurar: ${diferencias.join(', ')}` : `✔ ${Object.keys(antes).length} colecciones restauradas idénticas (documentos e índices)`);
  await h.desconectar();
  process.exit(diferencias.length ? 1 : 0);
})().catch(async (e) => {
  console.error(e);
  process.exit(1);
});
