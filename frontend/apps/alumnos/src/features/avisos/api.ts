import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Aviso } from '@kairos/api';
import { avisar } from '@kairos/ui';
import { api } from '@/shared/api';

const CLAVE = ['mis-avisos'];

export const useMisAvisos = () => useQuery({ queryKey: CLAVE, queryFn: () => api.get<Aviso[]>('/avisos') });

/** "Enterado": se actualiza al instante (optimista) y se revierte si el servidor falla. */
export function useEnterado() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, marcar }: { id: string; marcar: boolean }) =>
      marcar ? api.put<{ yo_enterado: boolean; total_enterados: number }>(`/avisos/${id}/enterado`) : api.del<{ yo_enterado: boolean; total_enterados: number }>(`/avisos/${id}/enterado`),
    onMutate: async ({ id, marcar }) => {
      await qc.cancelQueries({ queryKey: CLAVE });
      const previo = qc.getQueryData<Aviso[]>(CLAVE);
      qc.setQueryData<Aviso[]>(CLAVE, (l) =>
        l?.map((a) => (a._id === id ? { ...a, yo_enterado: marcar, total_enterados: Math.max(0, (a.total_enterados ?? 0) + (marcar ? 1 : -1)) } : a))
      );
      return { previo };
    },
    onSuccess: (r, { id }) => qc.setQueryData<Aviso[]>(CLAVE, (l) => l?.map((a) => (a._id === id ? { ...a, ...r } : a))),
    onError: (e, _v, ctx) => {
      if (ctx?.previo) qc.setQueryData(CLAVE, ctx.previo);
      avisar.error('No se pudo guardar tu reacción', (e as Error).message);
    },
  });
}
