import { useQuery } from '@tanstack/react-query';
import type { Grupo, Materia, Periodo, Personal } from '@kairos/api';
import { api } from './api';

export interface Pagina<T> {
  datos: T[];
  total: number;
  page: number;
  paginas: number;
}

const largo = { staleTime: 5 * 60_000 };
export const useMaterias = () => useQuery({ queryKey: ['materias'], queryFn: () => api.get<Pagina<Materia>>('/materias', { limit: 100 }).then((r) => r.datos), ...largo });
export const usePeriodos = () => useQuery({ queryKey: ['periodos'], queryFn: () => api.get<Pagina<Periodo>>('/periodos', { limit: 100 }).then((r) => r.datos), ...largo });
export const useGrupos = (periodo_id?: string) =>
  useQuery({ queryKey: ['grupos', periodo_id ?? ''], queryFn: () => api.get<Pagina<Grupo>>('/grupos', { limit: 100, ...(periodo_id && { periodo_id }) }).then((r) => r.datos), ...largo });
export const useDocentes = () =>
  useQuery({ queryKey: ['docentes'], queryFn: () => api.get<Pagina<Personal>>('/personal', { rol: 'docente', activo: 'true', limit: 100 }).then((r) => r.datos), ...largo });
