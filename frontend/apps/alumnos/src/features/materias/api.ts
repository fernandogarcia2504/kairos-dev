import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Actividad, Curso, Entrega, Inscripcion, Material, Materia, Periodo, Personal } from '@kairos/api';
import { api } from '@/shared/api';

export type CursoAlumno = Omit<Curso, 'materia_id' | 'docente_id' | 'periodo_id'> & {
  materia_id: Pick<Materia, '_id' | 'nombre' | 'clave' | 'imagen_url'> & { descripcion?: string };
  docente_id?: Pick<Personal, '_id' | 'nombre_completo'> & { email?: string };
  periodo_id: string | Pick<Periodo, '_id' | 'nombre' | 'fecha_inicio' | 'fecha_fin'>;
};
export type InscripcionAlumno = Omit<Inscripcion, 'curso_id' | 'periodo_id'> & {
  curso_id: CursoAlumno;
  periodo_id: Pick<Periodo, '_id' | 'nombre' | 'estado' | 'fecha_inicio' | 'fecha_fin'>;
};

export interface DetalleCurso {
  curso: CursoAlumno;
  material: Material[];
  actividades: Actividad[];
  inscripcion: Inscripcion;
}

export const clavesMaterias = {
  todas: ['mis-cursos'] as const,
  curso: (id: string) => ['curso', id] as const,
  entregas: (id: string) => ['curso', id, 'entregas'] as const,
};

export const useMisCursos = () =>
  useQuery({ queryKey: clavesMaterias.todas, queryFn: () => api.get<InscripcionAlumno[]>('/cursos') });

export const useDetalleCurso = (cursoId: string) =>
  useQuery({ queryKey: clavesMaterias.curso(cursoId), queryFn: () => api.get<DetalleCurso>(`/cursos/${cursoId}`) });

export type EntregaAlumno = Omit<Entrega, 'actividad_id'> & { actividad_id: Pick<Actividad, '_id' | 'tipo' | 'titulo' | 'fecha_limite'> };

export const useMisEntregas = (cursoId: string) =>
  useQuery({ queryKey: clavesMaterias.entregas(cursoId), queryFn: () => api.get<EntregaAlumno[]>(`/cursos/${cursoId}/entregas`) });

export function useMarcarVisto(cursoId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ materialId, porcentaje }: { materialId: string; porcentaje: number }) =>
      api.post(`/cursos/${cursoId}/material/${materialId}/visto`, { porcentaje_visto: porcentaje }),
    onSuccess: () => qc.invalidateQueries({ queryKey: clavesMaterias.curso(cursoId) }),
  });
}

export function useEntregarTarea(cursoId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ actividadId, archivos }: { actividadId: string; archivos: { nombre: string; url: string; tamano?: number }[] }) =>
      api.post<Entrega>(`/actividades/${actividadId}/entregas`, { archivos }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: clavesMaterias.entregas(cursoId) });
      qc.invalidateQueries({ queryKey: ['mis-actividades'] });
    },
  });
}

export function useIniciarExamen() {
  return useMutation({
    mutationFn: (actividadId: string) =>
      api.post<{ entrega_id: string; fecha_inicio: string; duracion_min: number; preguntas: Required<Actividad>['preguntas'] }>(`/actividades/${actividadId}/intentos`),
  });
}
