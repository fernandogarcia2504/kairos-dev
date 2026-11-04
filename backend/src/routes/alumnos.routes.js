// Portal alumnos. (Alumno: rol aspirante o estudiante, según su `estado`)
const { Router } = require('express');
const { autenticar, autorizar, exigirPasswordActualizada } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { limiteLogin, limitePublico } = require('../middlewares/rateLimit');
const v = require('../validators');
const archivos = require('../controllers/archivo.controller');

const auth = require('../controllers/auth.controller')('alumnos');
const aspirante = require('../controllers/alumnos/aspirante.controller');
const est = require('../controllers/alumnos/estudiante.controller');

const r = Router();
const conId = validate({ params: v.idParam });
const conCurso = validate({ params: v.escolar.cursoParams });

// ---------- Público (landing) ----------
r.post('/publico/aspirantes', limitePublico, validate({ body: v.aspirante.landing }), aspirante.registrar);

// ---------- Auth ----------
r.post('/auth/login', limiteLogin, validate({ body: v.auth.login }), auth.login);
r.post('/auth/refresh', auth.refrescar);

r.use(autenticar('alumnos'));
r.post('/auth/logout', auth.logout);
r.put('/auth/password', validate({ body: v.auth.cambiarPassword }), auth.cambiarPassword);
r.get('/auth/me', auth.yo);
r.use(exigirPasswordActualizada);

// ---------- Archivos (S3) ----------
r.post('/archivos/subir', validate({ body: v.archivo.subir }), archivos.subir);
r.get('/archivos/url', validate({ query: v.archivo.url }), archivos.url);

// ---------- Aspirante ----------
const asp = autorizar('aspirante');
r.get('/solicitud', asp, aspirante.miSolicitud);
r.put('/solicitud', asp, validate({ body: v.aspirante.datos }), aspirante.actualizarDatos);
r.put('/solicitud/documentos/:tipo', asp, validate({ params: v.aspirante.documentoParams, body: v.aspirante.subirDocumento }), aspirante.subirDocumento);
r.post('/solicitud/enviar', asp, aspirante.enviar);

// ---------- Estudiante ----------
const e = autorizar('estudiante');
r.get('/expediente', e, est.expediente);
r.get('/cursos', e, est.misCursos);
r.get('/cursos/:cursoId', e, conCurso, est.detalleCurso);
r.get('/cursos/:cursoId/entregas', e, conCurso, est.misEntregas);
r.post(
  '/cursos/:cursoId/material/:materialId/visto',
  e,
  validate({ params: v.escolar.materialVistoParams, body: v.escolar.materialVisto }),
  est.materialVisto
);
r.get('/actividades', e, est.misActividades);
r.post('/actividades/:id/entregas', e, conId, validate({ body: v.entrega.tarea }), est.entregarTarea);
r.post('/actividades/:id/intentos', e, conId, est.iniciarExamen);
r.post('/entregas/:id/enviar', e, conId, validate({ body: v.entrega.examen }), est.enviarExamen);
r.get('/entregas/:id/resultado', e, conId, est.resultadoExamen);
r.get('/calificaciones', e, est.misCalificaciones);
r.get('/cargos', e, est.misCargos);
r.get('/pagos', e, est.misPagos);
r.post('/pagos/checkout', e, validate({ body: v.pago.checkout }), est.checkout);
const todos = autorizar('estudiante', 'aspirante');
r.get('/avisos', todos, est.misAvisos);
r.put('/avisos/:id/enterado', todos, conId, est.marcarEnterado);
r.delete('/avisos/:id/enterado', todos, conId, est.marcarEnterado);

module.exports = r;
