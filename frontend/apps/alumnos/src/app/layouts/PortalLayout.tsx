import { cloneElement } from 'react';
import { useLocation, useNavigate, useOutlet } from 'react-router';
import { AnimatePresence } from 'motion/react';
import { Alerta, ANCHO_SIDEBAR, Button, EncabezadoEscuela, Sidebar, type ItemNav } from '@kairos/ui';
import { ROLES_CONSULTA } from '@kairos/api';
import { useLogout, useSesion } from '@/features/auth/hooks';
import { ESCUELA } from '@/shared/config';

const ITEMS: ItemNav[] = [
  { to: '/', texto: 'Dashboard', exacto: true },
  { to: '/materias', texto: 'Materias' },
  { to: '/pagos', texto: 'Pagos' },
  { to: '/avisos', texto: 'Avisos' },
  { to: '/expediente', texto: 'Expedientes' },
  { to: '/calendario', texto: 'Calendario' },
  { to: '/reinscripcion', texto: 'Reinscripción' },
];

// Baja temporal y egresados: solo consulta
const ITEMS_CONSULTA: ItemNav[] = [
  { to: '/expediente', texto: 'Expediente' },
  { to: '/pagos', texto: 'Pagos' },
  { to: '/avisos', texto: 'Avisos' },
];

const AVISO_CONSULTA: Record<string, string> = {
  baja_temporal: 'Estás en baja temporal: puedes consultar tu expediente, pagos y avisos. Para reingresar, comunícate con Control Escolar.',
  egresado: 'Ya egresaste: puedes consultar tu expediente, calificaciones, pagos y avisos.',
};

/** Sidebar estudiante + contenido con transición entre páginas. */
export function PortalLayout() {
  const outlet = useOutlet();
  const ubicacion = useLocation();
  const logout = useLogout();
  const navegar = useNavigate();
  const { data: perfil } = useSesion();
  const consulta = !!perfil && ROLES_CONSULTA.includes(perfil.rol);
  // Las sub-rutas de una sección (p. ej. /materias/:id) no deben re-animar el sidebar, solo el contenido
  const clave = ubicacion.pathname.split('/').slice(0, 3).join('/');

  return (
    <div className="flex min-h-screen bg-pagina" style={{ ['--ancho-sidebar' as string]: `${ANCHO_SIDEBAR}px` }}>
      <Sidebar
        escuela={<EncabezadoEscuela nombre={ESCUELA.nombre} subtitulo={ESCUELA.ciclo} />}
        items={consulta ? ITEMS_CONSULTA : ITEMS}
        pie={
          <Button
            variante="marca"
            ancho
            cargando={logout.isPending}
            onClick={() => logout.mutate(undefined, { onSettled: () => navegar('/login', { replace: true }) })}
          >
            Cerrar sesión
          </Button>
        }
      />
      <div className="flex min-w-0 flex-1 flex-col">
        {consulta && perfil && (
          <div className="px-8 pt-6">
            <Alerta tipo="info">{AVISO_CONSULTA[perfil.rol]}</Alerta>
          </div>
        )}
        <AnimatePresence mode="wait" initial={false}>
          {outlet && cloneElement(outlet, { key: clave })}
        </AnimatePresence>
      </div>
    </div>
  );
}
