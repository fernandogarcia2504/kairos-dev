# Seguridad — Plataforma Kairos

Última revisión: 2026-12-21 (actualizada tras los cambios SPEC↔código; R4, R5, R8 y R9 corregidos con pruebas). Sale de leer el código, sin ejecutarlo ni hacer pruebas de penetración. No es la auditoría del bloque 5 de `docs/ESTADO.md`: es la línea base para hacerla.
[POR CONFIRMAR] = no se puede saber desde el código.

---

## 1. Roles y permisos

### Roles del SPEC frente a roles del código

| Rol en SPEC | Rol en código | Dónde se define |
|---|---|---|
| Visitante | Sin sesión: `POST /publico/aspirantes` | `backend/src/routes/alumnos.routes.js` |
| Aspirante | `Alumno.estado = 'aspirante'` | `backend/src/services/portales.js` |
| Estudiante | `Alumno.estado = 'estudiante'` | `backend/src/services/portales.js` |
| Estudiante en baja temporal o egresado (solo consulta) | `Alumno.estado = 'baja_temporal' \| 'egresado'` | `backend/src/config/constantes.js` (`ESTADOS_CON_ACCESO`), `backend/src/routes/alumnos.routes.js` (grupo `consulta`) |
| Control Escolar | `Personal.rol = 'admin'` (mismo rol que Administrador) | `backend/src/config/constantes.js` |
| Administrador | `Personal.rol = 'admin'` | `backend/src/config/constantes.js` |
| Docente (maestro) | `Personal.rol = 'docente'` | `backend/src/config/constantes.js` |
| Padre o tutor [PROPUESTO] | No existe | — |

Solo `baja` (baja definitiva) no puede iniciar sesión (`puedeEntrar` en `portales.js`); la baja definitiva además invalida las sesiones abiertas (`token_version`). `baja_temporal` y `egresado` entran solo a consulta: expediente, calificaciones, cargos, pagos y avisos; no pueden reinscribirse ni entregar actividades. El aspirante rechazado conserva acceso de solo lectura a su solicitud.

### Cómo se controla el acceso (tres niveles)

1. **Autenticación**: `autenticar(portal)` en `backend/src/middlewares/auth.js`. Verifica el JWT de la cookie con el secreto de ese portal y vuelve a leer al usuario en la BD en cada petición; si cambió `token_version`, está inactivo o su clave de aspirante venció, la sesión se rechaza.
2. **Rol**: `autorizar(...roles)` en cada ruta (`backend/src/routes/*.routes.js`).
3. **Propiedad del dato**: `backend/src/services/permisos.js` (el docente solo toca sus cursos; el alumno solo cursos donde está inscrito) y, en el portal de alumnos, todo se filtra por `req.user.id`; nunca se toma `alumno_id` del cliente.

Además: `exigirPasswordActualizada` bloquea todo (salvo `/auth`) mientras la contraseña sea temporal.

### Matriz de permisos (resumen)

| Recurso | Visitante | Aspirante | Estudiante | Docente | Admin |
|---|---|---|---|---|---|
| Registro desde landing | Crear | — | — | — | — |
| Su solicitud y documentos | — | Leer/editar mientras sea editable | — | — | — |
| Aspirantes (revisar, aceptar, rechazar, credenciales) | — | — | — | — | Todo |
| Expediente de estudiante | — | — | Leer el suyo | Ficha de alumnos de sus cursos | Leer/editar/baja/borrar |
| Cursos, material, actividades, asistencia | — | — | Leer los suyos, entregar | Sus cursos | Todo |
| Calificaciones | — | — | Leer las suyas publicadas | Calificar y publicar en sus cursos; no editar lo publicado | Todo, incluido corregir lo publicado |
| Cargos y pagos | — | — | Leer los suyos, pagar en línea | — | Todo (registrar, validar, rechazar, cancelar) |
| Avisos | — | Leer generales y de aspirantes | Leer los que le tocan | Crear solo para sus cursos | Todo |
| Personal, catálogos, periodos | — | — | — | Leer catálogos | Todo |
| Reinscripción | — | — | Solicitar y cancelar la suya (solo `estudiante`) | — | Revisar y registrar |
| Movimientos y egreso | — | — | — | — | Registrar |
| Estados de admisión | — | — | — | — | Todo |
| Bitácora | — | — | — | — | Leer |
| Archivos (URL de descarga) | — | Sus documentos | Sus entregas, material de sus cursos, sus comprobantes | Archivos de sus cursos | Todo |
| `avisos/` y `publico/` en S3 | — | Leer | Leer | Leer (y subir a `avisos/`) | Leer y subir |

---

