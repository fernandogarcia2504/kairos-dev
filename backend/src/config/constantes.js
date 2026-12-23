// Catálogos compartidos por modelos, validadores y servicios.
module.exports = {
  // RN11: todo estudiante nuevo inicia en 1.er semestre (sin ingresos tardíos por ahora)
  NIVEL_INGRESO: 1,
  // baja_temporal: puede volver (reingreso). baja: baja definitiva (solo vuelve por reincorporación).
  ESTADOS_ALUMNO: ['aspirante', 'estudiante', 'baja_temporal', 'baja', 'egresado'],
  // Estados de alumno que pueden iniciar sesión en el portal (egresado y baja temporal con acceso de consulta).
  ESTADOS_CON_ACCESO: ['aspirante', 'estudiante', 'baja_temporal', 'egresado'],
  // Estados de la solicitud que maneja el sistema. Los estados extra (configurables) viven en la colección estados_admision.
  // Automáticos: dependen de los documentos. Manuales: los asigna Control Escolar.
  ESTADOS_SOLICITUD_SISTEMA: ['registrada', 'en_revision', 'con_observaciones', 'lista', 'en_espera', 'aceptada', 'rechazada'],
  ESTADOS_SOLICITUD_AUTOMATICOS: ['registrada', 'en_revision', 'con_observaciones', 'lista'],
  ESTADOS_SOLICITUD_FINALES: ['aceptada', 'rechazada'],
  TIPOS_DOCUMENTO: ['acta', 'curp', 'certificado_secundaria', 'comprobante_domicilio', 'fotografia', 'id_tutor'],
  ESTADOS_DOCUMENTO: ['pendiente', 'aceptado', 'rechazado'],
  ROLES_PERSONAL: ['admin', 'docente'],
  CORTES: ['parcial_1', 'parcial_2', 'parcial_3', 'final'],
  CATEGORIAS_PONDERACION: ['examenes', 'tareas', 'participacion'],
  TIPOS_PREGUNTA: ['opcion_multiple', 'abierta', 'archivo'],
  ESTADOS_ENTREGA: ['en_curso', 'sin_entregar', 'entregada', 'calificada'],
  ESTADOS_INSCRIPCION: ['cursando', 'aprobada', 'reprobada', 'baja'],
  ESTADOS_ASISTENCIA: ['presente', 'falta', 'retardo', 'justificada'],
  METODOS_PAGO: ['en_linea', 'transferencia', 'efectivo'],
  ESTADOS_PAGO: ['pendiente', 'por_validar', 'validado', 'rechazado'],
  ESTADOS_CARGO: ['pendiente', 'por_validar', 'pagado', 'vencido', 'cancelado'],
  TIPOS_CONCEPTO_PAGO: ['inscripcion', 'reinscripcion', 'colegiatura', 'otro'],
  // Segmentos de avisos (RF16). periodo/grupo/curso usan `ids`; semestre usa `niveles`; situacion usa `situaciones`.
  ALCANCES_AVISO: ['comunidad', 'alumnos', 'aspirantes', 'docentes', 'tutores', 'grupo', 'curso', 'periodo', 'semestre', 'situacion', 'nuevo_ingreso', 'egresados'],
  SITUACIONES_AVISO: ['estudiante', 'baja_temporal', 'egresado'],
  // Movimientos escolares (RF19)
  TIPOS_MOVIMIENTO: ['baja_temporal', 'baja_definitiva', 'reingreso', 'reincorporacion', 'egreso'],
  ESTADOS_REINSCRIPCION: ['solicitada', 'aprobada', 'rechazada', 'registrada', 'cancelada'],
  DIAS: ['lun', 'mar', 'mie', 'jue', 'vie', 'sab'],
};
