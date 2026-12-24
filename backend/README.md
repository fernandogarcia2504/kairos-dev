# API · Instituto Kairos Online

Node 20+ · Express 5 · MongoDB (Mongoose 9) · JavaScript (CommonJS).

## Arranque

```bash
cd backend
npm install
cp .env.example .env           # cambia los valores (sobre todo los 4 secretos JWT)
docker compose up -d           # MongoDB local como replica set (o usa el tuyo)
npm run crear-admin -- "Tu Nombre" tu@correo.com   # imprime una contraseña temporal
npm run dev
```

> **Replica set obligatorio.** Aceptar aspirante, registrar/validar pagos y mover estudiantes usan
> transacciones; MongoDB solo las permite en replica set (puede ser de un nodo). Con el
> `docker-compose.yml` incluido usa `MONGODB_URI=mongodb://127.0.0.1:27017/kairos?replicaSet=rs0&directConnection=true`.
> En Proxmox: arranca `mongod --replSet rs0` y ejecuta una vez `rs.initiate()` en `mongosh`.

Prueba rápida sin subdominios (con `PORTALES_POR_RUTA=true`):

```
POST http://localhost:3000/admin/auth/login     { "usuario": "tu@correo.com", "password": "…" }
PUT  http://localhost:3000/admin/auth/password  { "actual": "…", "nueva": "…" }
```

Las sesiones viajan en cookies `httpOnly`; en Postman se guardan solas. Desde el front usa `credentials: 'include'`.

## Estructura

```
src/
  server.js          levanta el servidor y conecta a Mongo
  app.js             middlewares globales y montaje de los dos portales
  config/            env (validado con zod), db, constantes
  models/            un archivo por colección (Actividad incluye los discriminators tarea/examen)
  middlewares/       auth (autenticar/autorizar), validate (zod), rateLimit, errorHandler, portal
  validators/        esquemas zod de los endpoints con reglas de negocio
  services/          lógica de negocio (aquí van las reglas; los controladores solo llaman)
  controllers/       crud.factory + admin/* + alumnos/*
  routes/            admin.routes.js · alumnos.routes.js
  jobs/              cargos.job.js (colegiaturas del mes y vencidos; ponlo en cron)
  scripts/           crear-admin.js
```

## Seguridad: los tres niveles

1. **¿Quién eres?** `autenticar(portal)` verifica el token con el secreto *de ese portal* y vuelve a leer
   al usuario en la BD (baja, cambio de rol o logout aplican al instante).
2. **¿Qué puedes hacer?** `autorizar('admin', 'docente')`. El rol sale de `Personal.rol` o de `Alumno.estado`.
3. **¿Es tuyo?** `services/permisos.js`: un docente solo toca sus cursos; un alumno solo sus datos
   (`alumno_id` siempre sale de `req.user`, nunca del body).

Además: contraseñas con bcrypt, cookies `httpOnly` + `sameSite=strict` por subdominio, refresh token con
revocación (`token_version`), límite de intentos de login, contraseña temporal obligatoria de cambiar,
lista blanca de campos en cada escritura, helmet, CORS por origen y bitácora de acciones sensibles.

## Endpoints

### Portal `admin.` (Personal)

| Método | Ruta | Rol |
|---|---|---|
| POST | `/auth/login` · `/auth/refresh` · `/auth/logout` | — |
| PUT / GET | `/auth/password` · `/auth/me` | sesión |
| CRUD | `/personal` (+ `POST /personal/:id/restablecer-password`) | admin |
| CRUD | `/periodos` (+ `POST /:id/cerrar`) · `/materias` · `/grupos` (+ `GET /:id/ocupacion`) | admin (lectura: docente) |
| CRUD | `/conceptos-pago` | admin |
| CRUD | `/cursos` | admin (docente: lee los suyos) |
| PUT | `/cursos/:id/docente` | admin |
| POST | `/cursos/:id/inscripciones` | admin |
| GET | `/cursos/:id/estudiantes` · `/cursos/:id/libreta` | admin, docente dueño |
| POST | `/cursos/:id/asistencias` · `/cursos/:id/calificaciones/:corte/publicar` | admin, docente dueño |
| POST/PUT/DELETE | `/cursos/:id/material[/:materialId]` (+ `GET …/vistas`) | admin, docente dueño |
| CRUD | `/actividades` (body `tipo: tarea \| examen`; `curso_ids` para varios grupos) | admin, docente dueño |
| GET / PATCH | `/entregas` · `/entregas/:id` · `/entregas/:id/calificar` | admin, docente dueño |
| PUT | `/inscripciones/:id/calificaciones/:corte` · `/inscripciones/:id/observaciones` | admin, docente dueño |
| GET | `/aspirantes` · `/aspirantes/resumen` · `/aspirantes/:id` | admin |
| POST | `/aspirantes/:id/credenciales` · `/aspirantes/:id/aceptar` · `/aspirantes/:id/rechazar` | admin |
| PATCH | `/aspirantes/:id/documentos/:tipo` | admin |
| GET / PUT / PATCH / DELETE | `/alumnos` · `/alumnos/:id` · `/alumnos/:id/estado` · `/alumnos/:id/historial` | admin |
| POST | `/alumnos/mover` | admin |
| GET / POST / PUT | `/cargos` · `/cargos/:id` · `/cargos/:id/cancelar` | admin |
| GET / POST / PATCH | `/pagos` · `/pagos/:id` · `/pagos/:id/validar` · `/pagos/:id/rechazar` | admin |
| CRUD | `/avisos` | admin (docente: solo a sus cursos) |
| GET | `/bitacora` | admin |

