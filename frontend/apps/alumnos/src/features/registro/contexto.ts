import { useNavigate, useOutletContext } from 'react-router';
import { ApiError } from '@kairos/api';
import { avisar } from '@kairos/ui';
import type { Solicitud } from './api';
import { PASOS, type RutaPaso } from './pasos';

export interface ContextoRegistro {
  solicitud: Solicitud;
  completos: boolean[];
}

export function usePaso(ruta: RutaPaso) {
  const ctx = useOutletContext<ContextoRegistro>();
  const navegar = useNavigate();
  const i = PASOS.findIndex((p) => p.ruta === ruta);
  return {
    ...ctx,
    numero: i + 1,
    siguiente: () => navegar(`/registro/${PASOS[i + 1]?.ruta ?? 'estado'}`),
    anterior: () => navegar(`/registro/${PASOS[i - 1]?.ruta ?? PASOS[0].ruta}`),
  };
}

/** Error del servidor → toast legible */
export function errorAlGuardar(e: unknown) {
  const msg = e instanceof ApiError ? e.message : 'Revisa tu conexión e inténtalo de nuevo.';
  avisar.error('No pudimos guardar', msg);
}
