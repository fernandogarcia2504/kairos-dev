import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import type { Rol } from '@kairos/api';
import { CargandoPantalla, EstadoError } from '@kairos/ui';
import { useSesion } from './hooks';

/**
 * Protege rutas: sin sesión → /login; contraseña temporal → /cambiar-password;
 * rol equivocado → a su inicio (aspirante → /registro, estudiante → /).
 */
export function RequiereSesion({ roles, children }: { roles: Rol[]; children: ReactNode }) {
  const { data: perfil, isPending, isError, refetch } = useSesion();
  const ubicacion = useLocation();

  if (isPending) return <CargandoPantalla />;
  if (isError)
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <EstadoError mensaje="No pudimos conectar con el servidor." onReintentar={() => refetch()} />
      </div>
    );
  if (!perfil) return <Navigate to={`/login?siguiente=${encodeURIComponent(ubicacion.pathname)}`} replace />;
  if (perfil.debe_cambiar_password && ubicacion.pathname !== '/cambiar-password') return <Navigate to="/cambiar-password" replace />;
  if (!roles.includes(perfil.rol)) return <Navigate to={perfil.rol === 'aspirante' ? '/registro' : '/'} replace />;
  return <>{children}</>;
}

/** Para /login: si ya hay sesión, manda a su inicio. */
export function SoloSinSesion({ children }: { children: ReactNode }) {
  const { data: perfil, isPending } = useSesion();
  if (isPending) return <CargandoPantalla />;
  if (perfil) return <Navigate to={perfil.debe_cambiar_password ? '/cambiar-password' : perfil.rol === 'aspirante' ? '/registro' : '/'} replace />;
  return <>{children}</>;
}