## 2. Datos sensibles

| Dato | Dónde | Sensibilidad |
|---|---|---|
| Nombre, fecha de nacimiento, edad, sexo, lugar de nacimiento | `Alumno.expediente` | Personal |
| Domicilio completo | `Alumno.expediente.domicilio` | Personal |
| Teléfono, correo | `Alumno.medios_contacto`, `Personal` | Personal |
| Contacto de emergencia (nombre, parentesco, celular) | `Alumno.contacto_emergencia` | Personal de un tercero |
| Acta de nacimiento, CURP, certificado de secundaria, comprobante de domicilio, fotografía, INE del tutor | S3 `aspirantes/<id>/<tipo>/` | Alta: documentos de identidad; incluye a menores de edad y a terceros (tutor) |
| Calificaciones, asistencia, kárdex | `Inscripcion`, `Entrega` | Personal (académico) |
| Cargos, pagos, comprobantes de transferencia | `Cargo`, `Pago`, S3 `comprobantes/<alumno>/` | Financiero |
| Hash de contraseña, `token_version` | `Alumno.acceso`, `Personal` (`select: false`) | Credencial |
| Secretos JWT, credenciales S3, URI de MongoDB, claves Stripe | `backend/.env` | Crítica |

Menores de edad: el sistema calcula `edad` y pide INE del tutor, pero no hay rol ni autorización del tutor (RN09 [PROPUESTO]). Tratamiento conforme a LFPDPPP: [POR CONFIRMAR] (RNF2 [PROPUESTO]).

---

## 3. Cómo se guardan hoy

### Contraseñas
- Hash con **bcrypt** (`bcryptjs`), `BCRYPT_ROUNDS` mínimo 10, por defecto 12 (`backend/src/services/auth.service.js`).
- El hash no sale en las consultas (`select: false`).
- Comparación contra un hash falso cuando el usuario no existe, para no revelar qué usuarios existen por el tiempo de respuesta.
- Límite de intentos de login: `LOGIN_MAX_INTENTOS` (5) por IP + usuario en `LOGIN_VENTANA_MIN` (15 min); solo cuentan los fallidos. Se guarda **en memoria del proceso**.
- Contraseñas temporales (aspirante, estudiante aceptado, personal nuevo): obligatorias de cambiar; vigencia de 15 días para aspirantes.
- Nueva contraseña: mínimo 10 caracteres, con letras y números.
- Sin 2FA.

### Documentos
- S3 o compatible (R2, MinIO), bucket privado según `backend/README.md` (configuración real del bucket: [POR CONFIRMAR]).
- Subida: el API firma una URL de `PUT` por 10 min con tipo y tamaño fijos; el archivo no pasa por el API. Extensiones y tamaño máximo por propósito (`REGLAS` en `backend/src/services/archivo.service.js`).
- Descarga: URL firmada por 5 min, solo si `puedeLeer` lo permite según la carpeta de la clave.
- Al guardar una referencia se verifica que esté en la carpeta del dueño (`asegurarRefEnPrefijo`).
- Cifrado en reposo: no se configura en código (S3 cifra con SSE-S3 por defecto desde 2023; R2/MinIO: [POR CONFIRMAR]).
- No hay antivirus ni verificación del contenido real del archivo (solo la extensión declarada).

### Tarjetas
- No se guardan. El navegador manda la tarjeta a Stripe (Elements); el servidor solo guarda el id del PaymentIntent.

---

## 4. Riesgos evidentes

