import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import { CargandoPantalla } from '@kairos/ui';
import { PortalLayout } from './layouts/PortalLayout';
import { RequiereSesion, SoloSinSesion } from '@/features/auth/RequiereSesion';
import { LoginPage } from '@/features/auth/LoginPage';
import { CambiarPasswordPage } from '@/features/auth/CambiarPasswordPage';
import { useSesion } from '@/features/auth/hooks';
import { ROLES_CONSULTA, type Rol } from '@kairos/api';

// Cada feature se carga solo cuando se visita (code splitting)
const DashboardPage = lazy(() => import('@/features/dashboard/DashboardPage'));
const MateriasPage = lazy(() => import('@/features/materias/MateriasPage'));
const MateriaPage = lazy(() => import('@/features/materias/MateriaPage'));
const EvaluacionPage = lazy(() => import('@/features/evaluacion/EvaluacionPage'));
const PagosPage = lazy(() => import('@/features/pagos/PagosPage'));
const AvisosPage = lazy(() => import('@/features/avisos/AvisosPage'));
const ExpedientePage = lazy(() => import('@/features/expediente/ExpedientePage'));
const CalendarioPage = lazy(() => import('@/features/calendario/CalendarioPage'));
const RegistroPage = lazy(() => import('@/features/registro/RegistroPage'));
const ReinscripcionPage = lazy(() => import('@/features/reinscripcion/ReinscripcionPage'));

const s = (n: ReactNode) => <Suspense fallback={<CargandoPantalla />}>{n}</Suspense>;

// Estudiante: portal completo. Baja temporal y egresado: solo consulta (expediente, pagos, avisos).
const PORTAL: Rol[] = ['estudiante', ...ROLES_CONSULTA];
const soloEstudiante = (n: ReactNode) => <RequiereSesion roles={['estudiante']}>{s(n)}</RequiereSesion>;

/** Inicio: el estudiante ve su dashboard; en modo consulta se abre el expediente. */
function Inicio() {
  const { data } = useSesion();
  if (data && ROLES_CONSULTA.includes(data.rol)) return <Navigate to="/expediente" replace />;
  return s(<DashboardPage />);
}

export const router = createBrowserRouter([
  { path: '/login', element: <SoloSinSesion><LoginPage /></SoloSinSesion> },
  { path: '/cambiar-password', element: <RequiereSesion roles={['aspirante', ...PORTAL]}><CambiarPasswordPage /></RequiereSesion> },
  { path: '/registro/*', element: <RequiereSesion roles={['aspirante']}>{s(<RegistroPage />)}</RequiereSesion> },
  { path: '/evaluacion/:entregaId', element: <RequiereSesion roles={['estudiante']}>{s(<EvaluacionPage />)}</RequiereSesion> },
  {
    path: '/',
    element: <RequiereSesion roles={PORTAL}><PortalLayout /></RequiereSesion>,
    children: [
      { index: true, element: <Inicio /> },
      { path: 'materias', element: soloEstudiante(<MateriasPage />) },
      { path: 'materias/:cursoId', element: soloEstudiante(<MateriaPage />) },
      { path: 'reinscripcion', element: soloEstudiante(<ReinscripcionPage />) },
      { path: 'pagos', element: s(<PagosPage />) },
      { path: 'pagos/pagar', element: s(<PagosPage pagar />) },
      { path: 'avisos', element: s(<AvisosPage />) },
      { path: 'expediente', element: s(<ExpedientePage />) },
      { path: 'calendario', element: <Navigate to="/calendario/mes" replace /> },
      { path: 'calendario/:vista', element: soloEstudiante(<CalendarioPage />) },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
