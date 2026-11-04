import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Cargo, Pago } from '@kairos/api';
import { api } from '@/shared/api';

export const useMisCargos = () => useQuery({ queryKey: ['mis-cargos'], queryFn: () => api.get<Cargo[]>('/cargos') });
export const useMisPagos = () => useQuery({ queryKey: ['mis-pagos'], queryFn: () => api.get<Pago[]>('/pagos') });

export function useCheckout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (cargoIds: string[]) => api.post<{ pago_id: string; monto: number; client_secret: string }>('/pagos/checkout', { cargo_ids: cargoIds }),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['mis-cargos'] });
      qc.invalidateQueries({ queryKey: ['mis-pagos'] });
    },
  });
}
