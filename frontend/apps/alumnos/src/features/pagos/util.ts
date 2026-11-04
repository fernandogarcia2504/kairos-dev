import { formato, type Cargo, type Pago } from '@kairos/api';
import type { EstadoChip } from '@kairos/ui';

/** "Colegiatura noviembre · mensualidad 3 de 10" → título + detalle */
export function partesCargo(c: Pick<Cargo, 'descripcion'>) {
  const [titulo, ...resto] = c.descripcion.split(' · ');
  const detalle = resto.join(' · ');
  return { titulo, detalle: detalle ? detalle.charAt(0).toUpperCase() + detalle.slice(1) : '' };
}

export const porPagar = (c: Cargo) => c.estado === 'pendiente' || c.estado === 'vencido';
export const saldoDe = (c: Cargo) => c.saldo ?? Math.max(0, c.monto - (c.descuento ?? 0) - (c.monto_pagado ?? 0));

export const ESTADO_CARGO: Record<Cargo['estado'], { texto: string; chip: EstadoChip }> = {
  pendiente: { texto: 'Por pagar', chip: 'info' },
  vencido: { texto: 'Vencido', chip: 'peligro' },
  por_validar: { texto: 'En validación', chip: 'advertencia' },
  pagado: { texto: 'Pagado', chip: 'exito' },
  cancelado: { texto: 'Cancelado', chip: 'neutro' },
};

export const METODO: Record<Pago['metodo'], string> = { en_linea: 'En línea', transferencia: 'Transferencia', efectivo: 'Efectivo' };

/** El pago más reciente (no rechazado) que se aplicó a cada cargo. */
export function pagoPorCargo(pagos: Pago[]) {
  const m = new Map<string, Pago>();
  for (const p of pagos) {
    if (p.estado === 'rechazado') continue;
    for (const a of p.cargos) {
      const id = typeof a.cargo_id === 'string' ? a.cargo_id : a.cargo_id._id;
      const previo = m.get(id);
      if (!previo || +new Date(p.fecha_pago) > +new Date(previo.fecha_pago)) m.set(id, p);
    }
  }
  return m;
}

/** "vence martes 14 de nov" */
export const venceLargo = (f: string) =>
  `vence ${new Date(f).toLocaleDateString('es-MX', { weekday: 'long' })} ${new Date(f).getDate()} de ${new Date(f).toLocaleDateString('es-MX', { month: 'short' }).replace('.', '')}`;

export const venceCorto = (f: string) => `${new Date(f).getDate()} ${new Date(f).toLocaleDateString('es-MX', { month: 'short' }).replace('.', '')}`;

export { formato };

/** $2,800.00 (el diseño de pagos siempre muestra centavos) */
export const pesos = (n: number | null | undefined) => formato.dinero(n, { centavos: true });
