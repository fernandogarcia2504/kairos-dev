# Kairos - plataforma escolar
Preparatoria en línea en México para quienes trabajan o no pueden asistir a una escuela
presencial, y para aspirantes que no ingresaron a la UNAM.
Plataforma en beta: admisión, expediente, cursos, calificaciones, avisos, reinscripción, movimientos y pagos.
Stripe tiene código y pruebas con mock; falta configurarlo con claves de prueba (ver docs/ESTADO.md).

# Stack
- backend/: Node 20+, Express 5, MongoDB (Mongoose 9, replica set obligatorio), JavaScript CommonJS, zod.
- frontend/: workspaces npm. apps/alumnos (5173), apps/admin (5174), apps/landing (5175);
  packages/api y packages/ui. React 19, Vite 7, TypeScript, Tailwind 4.
- Archivos en S3 con URLs prefirmadas. Detalle de endpoints y seguridad: backend/README.md.

# Documentación (léela antes de cambios grandes)
- docs/SPEC.md: historias de usuario (HU), requerimientos (RF/RNF) y reglas de negocio (RN)
- docs/ESTADO.md: estado actual y prioridades
- docs/TRAZABILIDAD.md: dónde está implementado cada ID y si tiene pruebas
- docs/DECISIONES.md: decisiones tomadas y su porqué
- docs/SEGURIDAD.md: roles, datos personales, pagos y riesgos

# Comandos
- Backend, primera vez: `cd backend && npm install && cp .env.example .env` (llenar valores)
- MongoDB local: `cd backend && docker compose up -d`
- Primer admin: `cd backend && npm run crear-admin -- "Nombre" correo@dominio`
- Correr API: `cd backend && npm run dev` (con watch) o `npm start`
- Job de cargos (colegiaturas y vencidos): `cd backend && npm run job:cargos`
- Frontend: `cd frontend && npm install && npm run dev:alumnos` (o `dev:admin`, `dev:landing`)
- Build frontend: `cd frontend && npm run build`
- Typecheck frontend: `cd frontend && npm run typecheck`
- Pruebas: `cd backend && npm test` (node:test + supertest + mongodb-memory-server; no usa BD ni claves reales).
  Archivos en backend/test/*.test.js; ayudas en test/helpers.js; Stripe simulado en test/setup/.
- Una sola prueba: `cd backend && node --test --test-name-pattern="RN04" test/reinscripcion.test.js`
- Lint: NO EXISTE (sin ESLint ni Prettier). Lo más cercano es `npm run typecheck` en frontend.
- Colección manual de Postman: backend/postman/

# Reglas
- Cada prueba cita la HU, RF o RN que verifica.
- No leer ni imprimir .env ni .env.* (bloqueado en .claude/settings.json).
  Los nombres de las variables y sus valores por defecto están en backend/src/config/env.js.
- Stripe solo en modo prueba; nunca claves live.
- Datos de prueba ficticios; nunca datos reales de alumnos.
- Si una prueba falla por un bug, repórtalo antes de cambiar el código de la app.
- Ante una decisión importante, dame opciones y registra la elegida en docs/DECISIONES.md.