| # | Severidad | Riesgo | Dónde | Qué hacer |
|---|---|---|---|---|
| R1 | **Crítica** (mitigación parcial) | `backend/.env` estuvo versionado y subido a GitHub (commit `b366d32`). Contiene los 4 secretos JWT, una `MONGODB_URI` de Atlas con usuario y contraseña, y llaves de acceso S3. Con los secretos JWT se puede firmar un token de admin. Visibilidad del repo: [POR CONFIRMAR] | historial de git | **Hecho:** se quitó del repositorio (commit `5c3182b`, 2026-12-22). **Falta:** rotar los secretos JWT, la contraseña de MongoDB y las llaves S3 (siguen en el historial), revisar accesos en Atlas y S3, y limpiar el historial (git filter-repo o BFG) si el repo es o fue público |
| R2 | Alta → **Corregido 2026-12-23** | Las contraseñas temporales se imprimían en la consola del servidor dentro del texto de las notificaciones, junto con teléfono y correo | `backend/src/services/notificacion.service.js` | El log solo lleva canal, asunto y destinatario enmascarado; nunca el cuerpo. El personal recibe la contraseña en la respuesta de la API. Prueba: seguridad.test.js. **Pendiente al conectar proveedor:** enviar un enlace de activación en lugar de la contraseña |
| R3 | Alta (aceptado por ahora) | Un solo rol `admin` concentra admisión, calificaciones, pagos y alta de personal; sin 2FA (RNF6). Un admin puede restablecer la contraseña de otro admin y recibirla en la respuesta (toma de cuenta). El socio decidió mantener un solo rol por ahora; 2FA queda Pendiente | `backend/src/config/constantes.js`, `personal.controller.js` (`restablecerPassword`) | Separar roles, 2FA para personal y prohibir restablecer entre admins o pedir la contraseña de quien lo hace |
| R4 | Media → **Corregido 2026-12-23** | Pagos en línea que se aplicaban de más o a cargos cancelados (intentos fallidos aún cobrables, pago en caja o cancelación con un intento vivo) | `backend/src/services/pago.service.js`, `cargo.service.js` | Antes de un checkout, un pago en caja o cancelar un cargo se cancelan en Stripe todos los intentos cobrables (también los fallidos); si Stripe no deja, 409. `aplicarPago` nunca pasa del saldo ni aplica a cargos cancelados: el sobrante queda en bitácora (`pago_excedente`). PaymentIntent con llave de idempotencia. Prueba: pagos.stripe.test.js |
| R5 | Media | Si el monto cobrado no coincide, el webhook solo escribe en consola y responde 200: nadie se entera | `backend/src/services/pago.service.js` | **Corregido 2026-12-21:** queda en bitácora (`webhook_monto_no_coincide`) y el pago no se valida. Prueba: backend/test/pagos.stripe.test.js |
| R6 | Media → **Corregido 2026-12-23** | Documentos, entregas y comprobantes aceptaban URLs externas, y el portal del docente las incrustaba en un iframe | `backend/src/validators/index.js` (`refS3`), `fa/admin/.../CalificarPage.tsx`, `MaterialDetalle.tsx` | Lo que sube un usuario solo acepta `s3:`; solo se incrusta lo que vive en la plataforma. Prueba: urls.test.js |
| R7 | Media | Comprobantes de transferencia por WhatsApp: datos financieros fuera de la plataforma y sin rastro | `frontend/apps/alumnos/src/features/pagos/PagosPage.tsx` | Subida de comprobante en la plataforma (RN08 se eliminó del SPEC; el riesgo sigue) |
| R8 | Media | La aceptación del aviso de privacidad no se guarda (casilla solo en el navegador) | `frontend/apps/landing/.../Registro.tsx` | **Corregido 2026-12-21:** el servidor exige `acepto_privacidad` y guarda versión, fecha e IP. Prueba: backend/test/admision.test.js |
| R9 | Media | Cerrar un periodo no bloquea cambios: calificaciones en borrador, asistencias y actividades siguen editables; el admin puede reabrir el periodo con `PUT /periodos/:id` | `escolar.service.js`, `calificacion.service.js`, `catalogos.controller.js` | **Corregido 2026-12-21:** `asegurarPeriodoAbierto` / `asegurarCursoAbierto` en cada escritura; un periodo cerrado no se reabre ni se edita, ni por admin. Prueba: backend/test/periodo-cerrado.test.js |
| R10 | Media | Límite de intentos de login en memoria y por IP + usuario: sin bloqueo por cuenta (las matrículas son predecibles, `A` + 4 dígitos), se reinicia con el servidor y no se comparte entre instancias. Detrás de proxy sin `TRUST_PROXY` todo parece de la misma IP: 5 fallos bloquean a un usuario para todos y el límite general (`LIMITE_GENERAL_POR_MIN`) es para toda la escuela | `backend/src/middlewares/rateLimit.js`, `app.js` | Contador por cuenta en Mongo/Redis con espera creciente, `TRUST_PROXY` correcto y verificado al arrancar |
| R11 | Baja | Cualquier docente puede subir archivos a `avisos/`, que cualquier usuario autenticado (incluidos aspirantes) puede leer | `archivo.service.js` (`prefijoPara`, `puedeLeer`) | Limitar `avisos/` a avisos publicados |
| R12 | Baja | Fuera de producción, los errores 500 devuelven `err.message` | `backend/src/middlewares/errorHandler.js` | Confirmar que `NODE_ENV=production` en el servidor [POR CONFIRMAR] |
| R13 | Baja | Borrar un alumno no borra sus archivos en S3 | `backend/src/controllers/admin/alumno.controller.js` | Política de retención y borrado (LFPDPPP) |
| R14 | Baja | Sin registro de accesos en producción (`morgan` solo en desarrollo) | `backend/src/app.js` | Logs de acceso sin datos personales |
| R15 | Alta (parcial) | `npm audit` (2026-12-23): se corrigieron sin cambios mayores el driver de MongoDB, body-parser, semver y react-router. Queda zod < 4.6.6 (agotamiento de memoria con colecciones enormes) en backend y frontend; requiere migrar a zod 4 | `package.json` | Migrar a zod 4 (decisión pendiente, D55); correr `npm audit` en cada release |
| R16 | Media → **Corregido 2026-12-23** | Un docente podía guardar `javascript:` como URL de material de apoyo o adjunto de aviso | modelos (`models/urlSegura.js`), `packages/api/src/archivos.ts` (`abrirEnlace`) | Validador en los modelos (Actividad, Aviso, Curso, Materia): solo `s3:` o `http(s)`. El front solo abre `http(s)` con `noopener,noreferrer`, y el reproductor solo incrusta dominios de video conocidos (antes bastaba con que la URL contuviera "youtube.com"). Prueba: urls.test.js |
| R17 | Media → **Corregido 2026-12-23** | No se aplicaba el tiempo límite del examen | `backend/src/services/entrega.service.js` | Enviado después de duración + gracia (`EXAMEN_GRACIA_MIN`) o de la fecha límite: se guardan las respuestas, se califica con 0 y queda en bitácora (`examen_fuera_de_tiempo`); el docente puede recalificar. Prueba: examen.test.js |
| R18 | Media | CSRF desde subdominios del mismo sitio: `sameSite=strict` no protege si un subdominio hermano (landing u otro) se compromete; hay acciones POST sin body (p. ej. "pasar al siguiente semestre", irreversible) | `app.js`, `token.service.js` | Revisar `Origin`/`Sec-Fetch-Site` en métodos que no sean GET, o exigir `Content-Type: application/json` |
| R19 | Media → **Corregido 2026-12-23** | `COOKIE_SECURE` era `false` por defecto y nada lo obligaba en producción | `backend/src/config/env.js` | La app no arranca con `NODE_ENV=production` sin `COOKIE_SECURE=true`. Prueba: seguridad.test.js |
| R20 | Baja | El refresh token no rota de verdad (sin `jti` ni detección de reutilización) | `token.service.js`, `auth.service.js` | `jti` por sesión y revocar todo si se reutiliza uno viejo |
| R21 | Baja | Huecos en la bitácora (calificar entregas, ajustes en borrador, pase de lista, material, actividades, logins) e instantáneas completas de datos personales al borrar | `entrega.service.js`, `calificacion.service.js`, `crud.factory.js`, `alumno.controller.js` | Registrar esas acciones y guardar solo ids y campos mínimos |
| R22 | Baja | Varios: contraseñas temporales de estudiantes y personal sin vencimiento; webhook y cierre de periodo no atómicos; `ref` libre al pedir URL de subida y sin cuota; `aula_virtual_url` sin validar; pestañas sin `noopener`; algunos endpoints admin sin zod; `jwt.verify` sin `algorithms` | ver auditoría 2026-12-23 en ESTADO | Corregir por lotes junto con la optimización |

