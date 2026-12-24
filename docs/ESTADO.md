# Estado actual — Plataforma Kairos

Última actualización: 2026-12-23

Este archivo dice **dónde estamos y qué sigue**. Se actualiza al terminar cada bloque de trabajo. Lo que la plataforma debe hacer está en `docs/SPEC.md`.

---

## Situación

- La plataforma está en **beta**, con jobs en ejecución cuando el servidor corre en local.
- Hay **156 pruebas automatizadas** (`cd backend && npm test`), todas pasan: admisión, Stripe, periodo cerrado, movimientos, avisos, reinscripción, jobs, control de acceso (todas las rutas × todos los roles), reglas de negocio, URLs seguras, examen y logs.
- Pruebas no funcionales aparte: `npm run prueba:carga` (local, datos ficticios) y `npm run prueba:respaldo` (mongodump/mongorestore).
- **Stripe tiene código y pruebas con mock.** En beta la app no arranca con claves live. Falta configurarlo con claves de prueba y probarlo con la CLI (`stripe listen --forward-to localhost:3000/webhooks/stripe`).
- **Auditoría de seguridad hecha (2026-12-23)**: hallazgos en docs/SEGURIDAD.md (R1–R22). Corregidos: R2, R4, R6, R16, R17 y R19. Lo más urgente que queda: rotar los secretos del historial (R1, lo hace el socio).

### Bugs reportados

Ninguno abierto. Los de RN03 y RN05 se corrigieron el 2026-12-23.

---|---|---|
| Mover a un curso de **otro periodo** ("solo este curso") cambia el curso pero deja el periodo del origen en la inscripción (RN03) | `escolar.service.js` (`moverEstudiantes`) | reglas.test.js (`todo`) |
| Un motivo de rechazo de **solo espacios** se acepta (RN05) | `validators/index.js` (`revisarDocumento`) | reglas.test.js (`todo`) |

---

## Prioridades (en orden)

| # | Bloque | Estado | Notas |
|---|---|---|---|
| 1 | Estructura y contexto del repositorio | Terminado | CLAUDE.md, docs/, trazabilidad |
| 2 | Pruebas de jobs | Terminado | jobs.test.js: reintentos, ejecuciones simultáneas, falla a la mitad, BD caída, el job como proceso. Sin bugs. Las fallas solo van al log de cron (RNF7 parcial) |
| 3 | Pruebas de control de acceso | Terminado | acceso.test.js: inventario de rutas, 401 sin sesión, 403 por rol en ambos portales, sesión de un portal no sirve en el otro, IDOR de estudiantes y docentes, archivos S3. Sin bugs |
| 4 | Pruebas de reglas de negocio | Terminado | RN01–RN06 y RN11 con pruebas; los 2 bugs (RN03, RN05) corregidos |
| 5 | Auditoría de seguridad | Terminado | Hallazgos en SEGURIDAD.md. Corregidos R2, R4, R6, R16, R17, R19. Siguen: R18 y R10 (bloques 10 y 11), R3, R20–R22 |
| 6 | Diseño de pagos con Stripe | Terminado | PaymentIntents + Elements, webhook firmado (D14, D34) |
| 7 | Construcción de Stripe con pruebas desde el inicio | En curso | Con mock: firma, duplicados (también simultáneos), fallidos, montos, cobro doble, bloqueo de claves live. **Falta (requiere al socio):** claves de prueba en `.env`, prueba con la CLI, y decidir reembolsos (no están en el SPEC). R4 (pagos de más) ya corregido |
| 8 | Pruebas no funcionales | Terminado (local) | Carga dentro de metas provisionales; respaldo y restauración verificados. Falta: metas reales (RNF8), staging y respaldo real agendado + S3 (RNF1) |
| 9 | Optimización general | En curso | Medido: no hay cuellos de botella con 2,000 alumnos. `npm audit fix` aplicado; falta zod 4 (D55). Siguiente: corregir hallazgos de la auditoría por lotes |
| 10 | Seguridad: CSRF entre subdominios (R18) | Pendiente | `sameSite=strict` no protege si un subdominio hermano (landing u otro) se compromete. Revisar `Origin`/`Sec-Fetch-Site` en métodos que no sean GET o exigir `Content-Type: application/json`. Afecta acciones irreversibles como "Pasar al siguiente semestre" |
| 11 | Seguridad: bloqueo de login por cuenta (R10) | Pendiente | Hoy el límite es por IP + usuario y en memoria; las matrículas son predecibles (`A` + 4 dígitos). Contador por cuenta en Mongo con espera creciente, y `TRUST_PROXY` correcto y verificado al arrancar en producción |

Estados: Pendiente / En curso / Terminado / Bloqueado.

---

