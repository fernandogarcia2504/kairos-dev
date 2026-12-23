// Portal admin. (Personal: rol admin o docente)
const { Router } = require('express');
const { autenticar, autorizar, exigirPasswordActualizada } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { limiteLogin } = require('../middlewares/rateLimit');
const v = require('../validators');
const archivos = require('../controllers/archivo.controller');

const auth = require('../controllers/auth.controller')('admin');
const personal = require('../controllers/admin/personal.controller');
const { periodos, materias, grupos, conceptos } = require('../controllers/admin/catalogos.controller');
const cursos = require('../controllers/admin/curso.controller');
const actividades = require('../controllers/admin/actividad.controller');
const entregas = require('../controllers/admin/entrega.controller');
const inscripciones = require('../controllers/admin/inscripcion.controller');
const aspirantes = require('../controllers/admin/aspirante.controller');
const alumnos = require('../controllers/admin/alumno.controller');
const pagos = require('../controllers/admin/pago.controller');
const avisos = require('../controllers/admin/aviso.controller');
const bitacora = require('../controllers/admin/bitacora.controller');
const dashboard = require('../controllers/admin/dashboard.controller');
const docente = require('../controllers/admin/docente.controller');
const estadosAdmision = require('../controllers/admin/estadoAdmision.controller');
const reinscripciones = require('../controllers/admin/reinscripcion.controller');

const r = Router();
const conId = validate({ params: v.idParam });
const admin = autorizar('admin');
const staff = autorizar('admin', 'docente');

// CRUD estándar: GET / · GET /:id · POST / · PUT /:id · DELETE /:id
function crud(ruta, ctrl, { leer = admin, escribir = admin, crear = [] } = {}) {
  r.get(ruta, leer, ctrl.listar);
  r.get(`${ruta}/:id`, leer, conId, ctrl.obtener);
  r.post(ruta, escribir, ...crear, ctrl.crear);
  r.put(`${ruta}/:id`, escribir, conId, ctrl.actualizar);
  r.delete(`${ruta}/:id`, escribir, conId, ctrl.eliminar);
}

// ---------- Auth (sin sesión) ----------
r.post('/auth/login', limiteLogin, validate({ body: v.auth.login }), auth.login);
r.post('/auth/refresh', auth.refrescar);

// ---------- Desde aquí, sesión obligatoria ----------
r.use(autenticar('admin'));
r.post('/auth/logout', auth.logout);
r.put('/auth/password', validate({ body: v.auth.cambiarPassword }), auth.cambiarPassword);
r.get('/auth/me', auth.yo);
r.use(exigirPasswordActualizada);

// ---------- Archivos (S3) ----------
r.post('/archivos/subir', validate({ body: v.archivo.subir }), archivos.subir);
r.get('/archivos/url', validate({ query: v.archivo.url }), archivos.url);

// ---------- Dashboard ----------
r.get('/dashboard', admin, dashboard.resumen);
r.get('/docente/resumen', autorizar('docente'), docente.resumen);

// ---------- Personal (solo admin) ----------
crud('/personal', personal, { crear: [validate({ body: v.personal.crear })] });
r.post('/personal/:id/restablecer-password', admin, conId, personal.restablecerPassword);

// ---------- Catálogos ----------
r.post('/periodos/generar', admin, periodos.generar);
r.post('/periodos/siguiente', admin, periodos.siguiente);
crud('/periodos', periodos, { leer: staff });
r.post('/periodos/:id/activar', admin, conId, periodos.activar);
r.post('/periodos/:id/cerrar', admin, conId, periodos.cerrar);
crud('/materias', materias, { leer: staff });
crud('/grupos', grupos, { leer: staff });
r.get('/grupos/:id/ocupacion', admin, conId, grupos.ocupacion);
crud('/conceptos-pago', conceptos);

// ---------- Cursos (docente: solo los suyos) ----------
r.get('/cursos/tablero', staff, cursos.tablero);
crud('/cursos', cursos, { leer: staff });
r.post('/cursos/:id/quitar', admin, conId, cursos.quitar);
r.put('/cursos/:id/docente', admin, conId, cursos.asignarDocente);
r.post('/cursos/:id/inscripciones', admin, conId, validate({ body: v.escolar.inscribir }), cursos.inscribir);
r.get('/cursos/:id/estudiantes', staff, conId, cursos.estudiantes);
r.post('/cursos/:id/asistencias', staff, conId, validate({ body: v.escolar.pasarLista }), cursos.pasarLista);
r.get('/cursos/:id/libreta', staff, conId, cursos.libreta);
r.post('/cursos/:id/recalcular', staff, conId, cursos.recalcular);
r.post('/cursos/:id/calificaciones/:corte/publicar', staff, validate({ params: v.escolar.corteParams }), cursos.publicarCorte);
r.post('/cursos/:id/material', staff, conId, validate({ body: v.escolar.material }), cursos.agregarMaterial);
r.put('/cursos/:id/material/:materialId', staff, validate({ params: v.escolar.materialParams, body: v.escolar.material.partial() }), cursos.actualizarMaterial);
r.delete('/cursos/:id/material/:materialId', staff, validate({ params: v.escolar.materialParams }), cursos.eliminarMaterial);
r.get('/cursos/:id/material/:materialId/vistas', staff, validate({ params: v.escolar.materialParams }), docente.vistasMaterial);
r.get('/cursos/:id/material', staff, conId, docente.materialCurso);
r.put('/cursos/:id/unidades', staff, conId, docente.guardarUnidades);
r.get('/cursos/:id/actividades', staff, conId, docente.actividadesCurso);
r.get('/cursos/:id/alumnos/:alumnoId', staff, validate({ params: v.escolar.alumnoCursoParams }), docente.fichaAlumno);

