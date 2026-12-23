Especificación — Plataforma Kairos

Instituto Kairos Online: preparatoria en línea en México para quienes trabajan o no pueden asistir a una escuela presencial, y para aspirantes que no ingresaron a la UNAM.

Este documento dice qué debe hacer la plataforma. Para saber qué está implementado y qué tiene pruebas, ver docs/TRAZABILIDAD.md. Para el estado actual, ver docs/ESTADO.md.

Última revisión: 2026-12-21 (se incorporaron las diferencias SPEC↔código decididas con el socio).

Convenciones

Los IDs (HU, RF, RNF, RN) son permanentes: no se renumeran ni se reutilizan. Si algo se elimina, se marca como [ELIMINADO].
Cada prueba cita el ID que verifica.
[PROPUESTO]: agregado en la revisión, pendiente de aprobación de los socios.
[POR CONFIRMAR]: falta una decisión antes de implementar.
[PENDIENTE]: aprobado, pero se deja para una etapa posterior.
1. Roles
Rol	Descripción
Visitante	Consulta la landing page y deja solicitudes de información
Aspirante	Tiene cuenta y está en proceso de admisión
Estudiante	Aspirante aceptado, con matrícula asignada
Estudiante en baja temporal o egresado	Solo consulta: expediente, calificaciones, pagos y avisos (RF19, HU23)
Docente (maestro)	Gestiona sus clases: material, salón virtual, actividades y exámenes, asistencia y calificaciones; envía avisos a sus cursos. Trabaja en el portal de personal, no en la plataforma académica de los estudiantes
Control Escolar	Valida expedientes, inscribe, registra calificaciones y emite documentos
Administrador	Registra y concilia pagos; administra la plataforma
Padre o tutor [PROPUESTO]	Responsable de un aspirante o estudiante menor de edad
Cosa a considerar: hoy Control Escolar y Administrador son un solo rol en el sistema (`admin`). Así se queda por ahora; separar funciones queda anotado en la sección 6.
2. Historias de usuario
Aspirante
HU01: Como aspirante, quiero registrarme desde la landing para iniciar mi proceso de admisión. Recibo un folio; Control Escolar me contacta y me entrega un usuario y una contraseña temporal (vigencia de 15 días) para entrar al portal, cambiar mi contraseña y llenar mi solicitud.
HU02: Como aspirante, quiero capturar y subir mis datos personales y de contacto, para proporcionar la información necesaria para mi expediente.
HU03: Como aspirante, quiero consultar el estado de validación de cada documento, para saber si debo corregir o entregar información adicional.
HU04: Como aspirante, quiero consultar el estado de mi admisión, para saber si fui aceptado, estoy pendiente o mi solicitud fue rechazada. Si me rechazan, conservo el acceso para ver el resultado y el motivo, pero ya no puedo modificar mi solicitud.
HU05: Como aspirante, quiero aceptar las condiciones de inscripción cuando corresponda, para formalizar mi intención de ingresar. Las acepto al enviar mi solicitud o después desde mi portal; sin aceptar la versión vigente no se me puede aceptar. Se guardan versión, fecha e IP.
[POR CONFIRMAR] Texto oficial de las condiciones (se configura su URL en el portal de alumnos).
HU06: Como aspirante, quiero pagar mi inscripción y primer semestre en línea o por transferencia, para empezar a cursar mi preparatoria.
Estudiante
HU07: Como estudiante, quiero consultar mi expediente escolar, para revisar la información registrada por la institución.
HU08: Como estudiante, quiero acceder a mis documentos y constancias, para obtener documentación institucional cuando la necesite.
HU09: Como estudiante, quiero entrar a la plataforma académica de Kairos para cursar mis materias: ver el material, entrar al salón virtual, entregar tareas, presentar exámenes y consultar mi asistencia. (Ya no se usa una plataforma externa.)
HU10: Como estudiante, quiero consultar mis calificaciones e historial académico, para conocer mi avance y situación escolar.
HU11: Como estudiante, quiero solicitar mi reinscripción, para continuar mis estudios en el siguiente periodo. Antes de solicitar veo si cumplo las condiciones (RN04) y por qué no.
HU12: Como estudiante, quiero consultar el estado de mis trámites, para dar seguimiento a mis solicitudes.
[PENDIENTE] Depende de RF14 (próxima etapa).
HU13: Como estudiante, quiero consultar comunicados y fechas importantes, para mantenerme informado sobre los procesos escolares.
HU14: Como estudiante, quiero consultar y cubrir mis obligaciones de pago cuando aplique, para mantener regularizada mi situación administrativa.
HU15: Como estudiante, quiero solicitar una baja temporal o definitiva cuando corresponda, para formalizar mi cambio de situación escolar.
[PENDIENTE] La solicitud del estudiante depende de RF14 (trámites). Hoy Control Escolar registra la baja (RF19).
HU31: Como estudiante, quiero recuperar el acceso si olvido mi contraseña. Hoy: pido a Control Escolar una contraseña temporal; al generarla se cierran mis sesiones y debo cambiarla al entrar.
HU32: Como Control Escolar, quiero asignar a un grupo a los estudiantes registrados que no tienen grupo, para que queden inscritos en los cursos de ese grupo. Solo aplica a estudiantes activos sin grupo, en grupos de un periodo abierto con cupo y del semestre que les toca (RN11). Quien quedó en un grupo de un periodo cerrado cuenta como sin grupo actual. Quien ya tiene grupo vigente se cambia con HU33.
HU33: Como Control Escolar, quiero cambiar de salón a un estudiante activo, para corregir o atender cambios de horario. El grupo nuevo debe ser de un periodo abierto, con cupo y del mismo semestre que lleva (subir de semestre es por reinscripción, RN04). Si el cambio es dentro del mismo periodo, sus materias en curso pasan al curso equivalente, con o sin calificaciones; el historial de periodos cerrados no se toca (RN06). Se pide motivo y queda en la bitácora.
[POR CONFIRMAR] Recuperación por mi cuenta (enlace por correo o código por WhatsApp): requiere conectar un proveedor de mensajes (D17).
HU16: Como estudiante, quiero pagar mi inscripción en línea para cursar el próximo semestre.
[POR CONFIRMAR] Se parece a HU06 (primer ingreso) y HU14 (obligaciones de pago). Hoy comparten el mismo flujo de pago; la reinscripción genera su cargo con el concepto de tipo "reinscripción".
Control Escolar
HU17: Como personal de Control Escolar, quiero revisar y validar expedientes de aspirantes, para determinar si cumplen con los requisitos.
HU18: Como personal de Control Escolar, quiero asignar una matrícula a un aspirante aceptado, para identificar formalmente al estudiante.
HU19: Como personal de Control Escolar, quiero inscribir estudiantes en periodos escolares, para mantener actualizado el control escolar.
HU20: Como personal de Control Escolar, quiero gestionar reinscripciones, para mantener actualizada la situación de los estudiantes.
HU21: Como personal de Control Escolar, quiero registrar y validar calificaciones, para mantener el historial académico oficial.
HU22: Como personal de Control Escolar, quiero generar o registrar documentos escolares, para proporcionar constancias, historiales y documentación institucional.
HU23: Como personal de Control Escolar, quiero gestionar el proceso de egreso y certificación, para cerrar correctamente el expediente de los estudiantes que concluyeron sus estudios. El egreso se registra si no hay materias en curso ni adeudos; el egresado conserva acceso de consulta.
[PENDIENTE] Certificación: depende de RF20 y RF21.
Administrador
HU24: Como administrador, quiero registrar y conciliar pagos, para mantener actualizado el estado financiero del estudiante.
Padre o tutor [PROPUESTO]
HU25 [PROPUESTO]: Como padre o tutor de un menor, quiero autorizar su inscripción y consultar su situación escolar y de pagos, para acompañar su proceso.
Docente (maestro)
HU26: Como docente, quiero ver mis cursos y organizar su material por unidades, con el enlace a mi salón virtual, para que mis estudiantes tengan todo en un lugar.
HU27: Como docente, quiero crear tareas y exámenes en línea, recibir entregas y calificarlas, para evaluar a mis estudiantes.
HU28: Como docente, quiero pasar lista, para llevar el registro de asistencia de cada sesión.
HU29: Como docente, quiero capturar y publicar las calificaciones por corte, para que el estudiante las vea y queden en su historial.
HU30: Como docente, quiero enviar avisos a mis cursos y consultar un calendario con las actividades de mis cursos, para mantener informados a mis grupos.
3. Requerimientos funcionales
Landing page
RF01: El sistema deberá mostrar información institucional, oferta educativa, requisitos, proceso de admisión, medios de contacto y preguntas frecuentes.
RF02: El sistema deberá permitir registrar solicitudes de información, con: nombre, correo, teléfono, fecha de inicio, modalidad y dónde escuchó de nosotros.
Admisión
RF03: El sistema deberá permitir crear y gestionar expedientes de aspirantes.
RF04: El sistema deberá permitir capturar y actualizar los datos personales requeridos.
RF05: El sistema deberá permitir cargar, consultar y reemplazar documentos.
RF06: Control Escolar deberá poder aprobar documentos, rechazarlos y solicitar correcciones, registrando el motivo y la fecha.
RF07: El sistema deberá manejar estados configurables del proceso de admisión.
Estados del sistema: registrada, en revisión, con observaciones, lista para aceptar (se calculan solos según los documentos), en espera (manual), aceptada y rechazada. Control Escolar puede cambiar el nombre, el mensaje para el aspirante y el color de cada uno, y crear estados propios que se asignan a mano con motivo. Un estado manual detiene el cálculo automático hasta que se regresa a "automático". El aspirante ve el nombre y el mensaje del estado en su portal.
Matrícula e inscripción
RF08: El sistema deberá permitir asignar una matrícula única a cada estudiante.
RF09: El sistema deberá permitir registrar la inscripción de un estudiante a un periodo.
RF10: El sistema deberá permitir solicitar, revisar, aprobar y registrar reinscripciones.
Flujo: el estudiante solicita para un periodo planeado o activo → Control Escolar aprueba o rechaza con motivo (se vuelven a revisar las condiciones de RN04) → Control Escolar registra en un grupo del periodo destino; se inscribe en los cursos del grupo y se genera el cargo de reinscripción si hay un concepto activo de ese tipo. El estudiante puede cancelar mientras está "solicitada". Una solicitud viva por periodo.
Expediente
RF11: El sistema deberá mantener un expediente integral del estudiante, que relacione: datos personales, documentos, inscripciones, reinscripciones, historial académico, calificaciones (incluido historial pasado), trámites, pagos, constancias, bajas y egreso.
Historial académico
RF12: El sistema deberá conservar el historial académico del estudiante por periodo.
RF13: El sistema deberá permitir registrar y calcular las calificaciones en la plataforma académica propia (por actividad, examen y corte), con publicación del docente y corrección de Control Escolar.
(Se eliminó la importación o sincronización desde una plataforma externa: ya no se utilizará.)
Trámites
RF14: El sistema deberá permitir crear, consultar, actualizar y cerrar solicitudes administrativas. Ejemplos: constancia, historial, reinscripción, cambio de datos, baja temporal, baja definitiva, solicitud de documento y otros trámites institucionales.
[PENDIENTE] Próxima etapa.
Documentos
RF15: El sistema deberá permitir generar y consultar documentos institucionales autorizados, que podrán incluir folio, fecha, matrícula, nombre del estudiante y firma cuando corresponda.
[POR CONFIRMAR] Formato oficial según el tipo de incorporación (SEP o UNAM). Se espera esa confirmación antes de implementar. Hoy solo existe el kárdex imprimible (RF29).
Comunicación
RF16: El sistema deberá permitir publicar comunicados segmentados. Segmentos: toda la comunidad, estudiantes, aspirantes, docentes, padres y tutores, un grupo, un curso, uno o varios periodos, uno o varios semestres, situación escolar (activos, baja temporal, egresados), nuevo ingreso (periodo de ingreso = periodo activo) y egresados.
RF17: El sistema deberá mostrar un calendario con las actividades y fechas de entrega de los cursos, para estudiantes y docentes.
(Se mantiene el calendario actual; no se hará un calendario administrativo aparte.)
Finanzas
RF18: Cuando corresponda, el sistema deberá registrar conceptos de cobro, pagos, adeudos, fechas de vencimiento, comprobantes y estado de cuenta.
Medios de pago: en línea (Stripe), transferencia y efectivo.
Stripe: PaymentIntents + Elements, confirmación solo por webhook firmado, solo en modo prueba. Un nuevo intento cancela el intento pendiente anterior de los mismos cargos. Falta configurar las claves de prueba y probar de punta a punta con la CLI de Stripe.
Bajas
RF19: El sistema deberá permitir gestionar baja temporal, baja definitiva, reingreso, reincorporación y otros movimientos autorizados.
Movimientos: baja temporal (estudiante → baja temporal, con acceso de consulta), baja definitiva (estudiante o baja temporal → baja, sin acceso), reingreso (baja temporal → estudiante, con grupo opcional), reincorporación (baja → estudiante, con grupo obligatorio), egreso (HU23). Cada movimiento pide motivo, queda en el expediente y en la bitácora, y nada se borra.
Egreso y certificación
RF20: El sistema deberá identificar a los estudiantes que cumplen las condiciones definidas para iniciar su proceso de egreso (por ejemplo: créditos, asistencias, sin adeudos).
[PENDIENTE] Requisitos según el tipo de incorporación. Hoy solo se verifica: sin materias en curso y sin adeudos (HU23).
RF21: El sistema deberá permitir gestionar el expediente y el estado del proceso de certificación.
[PENDIENTE] Requisitos de certificación según el tipo de incorporación (SEP o UNAM).
Seguridad y auditoría [PROPUESTO]
RF22 [PROPUESTO]: El sistema deberá controlar el acceso por rol: cada usuario solo ve y modifica la información que su rol permite.
RF23 [PROPUESTO]: El sistema deberá registrar en una bitácora los cambios a expedientes, calificaciones, documentos y pagos: quién, qué, cuándo, valor anterior y valor nuevo.
Plataforma académica y operación (lo que ya existía en el código y no estaba en el SPEC)
RF24: El sistema deberá permitir a Control Escolar administrar catálogos: personal (docentes y Control Escolar), materias, grupos, periodos, conceptos de pago y estados de admisión.
Periodos: semestres por ciclo escolar (el ciclo empieza en agosto): Ago–Ene y Feb–Jul, sin huecos. Se generan con un botón, solo hay un periodo activo, y el cambio de semestre cierra el activo (RN06) y activa el siguiente.
[POR CONFIRMAR] Fechas oficiales de cada semestre (se pueden ajustar mientras el periodo no esté cerrado).
RF25: El sistema deberá permitir crear cursos (materia + grupo + docente) y que el docente organice su material por unidades, con enlace a un salón virtual.
RF26: El sistema deberá permitir tareas con entrega de archivos y exámenes en línea con tiempo, intentos y calificación automática o manual.
RF27: El sistema deberá permitir registrar asistencia por sesión y calcular el porcentaje de cada estudiante.
RF28: El sistema deberá calcular la calificación de cada corte a partir de las actividades, permitir su edición manual, publicarla y calcular la final al cerrar el curso o el periodo.
RF29: El sistema deberá generar el kárdex imprimible del estudiante (sin folio ni firma oficial hasta resolver RF15).
RF30: El sistema deberá generar las colegiaturas mensuales y marcar los cargos vencidos con un proceso programado que se pueda volver a correr sin duplicar (RNF7).
RF31: El sistema deberá permitir mover estudiantes entre grupos y cursos dentro de un periodo abierto.
RF32: El sistema deberá mostrar tableros de resumen: a Control Escolar (aspirantes, pagos, bajas) y al docente (sus cursos, entregas por calificar).
4. Requerimientos no funcionales
Respaldos
RNF1: La base de datos y los documentos en la nube deberán contar con respaldos periódicos.
[POR CONFIRMAR] Frecuencia, tiempo de conservación y prueba periódica de restauración.
Seguridad y privacidad
RNF2: Los datos personales se tratarán conforme a la LFPDPPP. El aviso de privacidad se acepta al registrarse en la landing; el servidor rechaza el registro sin aceptación y guarda versión, fecha e IP.
RNF3 [PROPUESTO]: Los documentos de los expedientes se almacenarán cifrados y solo serán accesibles con autorización (nunca por URL pública).
RNF4 [PROPUESTO]: La plataforma no almacenará datos de tarjetas; el cobro en línea lo procesará Stripe.
RNF5 [PROPUESTO]: Las contraseñas se guardarán con un algoritmo de hash seguro y habrá protección contra intentos repetidos de inicio de sesión.
RNF6 [PROPUESTO]: Las cuentas de Control Escolar y Administrador usarán autenticación de dos factores.
[PENDIENTE] Etapa posterior.
Operación [PROPUESTO]
RNF7 [PROPUESTO]: Los jobs deberán poder reintentarse sin duplicar efectos y registrar sus fallas.
RNF8 [PROPUESTO]: [POR CONFIRMAR] Tiempo de respuesta y número de usuarios simultáneos esperados (por ejemplo, en periodo de inscripciones).
5. Reglas de negocio
RN01: Cada estudiante deberá contar con una matrícula única.
RN02: Una matrícula no podrá estar asignada simultáneamente a dos estudiantes.
RN03: Toda inscripción deberá estar asociada a un periodo escolar.
RN04: La reinscripción deberá respetar las condiciones académicas y administrativas aplicables. Condiciones: estar en estado estudiante, no tener cargos vencidos, no tener materias en curso, y no rebasar el máximo de materias reprobadas en el último periodo (configurable, 2 por defecto). Se revisan al solicitar, al aprobar y al registrar.
[POR CONFIRMAR] Valores definitivos con los socios (máximo de reprobadas; si cuentan los cargos pendientes no vencidos).
RN05: Todo documento rechazado deberá conservar el motivo del rechazo.
RN06: Un periodo cerrado es solo histórico: nadie (ni Control Escolar) puede modificar sus calificaciones, asistencias, actividades, entregas, material, inscripciones ni grupos, ni reabrirlo. Un periodo solo se cierra con la acción "Cerrar periodo".
RN07 [PROPUESTO]: El estado de un pago solo cambia por la confirmación de Stripe (webhook) o por la validación de un administrador; nunca por lo que informe el navegador.
RN08 [ELIMINADO]: (Un pago por transferencia o en efectivo requiere comprobante y validación de un administrador.) Eliminado por decisión del socio el 2026-12-21.
RN09 [PROPUESTO]: La inscripción de un menor de edad requiere la autorización de su padre o tutor.
RN10 [PROPUESTO]: Un estudiante solo puede ver su propio expediente, calificaciones, documentos y pagos.
RN11: Todo estudiante nuevo inicia en 1.er semestre. Por ahora no hay ingresos tardíos ni revalidación: el pre-registro no pregunta el semestre, al aceptar a un aspirante solo se elige un grupo de 1.er semestre, y un estudiante sin historial solo se asigna a grupos de 1.er semestre. Un estudiante con historial se asigna al semestre que lleva.
6. Pendientes de definir y cosas a considerar
Tipo de incorporación: SEP o UNAM. Afecta RF15, RF20 y RF21.
Roles: Control Escolar y Administrador son hoy un solo rol (`admin`). Se deja así por ahora; considerar separarlos si finanzas y Control Escolar son personas distintas o si se exige separar funciones (ver docs/SEGURIDAD.md).
Diferencia entre HU06, HU14 y HU16.
Condiciones de RN04 y texto oficial de las condiciones de inscripción (HU05).
Aprobación de los elementos [PROPUESTO].
Stripe: claves de prueba y prueba de punta a punta con la CLI.
Metas de rendimiento y de respaldos (RNF1, RNF8).
Próxima etapa: RF14 (trámites, y con ello HU12 y HU15), RF20, RF21 y RNF6 (2FA).
