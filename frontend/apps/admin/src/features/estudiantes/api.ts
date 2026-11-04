import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Alumno, Cargo, Corte, Grupo, Inscripcion, Materia, Pago, Periodo, Personal } from '@kairos/api';
import { api } from '@/shared/api';
import type { Pagina } from '@/shared/catalogos';

export type AlumnoLista = Pick<Alumno, '_id' | 'nombre_completo' | 'matricula' | 'estado' | 'medios_contacto'> & {
  academico?: { nivel_actual?: number; grupo_actual_id?: Pick<Grupo, '_id' | 'nombre'> };
};
export type InscripcionFicha = Omit<Inscripcion, 'curso_id' | 'periodo_id'> & {
  curso_id: { _id: string; materia_id: Pick<Materia, '_id' | 'nombre' | 'clave' | 'nivel'>; docente_id?: Pick<Personal, '_id' | 'nombre_completo'> | null };
  periodo_id: Periodo;
};
export interface Ficha {
  alumno: Omit<Alumno, 'academico'> & { academico?: { nivel_actual?: number; grupo_actual_id?: Pick<Grupo, '_id' | 'nombre' | 'nivel'>; periodo_actual_id?: Periodo; fecha_ingreso?: string } };
  inscripciones: InscripcionFicha[];
  cargos: Cargo[];
  pagos: Pago[];
  totales: { pagado: number; pendiente: number };
}

export const useAlumnos = (f: { q?: string; grupo_id?: string; estado?: string; page?: number }) =>
  useQuery({ queryKey: ['alumnos', f], queryFn: () => api.get<Pagina<AlumnoLista>>('/alumnos', { limit: 25, ...f } as Record<string, string | number>), placeholderData: (p) => p });
export const useFicha = (id: string) => useQuery({ queryKey: ['ficha', id], queryFn: () => api.get<Ficha>(`/alumnos/${id}`) });

export function useActualizarAlumno(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (d: Partial<Pick<Alumno, 'nombre_completo' | 'expediente' | 'medios_contacto' | 'contacto_emergencia'>> & { motivo?: string }) => api.put<Alumno>(`/alumnos/${id}`, d),
    onSuccess: () => (qc.invalidateQueries({ queryKey: ['ficha', id] }), qc.invalidateQueries({ queryKey: ['alumnos'] })),
  });
}
export function useCambiarEstado(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (d: { estado: 'estudiante' | 'baja' | 'egresado'; motivo: string }) => api.patch<{ estado: string }>(`/alumnos/${id}/estado`, d),
    onSuccess: () => (qc.invalidateQueries({ queryKey: ['ficha', id] }), qc.invalidateQueries({ queryKey: ['alumnos'] }), qc.invalidateQueries({ queryKey: ['dashboard'] })),
  });
}

export const ULTIMA = (i: InscripcionFicha, c: Corte) => i.calificaciones.find((x) => x.corte === c)?.calificacion ?? null;
