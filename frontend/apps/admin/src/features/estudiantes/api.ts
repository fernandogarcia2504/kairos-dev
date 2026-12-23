import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Alumno, Cargo, Corte, EstadoAlumno, Grupo, Inscripcion, Materia, Pago, Periodo, Personal, TipoMovimiento } from '@kairos/api';
import type { EstadoChip } from '@kairos/ui';
import { api } from '@/shared/api';
import type { Pagina } from '@/shared/catalogos';

export type AlumnoLista = Pick<Alumno, '_id' | 'nombre_completo' | 'matricula' | 'estado' | 'medios_contacto'> & {
  academico?: { nivel_actual?: number; grupo_actual_id?: Pick<Grupo, '_id' | 'nombre'> & { periodo_id?: Pick<Periodo, '_id' | 'estado'> } };
};
export type InscripcionFicha = Omit<Inscripcion, 'curso_id' | 'periodo_id'> & {
  curso_id: { _id: string; materia_id: Pick<Materia, '_id' | 'nombre' | 'clave' | 'nivel'>; docente_id?: Pick<Personal, '_id' | 'nombre_completo'> | null };
  periodo_id: Periodo;
};
export interface Ficha {
  alumno: Omit<Alumno, 'academico'> & { academico?: { nivel_actual?: number; grupo_actual_id?: Pick<Grupo, '_id' | 'nombre' | 'nivel'> & { periodo_id?: Pick<Periodo, '_id' | 'nombre' | 'estado'> }; periodo_actual_id?: Periodo; fecha_ingreso?: string } };
  inscripciones: InscripcionFicha[];
  cargos: Cargo[];
  pagos: Pago[];
  totales: { pagado: number; pendiente: number };
}

export const useAlumnos = (f: { q?: string; grupo_id?: string; estado?: string; sin_grupo?: string; page?: number }) =>
  useQuery({ queryKey: ['alumnos', f], queryFn: () => api.get<Pagina<AlumnoLista>>('/alumnos', { limit: 25, ...f } as Record<string, string | number>), placeholderData: (p) => p });
export const useFicha = (id: string) => useQuery({ queryKey: ['ficha', id], queryFn: () => api.get<Ficha>(`/alumnos/${id}`) });

export function useActualizarAlumno(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (d: Partial<Pick<Alumno, 'nombre_completo' | 'expediente' | 'medios_contacto' | 'contacto_emergencia'>> & { motivo?: string }) => api.put<Alumno>(`/alumnos/${id}`, d),
    onSuccess: () => (qc.invalidateQueries({ queryKey: ['ficha', id] }), qc.invalidateQueries({ queryKey: ['alumnos'] })),
  });
}
function useInvalidarAlumno(id: string) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['ficha', id] });
    qc.invalidateQueries({ queryKey: ['alumnos'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
    qc.invalidateQueries({ queryKey: ['egreso', id] });
  };
}

// HU31: contraseña temporal para un estudiante que olvidó la suya (cierra sus sesiones).
export function useRestablecerPassword(id: string) {
  const inv = useInvalidarAlumno(id);
  return useMutation({ mutationFn: () => api.post<{ username: string; password_temporal: string }>(`/alumnos/${id}/restablecer-password`), onSuccess: inv });
}

// RF19: baja temporal, baja definitiva, reingreso y reincorporación.
export type TipoMovimientoManual = Exclude<TipoMovimiento, 'egreso'>;
export function useMovimiento(id: string) {
  const inv = useInvalidarAlumno(id);
  return useMutation({
    mutationFn: (d: { tipo: TipoMovimientoManual; motivo: string; grupo_id?: string }) => api.post<{ estado: string; cursos_inscritos?: number }>(`/alumnos/${id}/movimientos`, d),
    onSuccess: inv,
  });
}

// HU23: verificación y registro del egreso.
export interface VerificacionEgreso {
  puede_egresar: boolean;
  motivos: string[];
  materias_en_curso: number;
  adeudos: number;
  monto_adeudo: number;
}
export const useVerificarEgreso = (id: string, enabled: boolean) => useQuery({ queryKey: ['egreso', id], enabled, queryFn: () => api.get<VerificacionEgreso>(`/alumnos/${id}/egreso`) });
export function useEgresar(id: string) {
  const inv = useInvalidarAlumno(id);
  return useMutation({ mutationFn: (d: { observaciones?: string }) => api.post(`/alumnos/${id}/egreso`, d), onSuccess: inv });
}

export const ESTADO_ALUMNO: Record<EstadoAlumno, { t: string; c: EstadoChip }> = {
  aspirante: { t: 'Aspirante', c: 'info' },
  estudiante: { t: 'Inscrito', c: 'exito' },
  baja_temporal: { t: 'Baja temporal', c: 'advertencia' },
  baja: { t: 'Baja definitiva', c: 'peligro' },
  egresado: { t: 'Egresado', c: 'info' },
};

export const ULTIMA = (i: InscripcionFicha, c: Corte) => i.calificaciones.find((x) => x.corte === c)?.calificacion ?? null;

// HU32 / RN11: estudiantes sin grupo → grupo del semestre que les toca (sin historial = 1.er semestre).
export function useAsignarGrupo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ grupo_id, alumno_ids }: { grupo_id: string; alumno_ids: string[] }) =>
      api.post<{ asignados: number; cursos_inscritos: number }>(`/grupos/${grupo_id}/alumnos`, { alumno_ids }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['alumnos'] });
      qc.invalidateQueries({ queryKey: ['ficha'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['grupos'] });
    },
  });
}

/** Grupo de un periodo cerrado: es historial, no su salón actual (RN06). */
export const grupoHistorico = (g?: { periodo_id?: { estado?: string } } | null) => g?.periodo_id?.estado === 'cerrado';

// HU33: cambiar de salón (mismo semestre, grupo de un periodo abierto).
export function useCambiarGrupo(id: string) {
  const inv = useInvalidarAlumno(id);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (d: { grupo_id: string; motivo: string; conservar_calificaciones: boolean }) =>
      api.post<{ grupo: string; cursos_inscritos: number; materias_movidas: number; materias_baja: number }>(`/alumnos/${id}/grupo`, d),
    onSuccess: () => (inv(), qc.invalidateQueries({ queryKey: ['grupos'] })),
  });
}
