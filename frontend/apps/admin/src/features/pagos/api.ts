import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Alumno, Cargo, Pago } from '@kairos/api';
import { api } from '@/shared/api';
import type { Pagina } from '@/shared/catalogos';

type AlumnoMin = Pick<Alumno, '_id' | 'nombre_completo' | 'matricula'>;
export type CargoAdmin = Omit<Cargo, 'alumno_id'> & { alumno_id: AlumnoMin };
export type PagoAdmin = Omit<Pago, 'alumno_id' | 'cargos'> & {
  alumno_id: AlumnoMin;
  cargos: { cargo_id: Pick<Cargo, '_id' | 'descripcion' | 'monto' | 'descuento' | 'monto_pagado' | 'fecha_vencimiento' | 'estado' | 'saldo'>; monto_aplicado: number }[];
};

export interface FiltrosPagos {
  estado?: string;
  metodo?: string;
  q?: string;
  desde?: string;
  hasta?: string;
  page?: number;
}

export const usePagos = (f: FiltrosPagos) =>
  useQuery({ queryKey: ['pagos', f], queryFn: () => api.get<Pagina<PagoAdmin>>('/pagos', { limit: 50, ...f } as Record<string, string | number>), placeholderData: (p) => p });
export const useCargos = (f: { estado?: string; q?: string; alumno_id?: string; page?: number }, activo = true) =>
  useQuery({ queryKey: ['cargos', f], queryFn: () => api.get<Pagina<CargoAdmin>>('/cargos', { limit: 50, ...f } as Record<string, string | number>), enabled: activo, placeholderData: (p) => p });
export const usePorValidar = () => useQuery({ queryKey: ['pagos', 'por_validar'], queryFn: () => api.get<Pagina<PagoAdmin>>('/pagos', { estado: 'por_validar', limit: 50 }) });

function useInvalidar() {
  const qc = useQueryClient();
  return () => ['pagos', 'cargos', 'dashboard', 'ficha'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
}
export function useValidarPago() {
  const inv = useInvalidar();
  return useMutation({ mutationFn: (id: string) => api.patch<Pago>(`/pagos/${id}/validar`), onSuccess: inv });
}
export function useRechazarPago() {
  const inv = useInvalidar();
  return useMutation({ mutationFn: ({ id, motivo }: { id: string; motivo: string }) => api.patch<Pago>(`/pagos/${id}/rechazar`, { motivo }), onSuccess: inv });
}
export function useRegistrarPago() {
  const inv = useInvalidar();
  return useMutation({
    mutationFn: (d: { alumno_id: string; cargos: { cargo_id: string; monto_aplicado: number }[]; metodo: 'transferencia' | 'efectivo'; monto: number; referencia?: string; comprobante_url?: string; fecha_pago?: string }) =>
      api.post<Pago>('/pagos', d),
    onSuccess: inv,
  });
}
export const buscarAlumnos = (q: string) => api.get<Pagina<AlumnoMin & { academico?: { grupo_actual_id?: { nombre: string } } }>>('/alumnos', { q, limit: 8 }).then((r) => r.datos);
