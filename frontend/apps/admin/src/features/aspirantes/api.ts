import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Alumno, ConceptoPago, Documento, EstadoAdmision, EstadoSolicitud, TipoDocumento } from '@kairos/api';
import type { EstadoChip } from '@kairos/ui';
import { api } from '@/shared/api';
import type { Pagina } from '@/shared/catalogos';

export type AspiranteLista = Pick<Alumno, '_id' | 'folio' | 'nombre_completo' | 'medios_contacto'> & {
  solicitud: NonNullable<Alumno['solicitud']>;
  documentos: { tipo: TipoDocumento; estado: Documento['estado']; subido: boolean }[];
  tiene_claves: boolean;
  createdAt: string;
};
export type AspiranteDetalle = Alumno & {
  solicitud: NonNullable<Alumno['solicitud']>;
  tiene_claves: boolean;
  clave_expira_en: string | null;
  createdAt: string;
  documentos: (Documento & { fecha_subida?: string })[];
  /** HU05: ¿aceptó las condiciones de inscripción vigentes? */
  condiciones_vigentes?: boolean;
  /** RF07: nombre y color del estado actual según el catálogo */
  estado_info?: EstadoAdmision | null;
};
export interface ResumenAspirantes {
  por_estado: Partial<Record<EstadoSolicitud, number>>;
  nuevas_7_dias: number;
  documentos_por_revisar: number;
  aspirantes_con_documentos: number;
  aceptados_anio: number;
}
export interface EventoBitacora {
  _id: string;
  accion: string;
  descripcion?: string;
  motivo?: string;
  fecha: string;
  actor?: { tipo: string; nombre?: string; rol?: string };
}

export const useAspirantes = (f: { estado?: string; q?: string; page?: number }) =>
  useQuery({ queryKey: ['aspirantes', f], queryFn: () => api.get<Pagina<AspiranteLista>>('/aspirantes', { limit: 25, ...f } as Record<string, string | number>), placeholderData: (p) => p });
export const useResumenAspirantes = () => useQuery({ queryKey: ['aspirantes', 'resumen'], queryFn: () => api.get<ResumenAspirantes>('/aspirantes/resumen') });
export const useAspirante = (id: string) => useQuery({ queryKey: ['aspirante', id], queryFn: () => api.get<AspiranteDetalle>(`/aspirantes/${id}`) });
export const useHistorial = (id: string) => useQuery({ queryKey: ['aspirante', id, 'historial'], queryFn: () => api.get<EventoBitacora[]>(`/alumnos/${id}/historial`) });
export const useConceptoInscripcion = () =>
  useQuery({ queryKey: ['conceptos', 'inscripcion'], queryFn: () => api.get<Pagina<ConceptoPago>>('/conceptos-pago', { tipo: 'inscripcion', activo: 'true', limit: 5 }).then((r) => r.datos[0] ?? null), staleTime: 5 * 60_000 });
export const useOcupacion = (grupoId?: string) =>
  useQuery({ queryKey: ['grupo', grupoId, 'ocupacion'], enabled: !!grupoId, queryFn: () => api.get<{ cupo_maximo: number; ocupados: number; disponibles: number }>(`/grupos/${grupoId}/ocupacion`) });

function useInvalidar(id: string) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['aspirante', id] });
    qc.invalidateQueries({ queryKey: ['aspirantes'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
}
export function useRevisarDocumento(id: string) {
  const inv = useInvalidar(id);
  return useMutation({
    mutationFn: ({ tipo, ...body }: { tipo: TipoDocumento; estado: 'aceptado' | 'rechazado'; motivo_rechazo?: string; mensaje_para_aspirante?: string; dias_correccion?: number }) =>
      api.patch<{ documentos: Documento[]; solicitud: Alumno['solicitud'] }>(`/aspirantes/${id}/documentos/${tipo}`, body),
    onSuccess: inv,
  });
}
export function useCredenciales(id: string) {
  const inv = useInvalidar(id);
  return useMutation({ mutationFn: () => api.post<{ username: string; password: string; expira_en: string }>(`/aspirantes/${id}/credenciales`), onSuccess: inv });
}
export function useAceptarAspirante(id: string) {
  const inv = useInvalidar(id);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (d: { grupo_id: string; fecha_inicio?: string; fecha_vencimiento_inscripcion?: string }) =>
      api.post<{ matricula: string; password_temporal: string; cursos_inscritos: number; cargo_inscripcion_creado: boolean }>(`/aspirantes/${id}/aceptar`, d),
    onSuccess: () => (inv(), qc.invalidateQueries({ queryKey: ['alumnos'] }), qc.invalidateQueries({ queryKey: ['cursos'] })),
  });
}
// ---------- Estados de admisión (RF07) ----------
export const useEstadosAdmision = (todos = false) =>
  useQuery({ queryKey: ['estados-admision', todos], queryFn: () => api.get<EstadoAdmision[]>('/estados-admision', todos ? { todos: 'true' } : undefined), staleTime: 60_000 });
