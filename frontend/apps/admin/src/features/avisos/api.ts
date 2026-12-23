import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Aviso } from '@kairos/api';
import type { EstadoChip } from '@kairos/ui';
import { api } from '@/shared/api';
import type { Pagina } from '@/shared/catalogos';

export type AvisoAdmin = Aviso & { autor_id?: { _id: string; nombre_completo: string } };
export type DatosAviso = Pick<Aviso, 'titulo' | 'mensaje' | 'prioridad' | 'adjuntos'> & {
  destinatarios: { alcance: Aviso['destinatarios']['alcance'] | 'aspirantes'; ids: string[]; niveles?: number[]; situaciones?: string[] };
  estado: 'borrador' | 'publicado';
  imagen_url?: string;
  fecha_publicacion?: string;
  fecha_limite?: string | null;
};

export const useAvisos = () => useQuery({ queryKey: ['avisos'], queryFn: () => api.get<Pagina<AvisoAdmin>>('/avisos', { limit: 100 }).then((r) => r.datos) });

export function useGuardarAviso() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id?: string; datos: DatosAviso }) => (id ? api.put<Aviso>(`/avisos/${id}`, datos) : api.post<Aviso>('/avisos', datos)),
    onSuccess: () => (qc.invalidateQueries({ queryKey: ['avisos'] }), qc.invalidateQueries({ queryKey: ['dashboard'] })),
  });
}
export function useEliminarAviso() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => api.del(`/avisos/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ['avisos'] }) });
}

export type EstadoVisible = 'activo' | 'programado' | 'vencido' | 'borrador';
export function estadoAviso(a: Pick<Aviso, 'estado' | 'fecha_publicacion' | 'fecha_limite'>): EstadoVisible {
  const ahora = Date.now();
  if (a.estado === 'borrador') return 'borrador';
  if (a.estado === 'vencido' || (a.fecha_limite && +new Date(a.fecha_limite) < ahora)) return 'vencido';
  if (a.fecha_publicacion && +new Date(a.fecha_publicacion) > ahora) return 'programado';
  return 'activo';
}
export const CHIP_ESTADO: Record<EstadoVisible, { t: string; c: EstadoChip }> = {
  activo: { t: 'Activo', c: 'exito' },
  programado: { t: 'Programado', c: 'info' },
  vencido: { t: 'Vencido', c: 'neutro' },
  borrador: { t: 'Borrador', c: 'contorno' },
};
export const ALCANCE: Record<string, string> = {
  comunidad: 'Toda la comunidad',
  alumnos: 'Estudiantes',
  aspirantes: 'Aspirantes',
  docentes: 'Docentes',
  tutores: 'Padres y tutores',
  grupo: 'Grupo',
  curso: 'Curso',
  periodo: 'Periodo',
  semestre: 'Semestre',
  situacion: 'Situación escolar',
  nuevo_ingreso: 'Nuevo ingreso',
  egresados: 'Egresados',
};
