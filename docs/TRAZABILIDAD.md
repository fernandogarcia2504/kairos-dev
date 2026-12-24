# Trazabilidad — SPEC ↔ código

Última revisión: 2026-12-21 (después de los cambios del bloque de diferencias SPEC↔código).

Rutas relativas a la raíz del repo. `b/` = `backend/src/`, `t/` = `backend/test/`, `fa/` = `frontend/apps/`.
**Pruebas:** `cd backend && npm test` (node:test + supertest + mongodb-memory-server). 156 pruebas, todas pasan. Además hay pruebas no funcionales aparte: `npm run prueba:carga` y `npm run prueba:respaldo`. La columna dice el archivo de `t/` que cita el ID.
También hay una colección manual en `backend/postman/`.

Estados: **Implementado** · **Parcial** · **No implementado** · **Pendiente** (aprobado para otra etapa) · **Eliminado**. `[P]` = elemento [PROPUESTO] del SPEC.

## Historias de usuario

| ID | Implementado en | Pruebas | Estado | Nota |
|---|---|---|---|---|
| HU01 | b/services/aspirante.service.js (`registrarDesdeLanding`, `generarCredenciales`); fa/landing/src/features/inicio/secciones/Registro.tsx | admision.test.js | Implementado | La HU se reescribió al flujo real: landing → folio → Control Escolar genera claves |
| HU02 | b/services/aspirante.service.js (`actualizarDatos`, `subirDocumento`); fa/alumnos/src/features/registro/ | No | Implementado | |
| HU03 | b/services/aspirante.service.js; fa/alumnos/src/features/registro/components/TarjetaDocumento.tsx | No | Implementado | |
| HU04 | b/services/aspirante.service.js (`rechazar`); b/controllers/alumnos/aspirante.controller.js (`miSolicitud`); fa/alumnos/src/features/registro/pasos/EstadoSolicitud.tsx | admision.test.js | Implementado | El rechazado conserva acceso de solo consulta; ve motivo, fecha y estados personalizados |
| HU05 | b/services/aspirante.service.js (`enviarSolicitud`, `aceptarCondiciones`, `aceptar`); fa/alumnos/.../PasoRevision.tsx, EstadoSolicitud.tsx | admision.test.js | Implementado | Texto oficial [POR CONFIRMAR] (`VITE_CONDICIONES_INSCRIPCION_URL`) |
| HU06 | b/services/aspirante.service.js (`aceptar` crea cargo); b/services/pago.service.js | pagos.stripe.test.js (flujo de pago) | Parcial | El aspirante no paga antes de ser aceptado; Stripe sin claves reales |
| HU07 | b/controllers/alumnos/estudiante.controller.js (`expediente`); fa/alumnos/src/features/expediente/ | No | Implementado | También para baja temporal y egresado (consulta) |
| HU08 | b/controllers/alumnos/estudiante.controller.js (`expediente`) | No | Parcial | Sin constancias (RF15 [POR CONFIRMAR]) |
| HU09 | b/models/Curso.js, Actividad.js; fa/alumnos/src/features/materias/ | No | Implementado | Reescrita: plataforma académica propia; se quitó la externa |
| HU10 | b/controllers/alumnos/estudiante.controller.js (`misCalificaciones`) | No | Implementado | |
| HU11 | b/services/reinscripcion.service.js (`verificar`, `solicitar`, `cancelar`); fa/alumnos/src/features/reinscripcion/ | reinscripcion.test.js | Implementado | |
| HU12 | — | No | Pendiente | Depende de RF14 |
| HU13 | b/controllers/alumnos/estudiante.controller.js (`misAvisos`, `misActividades`); fa/alumnos/src/features/avisos/, calendario/ | avisos.test.js | Implementado | |
| HU14 | b/controllers/alumnos/estudiante.controller.js (`misCargos`, `misPagos`, `checkout`); fa/alumnos/src/features/pagos/ | pagos.stripe.test.js | Parcial | Stripe sin claves reales |
| HU15 | — | No | Pendiente | La solicitud del alumno depende de RF14; Control Escolar sí registra bajas (RF19) |
| HU16 | Igual que HU14 | pagos.stripe.test.js | Parcial | HU06/HU14/HU16 [POR CONFIRMAR] |
| HU17 | b/services/aspirante.service.js (`revisarDocumento`); fa/admin/src/features/aspirantes/ | No | Implementado | Rol `admin` |
| HU18 | b/services/aspirante.service.js (`generarMatriculaUnica`, `aceptar`) | admision.test.js | Implementado | |
| HU19 | b/services/aspirante.service.js (`aceptar`); b/services/escolar.service.js (`inscribir`) | admision.test.js | Implementado | |
| HU20 | b/services/reinscripcion.service.js (`revisar`, `registrar`); b/controllers/admin/reinscripcion.controller.js; fa/admin/src/features/reinscripciones/ | reinscripcion.test.js | Implementado | |
| HU21 | b/services/calificacion.service.js; fa/admin/src/features/maestro/ | periodo-cerrado.test.js (bloqueo) | Implementado | |
| HU22 | fa/admin/src/features/estudiantes/kardex.ts | No | Parcial | Solo kárdex (RF29); constancias esperan RF15 |
| HU23 | b/services/movimiento.service.js (`verificarEgreso`, `egresar`); fa/admin/src/features/estudiantes/components/ModalMovimiento.tsx | movimientos.test.js | Parcial | Egreso sí; certificación Pendiente (RF20, RF21) |
| HU24 | b/services/pago.service.js (`registrarManual`, `validar`, `rechazar`); fa/admin/src/features/pagos/ | No | Implementado | |
| HU25 [P] | — | No | No implementado | |
| HU26 | b/controllers/admin/curso.controller.js, docente.controller.js (`guardarUnidades`); fa/admin/src/features/maestro/ | periodo-cerrado.test.js (bloqueo) | Implementado | Nueva: existía en código |
| HU27 | b/controllers/admin/actividad.controller.js; b/services/entrega.service.js | periodo-cerrado.test.js (bloqueo) | Implementado | Nueva |
| HU28 | b/controllers/admin/curso.controller.js (`pasarLista`) | periodo-cerrado.test.js (bloqueo) | Implementado | Nueva |
| HU29 | b/services/calificacion.service.js; fa/admin/src/features/maestro/CalificacionesPage.tsx | periodo-cerrado.test.js (bloqueo) | Implementado | Nueva |
| HU31 | b/controllers/admin/alumno.controller.js (`restablecerPassword`); fa/admin/src/features/estudiantes/EstudiantePage.tsx; fa/alumnos/src/features/auth/LoginPage.tsx (ayuda) | password.test.js | Parcial | Por Control Escolar; la recuperación por cuenta propia está [POR CONFIRMAR] |
| HU32 | b/services/movimiento.service.js (`asignarGrupo`); b/controllers/admin/alumno.controller.js (`asignarGrupo`, filtro `sin_grupo`); POST /admin/grupos/:id/alumnos; fa/admin/src/features/estudiantes/components/ModalAsignarGrupo.tsx, EstudiantesPage.tsx (filtro "Sin grupo"), EstudiantePage.tsx | grupo.test.js | Implementado | Todo o nada: si uno no cabe o no aplica, no se asigna nadie |
| HU33 | b/services/movimiento.service.js (`cambiarGrupo`, `grupoEsHistorico`); POST /admin/alumnos/:id/grupo; fa/admin/src/features/estudiantes/components/ModalCambiarGrupo.tsx, EstudiantePage.tsx (menú "Cambiar de salón") | grupo.test.js | Implementado | Mismo semestre; subir de semestre es reinscripción |
| HU30 | b/controllers/admin/aviso.controller.js; fa/admin/src/features/maestro/CalendarioPage.tsx | No | Implementado | Nueva |

