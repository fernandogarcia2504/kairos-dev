import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Alumno, Documento, EstadoAdmision, EstadoSolicitud as EstadoSolicitudApi, TipoDocumento } from '@kairos/api';
import { api } from '@/shared/api';

export type EstadoSolicitud = EstadoSolicitudApi;

export interface Solicitud {
  _id: string;
  folio: string;
  nombre_completo: string;
  expediente?: Alumno['expediente'];
  medios_contacto?: Alumno['medios_contacto'];
  contacto_emergencia?: Alumno['contacto_emergencia'];
  documentos: (Documento & { fecha_subida?: string })[];
  solicitud: {
    nivel_solicitado?: number;
    estado: EstadoSolicitud;
    fecha_envio?: string;
    motivo_rechazo?: string;
    fecha_rechazo?: string;
    motivo_estado?: string;
  };
  /** Nombre y mensaje del estado actual, tal como los configuró Control Escolar (RF07). */
  estado_info?: Pick<EstadoAdmision, 'clave' | 'nombre' | 'color'> & { mensaje?: string };
  /** Condiciones de inscripción (HU05) */
  condiciones?: { version_vigente: string; aceptadas: boolean; fecha_aceptacion: string | null };
}

export type DatosSolicitud = Partial<Pick<Solicitud, 'nombre_completo' | 'expediente' | 'medios_contacto' | 'contacto_emergencia'>>;

const CLAVE = ['solicitud'];

export const useSolicitud = () => useQuery({ queryKey: CLAVE, queryFn: () => api.get<Solicitud>('/solicitud') });

export function useGuardarDatos() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (datos: DatosSolicitud) => api.put<DatosSolicitud>('/solicitud', datos),
    onSuccess: (r) => qc.setQueryData<Solicitud>(CLAVE, (s) => (s ? { ...s, ...r } : s)),
  });
}

export function useGuardarDocumento() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ tipo, url }: { tipo: TipoDocumento; url: string }) => api.put<Solicitud['documentos']>(`/solicitud/documentos/${tipo}`, { url }),
    onSuccess: (documentos) => {
      qc.setQueryData<Solicitud>(CLAVE, (s) => (s ? { ...s, documentos } : s));
      qc.invalidateQueries({ queryKey: CLAVE });
    },
  });
}

export function useEnviarSolicitud() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (d: { acepto_condiciones: boolean }) => api.post<Solicitud['solicitud']>('/solicitud/enviar', d),
    onSuccess: (solicitud) => {
      qc.setQueryData<Solicitud>(CLAVE, (s) => (s ? { ...s, solicitud } : s));
      qc.invalidateQueries({ queryKey: CLAVE });
    },
  });
}

/** HU05: aceptar las condiciones de inscripción si no se hizo al enviar (o si cambió la versión). */
export function useAceptarCondiciones() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post('/solicitud/condiciones'),
    onSuccess: () => qc.invalidateQueries({ queryKey: CLAVE }),
  });
}