## Decisiones pendientes

Ver la sección "Pendientes de definir" de `docs/SPEC.md`. Las que bloquean trabajo:

- **Tipo de incorporación (SEP o UNAM):** bloquea el diseño final de calificaciones, documentos y certificación.
- **Elementos `[PROPUESTO]` del SPEC:** revisar con el socio antes de escribir sus pruebas.

---

## Bitácora

| Fecha | Qué se hizo | Siguiente paso |
|---|---|---|
| 2026-12-21 | Se definió la estructura de documentación (CLAUDE.md, SPEC, ESTADO) | Generar TRAZABILIDAD.md revisando el código |
| 2026-12-21 | Bloque 1 terminado: CLAUDE.md movido a la raíz con comandos reales; TRAZABILIDAD, DECISIONES y SEGURIDAD creados; .env.example, .claude/settings.json y subagentes `qa` y `seguridad`. Hallazgo crítico: backend/.env está versionado en GitHub con secretos (R1 en SEGURIDAD). Diferencias SPEC↔código reportadas sin corregir (entre ellas: Stripe sí tiene código, sin configurar) | Rotar secretos y sacar .env de git (R1); decidir las diferencias SPEC↔código; iniciar bloque 2 (pruebas de jobs) con el subagente `qa` |
| 2026-12-21 | Diferencias SPEC↔código resueltas con el socio: SPEC actualizado (docente = maestro, HU01/HU09/RF13/RF17 reescritos, RF24–RF32 y HU26–HU30 nuevos, RN08 eliminado, pendientes marcados). Código: HU04, HU05, RF07, RF10/RN04, RF16, RF19/HU23 (egreso), RN06 (solo histórico), RNF2; 3 bugs de Stripe corregidos. Pruebas: node:test, 65/65 pasan. Frontend: typecheck y build OK. `git rm --cached backend/.env` hecho | Rotar secretos (R1) y hacer commit; agregar las variables nuevas a .env.example; claves de prueba de Stripe y prueba con la CLI; bloque 2 (pruebas de jobs) |
| 2026-12-22 | Correcciones de UI: tarjetas del admin que no aparecían en la primera visita (animación), sidebar más angosta con botón a todo el ancho, aviso falso de "sesión terminó" en el login, botón de mostrar contraseña más robusto. HU31: restablecer contraseña de estudiantes por Control Escolar. Pruebas: 70/70 | Decidir recuperación de contraseña por cuenta propia (requiere proveedor de correo/WhatsApp) |
| 2026-12-22 | Sesiones: cookies por portal (en local un portal cerraba el otro) y duración de JWT validada (1 h por defecto). Periodos por semestre: generar, activar, cerrar y pasar al siguiente desde Catálogos (ahora en el menú). "Ciclo actual" de cursos sin periodos cerrados. "Cuatrimestre" → "semestre" en todo. Pruebas: 81/81. Error 500 del dashboard: no reproducido con datos ficticios | Obtener el mensaje del 500 del dashboard; confirmar fechas de semestres |
| 2026-12-22 | Dashboard 500 resuelto (la variable `ZONA_HORARIA` vacía rompía la consulta; se quitó la zona horaria). Menú de tres puntos ya no se esconde bajo la tarjeta. RN11 (todos inician en 1.er semestre) y HU32 (asignar grupo a estudiantes sin grupo, filtro "Sin grupo"). Pruebas: 91/91 | Abrir ingresos tardíos/revalidación cuando se decida |
| 2026-12-22 | Estudiantes atorados en grupos de periodos cerrados: ahora cuentan como sin grupo y se marcan "(histórico)". HU33: "Cambiar de salón" desde la ficha. Los selectores de grupo ya no ofrecen grupos de periodos cerrados. Pruebas: 97/97 | — |
| 2026-12-23 | Bloques 2, 3, 4, 5 y 8 terminados: pruebas de jobs, control de acceso y reglas de negocio (137, 2 `todo` por bugs reportados), auditoría de seguridad (R1–R22), carga y respaldo. Stripe sin claves live en beta. `npm audit fix` aplicado. Límite general configurable | Visto bueno para los 2 bugs; claves de prueba de Stripe; decidir reembolsos, zod 4 y el orden de los hallazgos de seguridad; rotar secretos (R1) |
| 2026-12-23 | Bugs RN03 y RN05 corregidos. Seguridad: pagos de más (R4), URLs externas y `javascript:` (R6, R16), tiempo de examen (R17), contraseñas fuera de logs (R2) y cookies seguras obligatorias en producción (R19). Pruebas: 156/156 | R18 (CSRF), R10 (bloqueo por cuenta); claves de prueba de Stripe; reembolsos y zod 4 por decidir; rotar secretos (R1) |