## Requerimientos funcionales

| ID | Implementado en | Pruebas | Estado | Nota |
|---|---|---|---|---|
| RF01 | fa/landing/src/features/inicio/secciones/ | No | Implementado | |
| RF02 | b/validators/index.js (`aspirante.landing`); fa/landing/.../Registro.tsx | No | Parcial | Se deja como está por decisión del socio (faltan fecha de inicio, modalidad y origen) |
| RF03 | b/services/aspirante.service.js; b/controllers/admin/aspirante.controller.js | No | Implementado | |
| RF04 | b/services/aspirante.service.js (`actualizarDatos`); b/controllers/admin/alumno.controller.js | No | Implementado | |
| RF05 | b/services/archivo.service.js; b/services/aspirante.service.js | No | Implementado | |
| RF06 | b/services/aspirante.service.js (`revisarDocumento`) | No | Implementado | |
| RF07 | b/services/estadosAdmision.service.js; b/models/EstadoAdmision.js; b/services/aspirante.service.js (`cambiarEstado`); fa/admin/src/features/catalogos/EstadosAdmision.tsx | admision.test.js | Implementado | |
| RF08 | b/services/aspirante.service.js; b/models/Alumno.js | admision.test.js | Implementado | |
| RF09 | b/models/Inscripcion.js; b/services/escolar.service.js | No | Implementado | |
| RF10 | b/services/reinscripcion.service.js; b/models/Reinscripcion.js | reinscripcion.test.js | Implementado | |
| RF11 | b/controllers/admin/alumno.controller.js (`ficha`, `historial`); b/models/Alumno.js (`movimientos`, `egreso`) | No | Parcial | Faltan trámites y constancias (RF14, RF15) |
| RF12 | b/models/Inscripcion.js; b/services/calificacion.service.js | No | Implementado | |
| RF13 | b/services/calificacion.service.js | No | Implementado | Reescrito: sin plataforma externa |
| RF14 | — | No | Pendiente | Próxima etapa |
| RF15 | fa/admin/src/features/estudiantes/kardex.ts | No | Parcial | Espera el tipo de incorporación |
| RF16 | b/controllers/admin/aviso.controller.js; b/controllers/alumnos/estudiante.controller.js (`filtroAvisos`); fa/admin/src/features/avisos/ModalAviso.tsx | avisos.test.js | Implementado | |
| RF17 | fa/alumnos/src/features/calendario/; fa/admin/src/features/maestro/CalendarioPage.tsx | No | Implementado | Reescrito al calendario actual |
| RF18 | b/services/pago.service.js, cargo.service.js | pagos.stripe.test.js | Parcial | Stripe probado con mock; faltan claves de prueba y prueba con la CLI |
| RF19 | b/services/movimiento.service.js; fa/admin/src/features/estudiantes/components/ModalMovimiento.tsx | movimientos.test.js | Implementado | |
| RF20 | b/services/movimiento.service.js (`verificarEgreso`, parcial) | movimientos.test.js | Pendiente | |
| RF21 | — | No | Pendiente | |
| RF22 [P] | b/middlewares/auth.js (`autorizar` marca sus roles); b/services/permisos.js; b/services/portales.js; b/services/token.service.js | acceso.test.js (todas las rutas × todos los roles), sesion.test.js, password.test.js, periodos.test.js, reinscripcion.test.js, pagos.stripe.test.js | Implementado | acceso.test.js falla si se agrega una ruta sin `autorizar(...)` |
| RF23 [P] | b/models/Bitacora.js; b/services/bitacora.service.js | No | Parcial | |
| RF24 | b/controllers/admin/catalogos.controller.js; b/services/periodo.service.js; fa/admin/src/features/catalogos/ (Periodos.tsx) | periodos.test.js, periodo-cerrado.test.js | Implementado | Nuevo |
| RF25 | b/controllers/admin/curso.controller.js, docente.controller.js | periodos.test.js (tablero), periodo-cerrado.test.js | Implementado | Nuevo |
| RF26 | b/controllers/admin/actividad.controller.js; b/services/entrega.service.js | periodo-cerrado.test.js | Implementado | Nuevo |
| RF27 | b/controllers/admin/curso.controller.js (`pasarLista`) | periodo-cerrado.test.js | Implementado | Nuevo |
| RF28 | b/services/calificacion.service.js | periodo-cerrado.test.js | Implementado | Nuevo |
| RF29 | fa/admin/src/features/estudiantes/kardex.ts | No | Implementado | Nuevo |
| RF30 | b/jobs/cargos.job.js; b/services/cargo.service.js | jobs.test.js | Implementado | Incluye el job como proceso, como lo corre cron |
| RF31 | b/services/escolar.service.js (`moverEstudiantes`) | No | Implementado | Nuevo |
| RF32 | b/services/dashboard.service.js; fa/admin/src/features/dashboard/, maestro/DashboardMaestro.tsx | dashboard.test.js | Implementado | Agrupa ingresos por mes en hora del servidor, sin zona horaria configurable |

