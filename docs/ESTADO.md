# Estado actual — Plataforma Kairos

Última actualización: 2026-12-21

Este archivo dice **dónde estamos y qué sigue**. Se actualiza al terminar cada bloque de trabajo. Lo que la plataforma debe hacer está en `docs/SPEC.md`.

---

## Situación

- La plataforma está en **beta**, con jobs en ejecución cuando el servidor corre en local.
- Hay **81 pruebas automatizadas** (`cd backend && npm test`) de admisión, Stripe, periodo cerrado, movimientos, avisos y reinscripción. **Faltan** las de jobs, control de acceso sistemático y no funcionales.
- **Stripe tiene código y pruebas con mock** (firma real del webhook). Falta configurarlo con claves de prueba y probarlo de punta a punta con la CLI (`stripe listen --forward-to localhost:3000/webhooks/stripe`).
- **No se ha hecho una auditoría de seguridad.**
- **Falta una optimización general** del código, y posiblemente de funcionalidades si las pruebas lo muestran.

---

## Prioridades (en orden)

| # | Bloque | Estado | Notas |
|---|---|---|---|
| 1 | Estructura y contexto del repositorio | Terminado | CLAUDE.md, docs/, trazabilidad |
| 2 | Pruebas de jobs | Pendiente | Fallas a la mitad, ejecuciones dobles, servicios externos caídos (RNF7) |
| 3 | Pruebas de control de acceso | Pendiente | Ningún usuario ve datos de otro (RF22, RN10 propuestos) |
| 4 | Pruebas de reglas de negocio | En curso | RN01, RN02, RN04 y RN06 con pruebas; faltan RN03 y RN05 |
| 5 | Auditoría de seguridad | Pendiente | Solo lectura, con el subagente `seguridad` |
| 6 | Diseño de pagos con Stripe | Terminado | PaymentIntents + Elements, webhook firmado (D14, D34) |
| 7 | Construcción de Stripe con pruebas desde el inicio | En curso | Firma, duplicados, fallidos, montos y cobro doble probados con mock. Faltan claves de prueba, prueba con la CLI y reembolsos |
| 8 | Pruebas no funcionales | Pendiente | Carga y tiempos de respuesta en local o staging; restauración de respaldos (RNF1) |
| 9 | Optimización general | Pendiente | Solo con pruebas que pasan como red de seguridad |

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
