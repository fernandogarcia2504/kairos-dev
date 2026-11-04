import { cloneElement } from 'react';
import { useLocation, useNavigate, useOutlet } from 'react-router';
import { AnimatePresence } from 'motion/react';
import { ANCHO_SIDEBAR, Button, EncabezadoEscuela, Sidebar, type ItemNav } from '@kairos/ui';
import { useLogout } from '@/features/auth/hooks';
import { ESCUELA } from '@/shared/config';

const ITEMS: ItemNav[] = [
  { to: '/', texto: 'Dashboard', exacto: true },
  { to: '/materias', texto: 'Materias' },
  { to: '/pagos', texto: 'Pagos' },
  { to: '/avisos', texto: 'Avisos' },
  { to: '/expediente', texto: 'Expedientes' },
  { to: '/calendario', texto: 'Calendario' },
];

/** Sidebar estudiante + contenido con transición entre páginas. */
export function PortalLayout() {
  const outlet = useOutlet();
  const ubicacion = useLocation();
  const logout = useLogout();
  const navegar = useNavigate();
  // Las sub-rutas de una sección (p. ej. /materias/:id) no deben re-animar el sidebar, solo el contenido
  const clave = ubicacion.pathname.split('/').slice(0, 3).join('/');

  return (
    <div className="flex min-h-screen bg-pagina" style={{ ['--ancho-sidebar' as string]: `${ANCHO_SIDEBAR}px` }}>
      <Sidebar
        escuela={<EncabezadoEscuela nombre={ESCUELA.nombre} subtitulo={ESCUELA.ciclo} />}
        items={ITEMS}
        pie={
          <Button
            variante="marca"
            className="self-start"
            cargando={logout.isPending}
            onClick={() => logout.mutate(undefined, { onSettled: () => navegar('/login', { replace: true }) })}
          >
            Cerrar sesión
          </Button>
        }
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <AnimatePresence mode="wait" initial={false}>
          {outlet && cloneElement(outlet, { key: clave })}
        </AnimatePresence>
      </div>
    </div>
  );
}