## Requerimientos no funcionales

| ID | Implementado en | Pruebas | Estado | Nota |
|---|---|---|---|---|
| RNF1 | test/no-funcionales/respaldo.js (procedimiento mongodump/mongorestore verificado) | `npm run prueba:respaldo` | Parcial | Falta agendarlo en el servidor real y respaldar S3; frecuencia y conservación [POR CONFIRMAR] |
| RNF2 | b/services/aspirante.service.js (`registrarDesdeLanding`); b/validators/index.js (`acepto_privacidad`); fa/landing/.../Registro.tsx | admision.test.js | Implementado | Guarda versión (`AVISO_PRIVACIDAD_VERSION`), fecha e IP |
| RNF3 [P] | b/services/archivo.service.js | No | Parcial | |
| RNF4 [P] | b/services/pago.service.js; b/config/env.js (rechaza claves live en beta); fa/alumnos/src/shared/config.ts | pagos.stripe.test.js | Implementado | |
| RNF5 [P] | b/services/auth.service.js; b/middlewares/rateLimit.js | No | Implementado | |
| RNF6 [P] | — | No | Pendiente | 2FA en etapa posterior |
| RNF7 [P] | b/jobs/cargos.job.js; b/services/pago.service.js (`procesarWebhook`) | jobs.test.js, pagos.stripe.test.js (eventos duplicados y simultáneos) | Parcial | Las fallas del job solo van a la salida de error (log de cron) |
| RNF8 [P] | test/no-funcionales/carga.js | `npm run prueba:carga` | Parcial | Metas provisionales (p95 < 500 ms con 50 estudiantes y 5 del personal); las reales [POR CONFIRMAR] |

