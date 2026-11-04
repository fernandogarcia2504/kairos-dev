import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { useSesion } from '@/features/auth/hooks';

/** Muestra la versión de la pantalla que corresponde al rol; si el rol no tiene esa sección, vuelve al inicio. */
export function PorRol({ admin, docente }: { admin?: ReactNode; docente?: ReactNode }) {
  const { data } = useSesion();
  const el = data?.rol === 'docente' ? docente : admin;
  return el ? <>{el}</> : <Navigate to="/" replace />;
}
