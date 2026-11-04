import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Curso, Grupo, Materia, Periodo, Personal, Inscripcion, Alumno } from '@kairos/api';
import { api } from '@/shared/api';

export type CursoTabla = Omit<Curso, 'materia_id' | 'grupo_id' | 'docente_id'> & {
  materia_id: Pick<Materia, '_id' | 'clave' | 'nombre' | 'nivel' | 'imagen_url'>;
  grupo_id: Pick<Grupo, '_id' | 'nombre' | 'nivel' | 'cupo_maximo'>;
  docente_id?: Pick<Personal, '_id' | 'nombre_completo'> | null;
  inscritos: number;
  promedio: number | null;
  asistencia: number | null;
  en_riesgo: number;
  por_calificar?: number;
  avance?: number | null;
};
export interface Tablero {
  periodo: Periodo | null;
  alumnos_inscritos: number;
  cursos: CursoTabla[];
}
export type CursoDetalle = Omit<Curso, 'materia_id' | 'grupo_id' | 'docente_id' | 'periodo_id'> & {
  materia_id: Pick<Materia, '_id' | 'clave' | 'nombre' | 'nivel'>;
  grupo_id: Pick<Grupo, '_id' | 'nombre' | 'nivel'>;
  docente_id?: Pick<Personal, '_id' | 'nombre_completo' | 'email'> | null;
  periodo_id: Periodo;
};
export type EstudianteCurso = Pick<Inscripcion, '_id' | 'estado' | 'resumen' | 'calificaciones'> & { alumno_id: Pick<Alumno, '_id' | 'nombre_completo' | 'matricula'> };

export const useTablero = (periodo_id?: string) => useQuery({ queryKey: ['cursos', 'tablero', periodo_id ?? ''], queryFn: () => api.get<Tablero>('/cursos/tablero', periodo_id ? { periodo_id } : undefined) });
export const useCurso = (id: string) => useQuery({ queryKey: ['curso', id], queryFn: () => api.get<CursoDetalle>(`/cursos/${id}`) });
export const useEstudiantesCurso = (id: string) => useQuery({ queryKey: ['curso', id, 'estudiantes'], queryFn: () => api.get<EstudianteCurso[]>(`/cursos/${id}/estudiantes`) });

export type DatosCurso = Partial<Pick<Curso, 'horario' | 'aula_virtual_url' | 'cupo_maximo' | 'ponderacion' | 'descripcion_alumnos' | 'visible' | 'estado'>> & {
  materia_id?: string;
  grupo_id?: string;
  periodo_id?: string;
  docente_id?: string | null;
};

function useInvalidarCursos() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['cursos'] });
    qc.invalidateQueries({ queryKey: ['curso'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
}

export function useGuardarCurso() {
  const invalidar = useInvalidarCursos();
  return useMutation({
    mutationFn: ({ id, datos }: { id?: string; datos: DatosCurso }) => (id ? api.put<Curso>(`/cursos/${id}`, datos) : api.post<Curso>('/cursos', datos)),
    onSuccess: invalidar,
  });
}
export function useEliminarCurso() {
  const invalidar = useInvalidarCursos();
  return useMutation({ mutationFn: (id: string) => api.del(`/cursos/${id}`), onSuccess: invalidar });
}
export function useMoverEstudiantes() {
  const invalidar = useInvalidarCursos();
  return useMutation({
    mutationFn: (d: { alumno_ids: string[]; alcance: 'curso' | 'grupo'; curso_origen_id?: string; destino_id: string; conservar_calificaciones: boolean; motivo: string }) =>
      api.post<{ movidos: number }>('/alumnos/mover', d),
    onSuccess: invalidar,
  });
}
export function useQuitarDelCurso(id: string) {
  const invalidar = useInvalidarCursos();
  return useMutation({ mutationFn: (d: { alumno_ids: string[]; motivo?: string }) => api.post<{ quitados: number }>(`/cursos/${id}/quitar`, d), onSuccess: invalidar });
}