## Reglas de negocio

| ID | Implementado en | Pruebas | Estado | Nota |
|---|---|---|---|---|
| RN01 | b/services/aspirante.service.js (`aceptar`) | admision.test.js | Implementado | |
| RN02 | b/models/Alumno.js (`matricula` unique sparse) | admision.test.js | Implementado | |
| RN03 | b/models/Inscripcion.js; b/services/escolar.service.js (`moverEstudiantes` actualiza el periodo) | reglas.test.js | Implementado | Bug corregido 2026-12-23: mover a un curso de otro periodo dejaba el periodo del origen |
| RN04 | b/services/reinscripcion.service.js (`verificar`); b/config/env.js (`REINSCRIPCION_MAX_REPROBADAS`) | reinscripcion.test.js | Implementado | Valores [POR CONFIRMAR] |
| RN05 | b/services/aspirante.service.js; b/models/Bitacora.js; b/validators/index.js (motivos con `trim`) | reglas.test.js | Implementado | El motivo queda en el documento y en la bitácora (también tras volver a subirlo). Bug corregido 2026-12-23: un motivo de solo espacios se aceptaba |
| RN06 | b/services/permisos.js (`asegurarPeriodoAbierto`, `asegurarCursoAbierto`) aplicado en cursos, actividades, entregas, inscripciones, catálogos y movimientos | periodo-cerrado.test.js, movimientos.test.js, admision.test.js | Implementado | Solo histórico, incluso para admin |
| RN07 [P] | b/services/pago.service.js | pagos.stripe.test.js | Implementado | |
| RN08 | — | — | Eliminado | |
| RN09 [P] | — | No | No implementado | |
| RN10 [P] | b/controllers/alumnos/estudiante.controller.js; b/services/archivo.service.js | acceso.test.js, reinscripcion.test.js, pagos.stripe.test.js | Implementado | |
| RN11 | b/config/constantes.js (`NIVEL_INGRESO`); b/services/aspirante.service.js (`registrarDesdeLanding`, `aceptar`); b/services/movimiento.service.js (`asignarGrupo`); fa/landing/.../Registro.tsx; fa/admin/.../aspirantes/components/Modales.tsx | grupo.test.js | Implementado | Sin ingresos tardíos por ahora |
