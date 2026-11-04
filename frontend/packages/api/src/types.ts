// Tipos de lo que devuelve el API (mismos nombres que los modelos del backend).
export type Id = string;
export type Fecha = string; // ISO

export interface Paginado<T> {
  datos: T[];
  total: number;
  page: number;
  paginas: number;
}

export type Rol = 'aspirante' | 'estudiante' | 'admin' | 'docente';

export interface Perfil {
  id: Id;
  tipo: 'alumno' | 'personal';
  rol: Rol;
  debe_cambiar_password: boolean;
  nombre_completo: string;
  matricula?: string;
  folio?: string;
  email?: string;
}

export type TipoDocumento = 'acta' | 'curp' | 'certificado_secundaria' | 'comprobante_domicilio' | 'fotografia' | 'id_tutor';
export type EstadoDocumento = 'pendiente' | 'aceptado' | 'rechazado';
export type EstadoSolicitud = 'registrada' | 'en_revision' | 'con_observaciones' | 'lista' | 'aceptada' | 'rechazada';

export interface Documento {
  tipo: TipoDocumento;
  url?: string;
  estado: EstadoDocumento;
  motivo_rechazo?: string;
  mensaje_para_aspirante?: string;
  fecha_limite_correccion?: Fecha;
  revisado_por?: Id;
  fecha_revision?: Fecha;
  fecha_subida?: Fecha;
}

export interface Domicilio {
  codigo_postal?: string;
  ciudad?: string;
  municipio?: string;
  colonia?: string;
  calle?: string;
  numero_exterior?: string;
  numero_interior?: string;
}

export interface Alumno {
  _id: Id;
  estado: 'aspirante' | 'estudiante' | 'baja' | 'egresado';
  folio: string;
  matricula?: string;
  nombre_completo: string;
  edad?: number;
  expediente?: { fecha_nacimiento?: Fecha; sexo?: 'hombre' | 'mujer'; lugar_nacimiento?: string; domicilio?: Domicilio };
  medios_contacto?: { telefono?: string; email?: string };
  contacto_emergencia?: { nombre_completo?: string; parentesco?: string; celular?: string };
  documentos: Documento[];
  solicitud?: {
    nivel_solicitado?: number;
    estado: EstadoSolicitud;
    fecha_envio?: Fecha;
    aceptado_por?: Id;
    fecha_aceptacion?: Fecha;
    motivo_rechazo?: string;
  };
  academico?: {
    nivel_actual?: number;
    grupo_actual_id?: Id | Grupo;
    periodo_actual_id?: Id | Periodo;
    fecha_ingreso?: Fecha;
    nivel_ingreso?: number;
  };
  createdAt?: Fecha;
}

export interface Personal {
  _id: Id;
  nombre_completo: string;
  email: string;
  telefono?: string;
  rol: 'admin' | 'docente';
  activo: boolean;
  ultimo_acceso?: Fecha;
}

export interface Periodo {
  _id: Id;
  nombre: string;
  ciclo: string;
  fecha_inicio: Fecha;
  fecha_fin: Fecha;
  estado: 'planeado' | 'activo' | 'cerrado';
}

export interface Materia {
  _id: Id;
  clave: string;
  nombre: string;
  nivel: number;
  descripcion?: string;
  imagen_url?: string;
  activa: boolean;
}

export interface Grupo {
  _id: Id;
  nombre: string;
  nivel: number;
  periodo_id: Id | Periodo;
  cupo_maximo: number;
  docente_titular_id?: Id | Pick<Personal, '_id' | 'nombre_completo'>;
}

export type Dia = 'lun' | 'mar' | 'mie' | 'jue' | 'vie' | 'sab';

export interface Material {
  _id: Id;
  unidad?: number;
  tipo: 'video' | 'documento' | 'presentacion' | 'enlace';
  titulo: string;
  descripcion?: string;
  url: string;
  duracion?: string;
  tamano?: string;
  permitir_descarga: boolean;
  cuenta_para_avance: boolean;
  estado: 'borrador' | 'programado' | 'publicado';
  fecha_publicacion?: Fecha;
  createdAt?: Fecha;
}

export interface Curso {
  _id: Id;
  materia_id: Id | Materia;
  grupo_id: Id | Grupo;
  periodo_id: Id | Periodo;
  docente_id?: Id | Pick<Personal, '_id' | 'nombre_completo'>;
  horario: { dia: Dia; hora_inicio: string; hora_fin: string }[];
  aula_virtual_url?: string;
  cupo_maximo?: number;
  ponderacion: { examenes: number; tareas: number; participacion: number };
  descripcion_alumnos?: string;
  visible: boolean;
  estado: 'activo' | 'cerrado';
  unidades: { numero: number; titulo: string; fecha_inicio?: Fecha; fecha_fin?: Fecha }[];
  material?: Material[];
}

export type Corte = 'parcial_1' | 'parcial_2' | 'parcial_3' | 'final';
export type Categoria = 'examenes' | 'tareas' | 'participacion';

export interface Pregunta {
  _id: Id;
  tipo: 'opcion_multiple' | 'abierta' | 'archivo';
  enunciado: string;
  imagen_url?: string;
  opciones?: string[];
  respuesta_correcta?: string;
  puntos: number;
}