### Portal `alumnos.` (Alumno)

| Método | Ruta | Rol |
|---|---|---|
| POST | `/publico/aspirantes` (landing) | — |
| POST | `/auth/login` · `/auth/refresh` · `/auth/logout` | — |
| GET / PUT | `/solicitud` · `PUT /solicitud/documentos/:tipo` · `POST /solicitud/enviar` | aspirante |
| GET | `/expediente` · `/cursos` · `/cursos/:cursoId` · `/cursos/:cursoId/entregas` | estudiante |
| POST | `/cursos/:cursoId/material/:materialId/visto` | estudiante |
| GET | `/actividades` (calendario) | estudiante |
| POST | `/actividades/:id/entregas` (tarea) · `/actividades/:id/intentos` (iniciar examen) | estudiante |
| POST / GET | `/entregas/:id/enviar` (examen) · `/entregas/:id/resultado` | estudiante |
| GET | `/calificaciones` · `/cargos` · `/pagos` · `/avisos` | estudiante |
| POST | `/pagos/checkout` | estudiante |

### Otros

`GET /salud` · `POST /webhooks/stripe` (body crudo, firma verificada).

## Archivos (S3)

Flujo: el front pide `POST /archivos/subir` → recibe una URL prefirmada → sube el archivo **directo a S3** con `PUT`
→ guarda la `ref` (`s3:clave`) en el endpoint de siempre (documento, entrega, material…). Para verlo:
`GET /archivos/url?ref=s3:…` devuelve una URL temporal (5 min) solo si el usuario tiene permiso.

Las claves llevan al dueño (`aspirantes/<alumno>/…`, `entregas/<curso>/<actividad>/<alumno>/…`, `cursos/<curso>/material/…`)
y el backend verifica esa carpeta al guardar y al descargar: nadie puede adjuntar ni abrir archivos ajenos.

**Bucket** (privado, sin acceso público). Política CORS del bucket (cambia los orígenes):

```json
[{ "AllowedOrigins": ["http://alumnos.localhost:5173", "http://admin.localhost:5174", "https://alumnos.kairos.edu.mx", "https://admin.kairos.edu.mx"],
   "AllowedMethods": ["PUT", "GET"], "AllowedHeaders": ["Content-Type", "Content-Length"], "MaxAgeSeconds": 3000 }]
```

**Usuario IAM** solo con permiso sobre ese bucket:

```json
{ "Version": "2012-10-17", "Statement": [{ "Effect": "Allow", "Action": ["s3:PutObject", "s3:GetObject"], "Resource": "arn:aws:s3:::TU-BUCKET/*" }] }
```

Variables: `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` (y `S3_ENDPOINT` solo para R2/MinIO).

## Pendientes conocidos

- **Notificaciones:** `services/notificacion.service.js` solo imprime en consola; ahí se conecta correo/WhatsApp.
- **Pruebas automáticas**: `npm test` (node:test + supertest + mongodb-memory-server), incluye jobs y control de acceso de todas las rutas.
- **Pruebas no funcionales** (aparte, datos ficticios en memoria): `npm run prueba:carga` (metas provisionales de RNF8) y `npm run prueba:respaldo` (mongodump → borrar → mongorestore; requiere `brew install mongodb-database-tools`).
- **Variables nuevas** (agregarlas a tu `.env` si las necesitas): `LIMITE_GENERAL_POR_MIN` (300 por defecto) y `STRIPE_PERMITIR_LIVE` (solo producción; en beta la app no arranca con claves `sk_live_`).
- **Matrícula A + 4 dígitos** = máximo 10,000 matrículas; el servicio reintenta si sale repetida.
