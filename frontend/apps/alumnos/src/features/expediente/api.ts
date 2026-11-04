import { useQuery } from '@tanstack/react-query';
import type { Alumno, Grupo, Periodo } from '@kairos/api';
import { api } from '@/shared/api';

export type ExpedienteAlumno = Omit<Alumno, 'academico'> & {
  academico?: Alumno['academico'] & { grupo_actual_id?: Pick<Grupo, '_id' | 'nombre' | 'nivel'>; periodo_actual_id?: Pick<Periodo, '_id' | 'nombre'> };
};

export const useExpediente = () => useQuery({ queryKey: ['expediente'], queryFn: () => api.get<ExpedienteAlumno>('/expediente'), staleTime: 5 * 60_000 });