export interface Actividad {
  _id: Id;
  tipo: 'tarea' | 'examen';
  curso_id: Id | Curso;
  titulo: string;
  instrucciones?: string;
  material_apoyo?: { nombre: string; url: string }[];
  unidad?: number;
  corte: Corte;
  categoria_ponderacion: Categoria;
  valor_puntos: number;
  fecha_apertura: Fecha;
  fecha_limite: Fecha;
  estado: 'borrador' | 'publicada';
  estado_actual?: 'borrador' | 'programada' | 'abierta' | 'cerrada';
  formatos_permitidos?: string[];
  aceptar_tardias?: boolean;
  config_examen?: {
    duracion_min: number;
    intentos: number;
    mezclar_preguntas: boolean;
    mostrar_resultados_al_cerrar: boolean;
    permitir_regresar: boolean;
  };
  preguntas?: Pregunta[];
  mi_estado?: 'pendiente' | EstadoEntrega;
}

export type EstadoEntrega = 'en_curso' | 'sin_entregar' | 'entregada' | 'calificada';

export interface Entrega {
  _id: Id;
  actividad_id: Id | Actividad;
  alumno_id: Id | Pick<Alumno, '_id' | 'nombre_completo' | 'matricula'>;
  curso_id: Id;
  intento: number;
  fecha_inicio?: Fecha;
  archivos: { nombre: string; url: string; tamano?: number }[];
  respuestas: { pregunta_id: Id; respuesta: string | null; puntos_obtenidos?: number | null; calificada_auto?: boolean }[];
  fecha_entrega?: Fecha;
  a_tiempo?: boolean;
  puntos?: number | null;
  rubrica?: { criterio: string; puntos: number; maximo: number }[];
  comentarios?: string;
  archivo_corregido_url?: string;
  estado: EstadoEntrega;
  fecha_calificacion?: Fecha;
}

export interface CalificacionCorte {
  corte: Corte;
  calificacion: number | null;
  editada_manual: boolean;
  estado: 'borrador' | 'publicada';
  fecha_publicacion?: Fecha;
}

export interface Inscripcion {
  _id: Id;
  alumno_id: Id | Pick<Alumno, '_id' | 'nombre_completo' | 'matricula'>;
  curso_id: Id | Curso;
  periodo_id: Id | Periodo;
  estado: 'cursando' | 'aprobada' | 'reprobada' | 'baja';
  calificaciones: CalificacionCorte[];
  calificacion_final: number | null;
  extraordinario?: { calificacion?: number; fecha?: Fecha };
  asistencias?: { fecha: Fecha; estado: 'presente' | 'falta' | 'retardo' | 'justificada' }[];
  avance_material?: { material_id: Id; fecha: Fecha; porcentaje_visto: number }[];
  resumen: {
    promedio_actual: number | null;
    porcentaje_asistencia: number | null;
    entregas_hechas: number;
    entregas_total: number;
    riesgo: 'regular' | 'en_riesgo';
  };
  observaciones?: string;
}

export type EstadoCargo = 'pendiente' | 'por_validar' | 'pagado' | 'vencido' | 'cancelado';

export interface Cargo {
  _id: Id;
  alumno_id: Id | Pick<Alumno, '_id' | 'nombre_completo' | 'matricula'>;
  concepto_id: Id;
  descripcion: string;
  periodo_id?: Id;
  monto: number;
  descuento: number;
  monto_pagado: number;
  saldo: number;
  fecha_vencimiento: Fecha;
  estado: EstadoCargo;
  origen: 'sistema' | 'admin';
  createdAt?: Fecha;
}

export interface Pago {
  _id: Id;
  alumno_id: Id | Pick<Alumno, '_id' | 'nombre_completo' | 'matricula'>;
  cargos: { cargo_id: Id | Cargo; monto_aplicado: number }[];
  metodo: 'en_linea' | 'transferencia' | 'efectivo';
  monto: number;
  fecha_pago: Fecha;
  referencia?: string;
  comprobante_url?: string;
  estado: 'pendiente' | 'por_validar' | 'validado' | 'rechazado';
  motivo_rechazo?: string;
  folio_recibo?: string;
  fecha_validacion?: Fecha;
}

export interface ConceptoPago {
  _id: Id;
  nombre: string;
  tipo: 'inscripcion' | 'colegiatura' | 'otro';
  monto: number;
  recurrente: boolean;
  num_mensualidades?: number;
  dia_vencimiento?: number;
  activo: boolean;
}

export interface Aviso {
  _id: Id;
  titulo: string;
  mensaje: string;
  adjuntos: { nombre: string; url: string }[];
  imagen_url?: string;
  /** Cuántos alumnos marcaron "Enterado" */
  total_enterados?: number;
  /** Solo en el portal de alumnos: si el alumno actual ya reaccionó */
  yo_enterado?: boolean;
  destinatarios: { alcance: 'comunidad' | 'alumnos' | 'docentes' | 'tutores' | 'grupo' | 'curso'; ids: Id[] };
  prioridad: 'alta' | 'media' | 'informativo';
  estado: 'borrador' | 'programado' | 'publicado' | 'vencido';
  fecha_publicacion?: Fecha;
  fecha_limite?: Fecha;
  autor_id?: Id | Pick<Personal, '_id' | 'nombre_completo'>;
  autor_rol: 'admin' | 'docente';
  createdAt: Fecha;
}

export interface EventoBitacora {
  _id: Id;
  entidad: string;
  entidad_id: Id;
  alumno_id?: Id;
  accion: string;
  descripcion?: string;
  actor: { tipo: 'alumno' | 'personal' | 'sistema'; id?: Id; rol?: string };
  cambios?: { antes?: unknown; despues?: unknown };
  motivo?: string;
  fecha: Fecha;
}

/** Saca el objeto de un campo que puede venir como id o ya poblado. */
export function poblado<T extends { _id: Id }>(v: Id | T | null | undefined): T | undefined {
  return v && typeof v === 'object' ? v : undefined;
}