export const useEstadosAsignables = () => useQuery({ queryKey: ['estados-admision', 'asignables'], queryFn: () => api.get<EstadoAdmision[]>('/estados-admision/asignables'), staleTime: 60_000 });

export function useCambiarEstadoSolicitud(id: string) {
  const inv = useInvalidar(id);
  return useMutation({ mutationFn: (d: { estado: string; motivo: string }) => api.patch<Alumno['solicitud']>(`/aspirantes/${id}/estado`, d), onSuccess: inv });
}

function useInvalidarEstados() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['estados-admision'] });
}
export function useCrearEstadoAdmision() {
  const inv = useInvalidarEstados();
  return useMutation({ mutationFn: (d: Partial<EstadoAdmision>) => api.post<EstadoAdmision>('/estados-admision', d), onSuccess: inv });
}
export function useActualizarEstadoAdmision() {
  const inv = useInvalidarEstados();
  return useMutation({ mutationFn: ({ clave, ...d }: Partial<EstadoAdmision> & { clave: string }) => api.put<EstadoAdmision>(`/estados-admision/${clave}`, d), onSuccess: inv });
}
export function useEliminarEstadoAdmision() {
  const inv = useInvalidarEstados();
  return useMutation({ mutationFn: (clave: string) => api.del(`/estados-admision/${clave}`), onSuccess: inv });
}

export function useRechazarSolicitud(id: string) {
  const inv = useInvalidar(id);
  return useMutation({ mutationFn: (motivo: string) => api.post(`/aspirantes/${id}/rechazar`, { motivo }), onSuccess: inv });
}

export const ESTADO_SOLICITUD: Record<string, { t: string; c: EstadoChip }> = {
  registrada: { t: 'Incompleto', c: 'neutro' },
  incompleto: { t: 'Incompleto', c: 'neutro' },
  en_revision: { t: 'Por revisar', c: 'advertencia' },
  por_revisar: { t: 'Por revisar', c: 'advertencia' },
  con_observaciones: { t: 'Con observaciones', c: 'peligro' },
  lista: { t: 'Listo para aceptar', c: 'info' },
  en_espera: { t: 'En espera', c: 'advertencia' },
  aceptada: { t: 'Aceptado', c: 'exito' },
  rechazada: { t: 'Rechazado', c: 'peligro' },
};

const AUTOMATICOS = ['registrada', 'en_revision', 'con_observaciones', 'lista'];
/** ¿Es un estado puesto a mano ("en espera" o configurable)? */
export const esEstadoManual = (e: EstadoSolicitud) => !AUTOMATICOS.includes(e) && e !== 'aceptada' && e !== 'rechazada';

/** Chip de cualquier estado: los conocidos con su texto; los configurables con el nombre y color del catálogo. */
export function chipEstado(clave: string, catalogo?: EstadoAdmision[] | null, info?: EstadoAdmision | null): { t: string; c: EstadoChip } {
  const c = info?.clave === clave ? info : catalogo?.find((e) => e.clave === clave);
  if (c && esEstadoManual(clave)) return { t: c.nombre, c: c.color };
  return ESTADO_SOLICITUD[clave] ?? (c ? { t: c.nombre, c: c.color } : { t: clave.replace(/_/g, ' '), c: 'neutro' });
}

export const DOCUMENTO: Record<TipoDocumento, string> = {
  acta: 'Acta de nacimiento',
  curp: 'CURP',
  certificado_secundaria: 'Certificado de secundaria',
  comprobante_domicilio: 'Comprobante de domicilio',
  fotografia: 'Fotografía',
  id_tutor: 'Identificación del tutor',
};

/** Lista de verificación por tipo de documento (guía para Control Escolar). */
export const VERIFICAR: Record<TipoDocumento, string[]> = {
  acta: ['Es legible y está completa', 'El nombre coincide con la solicitud', 'La fecha y lugar de nacimiento coinciden'],
  curp: ['Es el formato oficial', 'El nombre y la fecha coinciden con la solicitud'],
  certificado_secundaria: ['Es legible y está completo', 'Tiene sello y firma', 'El nombre coincide con la solicitud'],
  comprobante_domicilio: ['Es legible y está completo', 'El domicilio coincide con la solicitud', 'Antigüedad menor a 3 meses', 'A nombre del aspirante o su tutor'],
  fotografia: ['Fondo blanco', 'Rostro de frente y nítido', 'Sin lentes oscuros ni gorra'],
  id_tutor: ['INE o pasaporte vigente', 'Se ven ambos lados', 'El nombre coincide con el contacto registrado'],
};

export const MOTIVOS = ['Ilegible o incompleto', 'Los datos no coinciden con la solicitud', 'Vencido (más de 3 meses)', 'No está a nombre del aspirante o tutor', 'Otro'];
