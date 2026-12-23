import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Periodo, Reinscripcion, VerificacionReinscripcion } from '@kairos/api';
import { api } from '@/shared/api';

export interface MiReinscripcion {
  verificacion: VerificacionReinscripcion;
  periodos_disponibles: Pick<Periodo, '_id' | 'nombre' | 'ciclo' | 'fecha_inicio' | 'fecha_fin' | 'estado'>[];
  solicitudes: Reinscripcion[];
}

const CLAVE = ['reinscripcion'];

export const useMiReinscripcion = () => useQuery({ queryKey: CLAVE, queryFn: () => api.get<MiReinscripcion>('/reinscripcion') });

export function useSolicitarReinscripcion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (d: { periodo_destino_id: string; comentario?: string }) => api.post<Reinscripcion>('/reinscripcion', d),
    onSuccess: () => qc.invalidateQueries({ queryKey: CLAVE }),
  });
}

export function useCancelarReinscripcion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<Reinscripcion>(`/reinscripcion/${id}/cancelar`),
    onSuccess: () => qc.invalidateQueries({ queryKey: CLAVE }),
  });
}
