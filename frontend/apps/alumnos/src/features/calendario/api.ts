import { useQuery } from '@tanstack/react-query';
import type { Actividad, Materia } from '@kairos/api';
import { api } from '@/shared/api';

export type ActividadCalendario = Omit<Actividad, 'curso_id'> & {
  curso_id: { _id: string; materia_id: Pick<Materia, '_id' | 'nombre'> };
  mi_estado: NonNullable<Actividad['mi_estado']>;
};

export const useMisActividades = (rango?: { desde?: string; hasta?: string }) =>
  useQuery({
    queryKey: ['mis-actividades', rango ?? {}],
    queryFn: () => api.get<ActividadCalendario[]>('/actividades', rango),
  });
