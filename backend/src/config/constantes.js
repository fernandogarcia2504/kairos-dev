// Catálogos compartidos por modelos, validadores y servicios.
module.exports = {
  ESTADOS_ALUMNO: ['aspirante', 'estudiante', 'baja', 'egresado'],
  ESTADOS_SOLICITUD: ['registrada', 'en_revision', 'con_observaciones', 'lista', 'aceptada', 'rechazada'],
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
  ALCANCES_AVISO: ['comunidad', 'alumnos', 'aspirantes', 'docentes', 'tutores', 'grupo', 'curso'],
  DIAS: ['lun', 'mar', 'mie', 'jue', 'vie', 'sab'],
};
