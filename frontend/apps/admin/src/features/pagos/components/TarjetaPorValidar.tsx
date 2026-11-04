import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ApiError, formato } from '@kairos/api';
import { Alerta, Button, Input, avisar, cn } from '@kairos/ui';
import { abrir } from '@/shared/archivos';
import { useRechazarPago, useValidarPago, type PagoAdmin } from '../api';

const pesos = (n: number) => `${formato.dinero(n, { centavos: true })} MXN`;

/** Figma "Transferencias por validar": comprobante, esperado vs. recibido y acciones. */
export function TarjetaPorValidar({ pago }: { pago: PagoAdmin }) {
  const validar = useValidarPago();
  const rechazar = useRechazarPago();
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const esperado = pago.cargos.reduce((s, c) => s + Math.max(0, (c.cargo_id?.monto ?? 0) - (c.cargo_id?.descuento ?? 0) - (c.cargo_id?.monto_pagado ?? 0)), 0);
  const coincide = Math.abs(esperado - pago.monto) < 0.01;
  const concepto = pago.cargos.map((c) => c.cargo_id?.descripcion.split(' · ')[0]).filter(Boolean).join(', ');

  async function ok() {
    try {
      const r = await validar.mutateAsync(pago._id);
      avisar.exito('Pago validado', `Recibo ${r.folio_recibo ?? ''} · ${pago.alumno_id.nombre_completo}`);
    } catch (e) {
      avisar.error('No se pudo validar', e instanceof ApiError ? e.message : undefined);
    }
  }
  async function no() {
    if (motivo.trim().length < 3) return;
    try {
      await rechazar.mutateAsync({ id: pago._id, motivo: motivo.trim() });
      avisar.info('Pago rechazado', 'El alumno verá el motivo en su estado de cuenta.');
    } catch (e) {
      avisar.error('No se pudo rechazar', e instanceof ApiError ? e.message : undefined);
    }
  }

  return (
    <motion.div layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40, transition: { duration: 0.2 } }} className="flex flex-col gap-3.5 rounded-tarjeta border border-borde bg-sutil p-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={!pago.comprobante_url}
          onClick={() => pago.comprobante_url && abrir(pago.comprobante_url)}
          title={pago.comprobante_url ? 'Ver comprobante' : 'Sin comprobante'}
          className="flex size-11 shrink-0 items-center justify-center rounded-control bg-pista text-texto-2 transition-colors enabled:hover:bg-borde disabled:opacity-50"
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
            <path d="M5 2.5h5.5L14 6v9.5H5z M10.5 2.5V6H14" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="min-w-0">
          <p className="truncate text-cuerpo-fuerte text-texto">{pago.alumno_id.nombre_completo}</p>
          <p className="truncate text-pequeno text-texto-2">{concepto || 'Pago'}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-control border border-borde bg-superficie px-3 py-2.5">
          <p className="text-etiqueta text-texto-2">Esperado</p>
          <p className="text-cuerpo-fuerte text-texto">{pesos(esperado)}</p>
        </div>
        <div className="rounded-control border border-borde bg-superficie px-3 py-2.5">
          <p className="text-etiqueta text-texto-2">Recibido</p>
          <p className={cn('text-cuerpo-fuerte', coincide ? 'text-texto' : 'text-peligro')}>{pesos(pago.monto)}</p>
        </div>
      </div>
      <p className={cn('flex items-center gap-2 text-pequeno font-semibold', coincide ? 'text-exito' : 'text-advertencia')}>
        <span className={cn('flex size-4 items-center justify-center rounded-full', coincide ? 'bg-exito-fondo' : 'bg-advertencia-fondo')}>{coincide ? '✓' : '!'}</span>
        {coincide ? 'Monto y referencia coinciden' : 'El monto no cubre todo lo esperado'}
      </p>
      {pago.referencia && <p className="-mt-2 text-etiqueta text-texto-2">Referencia: {pago.referencia} · {formato.fecha(pago.fecha_pago)}</p>}
      <AnimatePresence mode="wait" initial={false}>
        {rechazando ? (
          <motion.div key="r" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="flex flex-col gap-2 overflow-hidden">
            <Input autoFocus placeholder="Motivo del rechazo (lo verá el alumno)" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
            {motivo.length > 0 && motivo.trim().length < 3 && <Alerta tipo="advertencia">Escribe un motivo más claro.</Alerta>}
            <div className="grid grid-cols-2 gap-2">
              <Button variante="secundario" onClick={() => (setRechazando(false), setMotivo(''))}>
                Cancelar
              </Button>
              <Button variante="peligro" cargando={rechazar.isPending} disabled={motivo.trim().length < 3} onClick={no}>
                Rechazar pago
              </Button>
            </div>
          </motion.div>
        ) : (
          <motion.div key="a" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="grid grid-cols-2 gap-2">
            <Button variante="secundario" tamano="lg" onClick={() => setRechazando(true)}>
              Rechazar
            </Button>
            <Button tamano="lg" cargando={validar.isPending} onClick={ok}>
              Validar pago
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
