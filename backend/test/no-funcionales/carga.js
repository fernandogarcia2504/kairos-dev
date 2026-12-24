// Prueba de carga local (RNF8 [POR CONFIRMAR]). No usa la BD ni las claves reales: MongoDB en memoria y datos ficticios.
// Uso: cd backend && npm run prueba:carga
//   Opciones: CARGA_USUARIOS=50 (estudiantes simultáneos) CARGA_PERSONAL=5 (admins/docentes simultáneos)
//             CARGA_PETICIONES=400 (por endpoint) CARGA_ALUMNOS=2000 CARGA_META_P95=500
// Metas provisionales hasta que se confirme RNF8: p95 < 500 ms y 0 errores con 50 estudiantes y 5 del personal a la vez.
const h = require('../helpers');
const mongoose = require('mongoose');

const USUARIOS = Number(process.env.CARGA_USUARIOS || 50);
const PERSONAL = Number(process.env.CARGA_PERSONAL || 5);
const PETICIONES = Number(process.env.CARGA_PETICIONES || 400); // por endpoint
const ALUMNOS = Number(process.env.CARGA_ALUMNOS || 2000);
const META_P95_MS = Number(process.env.CARGA_META_P95 || 500);

async function sembrar() {
  const { Alumno, Periodo, Grupo, Materia, Curso, Inscripcion, ConceptoPago, Cargo, Pago, Aviso, Personal } = require('../../src/models');
  const { hashPassword } = require('../../src/services/auth.service');
  const hash = await hashPassword(h.PASSWORD);
  const periodo = await Periodo.create({ nombre: 'Semestre Ago–Ene 2026', ciclo: '2026-2027', fecha_inicio: new Date(2026, 7, 1), fecha_fin: new Date(2027, 0, 31), estado: 'activo' });
  const docente = await Personal.create({ nombre_completo: 'Docente Ficticio', email: 'docente@carga.test', rol: 'docente', password_hash: hash, debe_cambiar_password: false });
  const admin = await Personal.create({ nombre_completo: 'Admin Ficticio', email: 'admin@carga.test', rol: 'admin', password_hash: hash, debe_cambiar_password: false });
  const grupos = await Grupo.insertMany(Array.from({ length: Math.ceil(ALUMNOS / 40) }, (_, i) => ({ nombre: `G${i + 1}`, nivel: (i % 6) + 1, periodo_id: periodo._id, cupo_maximo: 45 })));
  const materias = await Materia.insertMany(Array.from({ length: 36 }, (_, i) => ({ clave: `MAT${i + 1}`, nombre: `Materia ${i + 1}`, nivel: (i % 6) + 1 })));
  const cursos = await Curso.insertMany(
    grupos.flatMap((g) => materias.filter((m) => m.nivel === g.nivel).map((m) => ({ materia_id: m._id, grupo_id: g._id, periodo_id: periodo._id, docente_id: docente._id, estado: 'activo', visible: true })))
  );
  const alumnos = await Alumno.insertMany(
    Array.from({ length: ALUMNOS }, (_, i) => {
      const g = grupos[i % grupos.length];
      return {
        estado: 'estudiante', folio: `CRG-${i}`, matricula: `C${String(i).padStart(5, '0')}`, nombre_completo: `Estudiante Ficticio ${i}`,
        medios_contacto: { telefono: '5500000000', email: `c${i}@carga.test` },
        academico: { grupo_actual_id: g._id, periodo_actual_id: periodo._id, nivel_actual: g.nivel },
        acceso: { username: `carga${i}`, password_hash: hash, activo: true, debe_cambiar_password: false },
      };
    })
  );
  const cursosPorGrupo = new Map();
  for (const c of cursos) cursosPorGrupo.set(String(c.grupo_id), [...(cursosPorGrupo.get(String(c.grupo_id)) || []), c]);
  await Inscripcion.insertMany(alumnos.flatMap((a) => (cursosPorGrupo.get(String(a.academico.grupo_actual_id)) || []).map((c) => ({ alumno_id: a._id, curso_id: c._id, periodo_id: periodo._id }))));
  const concepto = await ConceptoPago.create({ nombre: 'Colegiatura', tipo: 'colegiatura', monto: 1800, recurrente: true });
  const cargos = await Cargo.insertMany(
    alumnos.flatMap((a) =>
      Array.from({ length: 5 }, (_, m) => ({
        alumno_id: a._id, concepto_id: concepto._id, clave_mes: `2026-${String(m + 8).padStart(2, '0')}`, descripcion: `Colegiatura ${m + 8}`,
        monto: 1800, monto_pagado: m < 3 ? 1800 : 0, estado: m < 3 ? 'pagado' : 'pendiente', fecha_vencimiento: new Date(2026, m + 7, 10), origen: 'sistema',
      }))
    )
  );
  await Pago.insertMany(
    cargos.filter((c) => c.estado === 'pagado').map((c) => ({ alumno_id: c.alumno_id, cargos: [{ cargo_id: c._id, monto_aplicado: 1800 }], metodo: 'transferencia', monto: 1800, estado: 'validado', fecha_pago: c.fecha_vencimiento }))
  );
  await Aviso.insertMany(Array.from({ length: 60 }, (_, i) => ({ titulo: `Aviso ${i}`, mensaje: 'Texto ficticio', destinatarios: { alcance: i % 3 ? 'comunidad' : 'alumnos' }, estado: 'publicado', fecha_publicacion: new Date(), autor_id: admin._id, autor_rol: 'admin' })));
  return { alumnos, ejemplo: alumnos[0] };
}