Auditoría de seguridad (bloque 5): 2026-12-23, solo lectura con el subagente `seguridad`; sus hallazgos están en R1–R22.

Controles que ya existen y conviene conservar: helmet, CORS por lista de orígenes, cookies `httpOnly`/`sameSite=strict`/sin `domain` (ojo: `strict` no protege entre subdominios del mismo sitio, R18), secretos JWT de al menos 32 caracteres validados al arrancar, `strictQuery` y filtros solo de strings contra inyección NoSQL, `pick` contra asignación masiva, transacciones en operaciones de dinero y admisión, monto del checkout calculado en el servidor, firma del webhook de Stripe verificada.

---

## 5. Por confirmar
- Visibilidad del repositorio en GitHub y si alguien más lo clonó (define el alcance de R1).
- Configuración real del bucket (público/privado, cifrado, versionado, CORS) y del usuario IAM.
- Dónde corre MongoDB en producción (Atlas u otro), respaldos y acceso de red.
- Proveedor de correo/WhatsApp y qué se registra en sus logs.
- Aviso de privacidad vigente y responsable del tratamiento de datos.
- Si el front reutiliza el `client_secret` tras un pago fallido (R4: el backend ya lo tolera).
- Nuevas variables sin valor secreto en `backend/src/config/env.js`: `REINSCRIPCION_MAX_REPROBADAS`, `AVISO_PRIVACIDAD_VERSION`, `CONDICIONES_INSCRIPCION_VERSION`. Hay que agregarlas a mano a `backend/.env.example`.
