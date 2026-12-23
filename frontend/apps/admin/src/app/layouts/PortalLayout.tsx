import { cloneElement } from 'react';
import { useLocation, useNavigate, useOutlet } from 'react-router';
import { AnimatePresence } from 'motion/react';
import { ANCHO_SIDEBAR, Button, EncabezadoEscuela, Sidebar, type ItemNav } from '@kairos/ui';
import { useLogout, useSesion } from '@/features/auth/hooks';
import { ESCUELA } from '@/shared/config';

// Mismo sidebar del diseño; cambian las secciones según el rol.
const MENU: Record<'admin' | 'docente', ItemNav[]> = {
  admin: [
    { to: '/', texto: 'Dashboard', exacto: true },
    { to: '/cursos', texto: 'Cursos' },
    { to: '/pagos', texto: 'Pagos' },
    { to: '/avisos', texto: 'Avisos' },
    { to: '/estudiantes', texto: 'Estudiantes' },
    { to: '/aspirantes', texto: 'Aspirantes' },
    { to: '/reinscripciones', texto: 'Reinscripciones' },
    { to: '/catalogos', texto: 'Catálogos' },
  ],
  docente: [
    { to: '/', texto: 'Dashboard', exacto: true },
    { to: '/cursos', texto: 'Mis cursos' },
    { to: '/evaluaciones', texto: 'Evaluaciones' },
    { to: '/calificaciones', texto: 'Calificaciones' },
    { to: '/avisos', texto: 'Avisos' },
    { to: '/calendario', texto: 'Calendario' },
  ],
};

export function PortalLayout() {
  const outlet = useOutlet();
  const ubicacion = useLocation();
  const logout = useLogout();
  const navegar = useNavigate();
  const { data: perfil } = useSesion();
  const clave = ubicacion.pathname.split('/').slice(0, 3).join('/');
  const items = MENU[perfil?.rol === 'docente' ? 'docente' : 'admin'];

  return (
    <div className="flex min-h-screen bg-pagina" style={{ ['--ancho-sidebar' as string]: `${ANCHO_SIDEBAR}px` }}>
      <Sidebar
        escuela={<EncabezadoEscuela nombre={ESCUELA.nombre} subtitulo={ESCUELA.ciclo} />}
        items={items}
        pie={
          <Button variante="marca" ancho cargando={logout.isPending} onClick={() => logout.mutate(undefined, { onSettled: () => navegar('/login', { replace: true }) })}>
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