async function login(base, portal, usuario) {
  const r = await fetch(`${base}/${portal}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: h.PASSWORD }) });
  if (!r.ok) throw new Error(`login ${portal} ${usuario}: ${r.status}`);
  return r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
}

const pct = (xs, p) => xs[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))];

async function medir(base, nombre, ruta, cookies, concurrencia) {
  const tiempos = [];
  let errores = 0;
  let siguiente = 0;
  const trabajador = async () => {
    while (siguiente < PETICIONES) {
      const i = siguiente++;
      const t0 = performance.now();
      const r = await fetch(base + ruta, { headers: { Cookie: cookies[i % cookies.length] } }).catch(() => null);
      if (r) await r.arrayBuffer();
      tiempos.push(performance.now() - t0);
      if (!r || r.status >= 400) errores += 1;
    }
  };
  const t0 = performance.now();
  await Promise.all(Array.from({ length: concurrencia }, trabajador));
  const total = (performance.now() - t0) / 1000;
  tiempos.sort((a, b) => a - b);
  return { nombre: `${nombre} (×${concurrencia})`, p50: pct(tiempos, 50), p95: pct(tiempos, 95), max: tiempos.at(-1), rps: PETICIONES / total, errores };
}

(async () => {
  process.env.LIMITE_GENERAL_POR_MIN = '1000000';
  await h.conectar('kairos_carga');
  console.log(`Sembrando ${ALUMNOS} estudiantes ficticios…`);
  const t0 = Date.now();
  const { alumnos, ejemplo } = await sembrar();
  console.log(`Listo en ${((Date.now() - t0) / 1000).toFixed(1)} s. Estudiantes simultáneos: ${USUARIOS}; personal: ${PERSONAL}; peticiones por endpoint: ${PETICIONES}.`);

  const app = require('../../src/app');
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const admin = [await login(base, 'admin', 'admin@carga.test')];
  const docente = [await login(base, 'admin', 'docente@carga.test')];
  const estudiantes = [];
  for (const a of alumnos.slice(0, Math.min(USUARIOS, alumnos.length))) estudiantes.push(await login(base, 'alumnos', a.acceso.username));

  const casos = [
    ['Admin · dashboard', '/admin/dashboard', admin],
    ['Admin · lista de estudiantes', '/admin/alumnos?page=3', admin],
    ['Admin · búsqueda de estudiantes', '/admin/alumnos?q=Ficticio%201', admin],
    ['Admin · ficha de estudiante', `/admin/alumnos/${ejemplo._id}`, admin],
    ['Admin · cargos', '/admin/cargos', admin],
    ['Admin · pagos', '/admin/pagos', admin],
    ['Admin · tablero de cursos', '/admin/cursos/tablero', admin],
    ['Docente · tablero de cursos', '/admin/cursos/tablero', docente],
    ['Estudiante · expediente', '/alumnos/expediente', estudiantes],
    ['Estudiante · mis cursos', '/alumnos/cursos', estudiantes],
    ['Estudiante · calificaciones', '/alumnos/calificaciones', estudiantes],
    ['Estudiante · cargos', '/alumnos/cargos', estudiantes],
    ['Estudiante · avisos', '/alumnos/avisos', estudiantes],
  ];
  const resultados = [];
  for (const [nombre, ruta, cookies] of casos) resultados.push(await medir(base, nombre, ruta, cookies, cookies === estudiantes ? USUARIOS : PERSONAL));

  const f = (n) => n.toFixed(0).padStart(6);
  console.log(`\n${'Endpoint'.padEnd(40)}   p50    p95    max  req/s  errores`);
  for (const r of resultados) console.log(`${r.nombre.padEnd(40)} ${f(r.p50)} ${f(r.p95)} ${f(r.max)} ${f(r.rps)} ${String(r.errores).padStart(8)}`);
  const malos = resultados.filter((r) => r.p95 > META_P95_MS || r.errores > 0);
  console.log(malos.length ? `\n✖ Fuera de la meta provisional (p95 < ${META_P95_MS} ms, 0 errores): ${malos.map((r) => r.nombre).join(', ')}` : `\n✔ Todo dentro de la meta provisional (p95 < ${META_P95_MS} ms, 0 errores)`);

  server.close();
  await mongoose.disconnect();
  await h.desconectar().catch(() => {});
  process.exit(malos.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