// ---------- Actividades, entregas, libreta ----------
crud('/actividades', actividades, { leer: staff, escribir: staff });
r.get('/entregas', staff, entregas.listar);
r.get('/entregas/:id', staff, conId, entregas.obtener);
r.patch('/entregas/:id/calificar', staff, conId, validate({ body: v.entrega.calificar }), entregas.calificar);
r.get('/inscripciones/:id', staff, conId, inscripciones.obtener);
r.put('/inscripciones/:id/calificaciones/:corte', staff, validate({ params: v.escolar.corteParams, body: v.escolar.ajustarCalificacion }), inscripciones.ajustarCalificacion);
r.put('/inscripciones/:id/observaciones', staff, conId, inscripciones.observaciones);

// ---------- Aspirantes (admin = Control Escolar) ----------
r.get('/aspirantes', admin, aspirantes.listar);
r.get('/aspirantes/resumen', admin, aspirantes.resumen);
r.get('/aspirantes/:id', admin, conId, aspirantes.obtener);
r.post('/aspirantes/:id/credenciales', admin, conId, aspirantes.generarCredenciales);
r.patch('/aspirantes/:id/documentos/:tipo', admin, validate({ params: v.aspirante.adminDocumentoParams, body: v.aspirante.revisarDocumento }), aspirantes.revisarDocumento);
r.post('/aspirantes/:id/aceptar', admin, conId, validate({ body: v.aspirante.aceptar }), aspirantes.aceptar);
r.post('/aspirantes/:id/rechazar', admin, conId, validate({ body: v.aspirante.rechazar }), aspirantes.rechazar);
r.patch('/aspirantes/:id/estado', admin, conId, validate({ body: v.aspirante.cambiarEstado }), aspirantes.cambiarEstado); // RF07

// ---------- Estados de admisión configurables (RF07) ----------
const conClave = validate({ params: v.estadoAdmision.claveParam });
r.get('/estados-admision', admin, estadosAdmision.listar);
r.get('/estados-admision/asignables', admin, estadosAdmision.asignables);
r.post('/estados-admision', admin, validate({ body: v.estadoAdmision.crear }), estadosAdmision.crear);
r.put('/estados-admision/:clave', admin, conClave, validate({ body: v.estadoAdmision.actualizar }), estadosAdmision.actualizar);
r.delete('/estados-admision/:clave', admin, conClave, estadosAdmision.eliminar);

// ---------- Estudiantes ----------
r.get('/alumnos', admin, alumnos.listar); // el docente ve a sus alumnos en /cursos/:id/estudiantes
r.post('/alumnos/mover', admin, validate({ body: v.escolar.mover }), alumnos.mover);
r.post('/alumnos/:id/grupo', admin, conId, validate({ body: v.movimiento.cambiarGrupo }), alumnos.cambiarGrupo); // cambiar de salón (HU33)
r.post('/grupos/:id/alumnos', admin, conId, validate({ body: v.movimiento.asignarGrupo }), alumnos.asignarGrupo); // estudiantes sin grupo
r.get('/alumnos/:id', admin, conId, alumnos.ficha);
r.put('/alumnos/:id', admin, conId, alumnos.actualizar);
r.patch('/alumnos/:id/estado', admin, conId, alumnos.cambiarEstado); // compatibilidad: usa /movimientos y /egreso
r.post('/alumnos/:id/movimientos', admin, conId, validate({ body: v.movimiento.crear }), alumnos.movimiento); // RF19
r.get('/alumnos/:id/egreso', admin, conId, alumnos.verificarEgreso); // HU23
r.post('/alumnos/:id/egreso', admin, conId, validate({ body: v.movimiento.egreso }), alumnos.egresar);
r.get('/alumnos/:id/historial', admin, conId, alumnos.historial);
r.post('/alumnos/:id/restablecer-password', admin, conId, alumnos.restablecerPassword); // HU31
r.delete('/alumnos/:id', admin, conId, alumnos.eliminar);

// ---------- Reinscripciones (HU20, RF10, RN04) ----------
r.get('/reinscripciones', admin, reinscripciones.listar);
r.get('/reinscripciones/:id', admin, conId, reinscripciones.obtener);
r.patch('/reinscripciones/:id/revisar', admin, conId, validate({ body: v.reinscripcion.revisar }), reinscripciones.revisar);
r.post('/reinscripciones/:id/registrar', admin, conId, validate({ body: v.reinscripcion.registrar }), reinscripciones.registrar);

// ---------- Cargos y pagos ----------
r.get('/cargos', admin, pagos.listarCargos);
r.post('/cargos', admin, pagos.crearCargo);
r.post('/cargos/recordatorio-adeudos', admin, dashboard.recordatorioAdeudos);
r.put('/cargos/:id', admin, conId, pagos.actualizarCargo);
r.post('/cargos/:id/cancelar', admin, conId, validate({ body: v.pago.cancelarCargo }), pagos.cancelarCargo);
r.get('/pagos', admin, pagos.listarPagos);
r.get('/pagos/:id', admin, conId, pagos.obtenerPago);
r.post('/pagos', admin, validate({ body: v.pago.manual }), pagos.registrarPago);
r.patch('/pagos/:id/validar', admin, conId, pagos.validarPago);
r.patch('/pagos/:id/rechazar', admin, conId, validate({ body: v.pago.rechazar }), pagos.rechazarPago);

// ---------- Avisos (docente: solo a sus cursos) ----------
crud('/avisos', avisos, { leer: staff, escribir: staff });

// ---------- Bitácora (solo lectura) ----------
r.get('/bitacora', admin, bitacora.listar);

module.exports = r;
