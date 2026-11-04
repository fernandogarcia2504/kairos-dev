import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import { CargandoPantalla } from '@kairos/ui';
import { PortalLayout } from './layouts/PortalLayout';
import { RequiereSesion, SoloSinSesion } from '@/features/auth/RequiereSesion';
import { LoginPage } from '@/features/auth/LoginPage';
import { CambiarPasswordPage } from '@/features/auth/CambiarPasswordPage';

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

const s = (n: ReactNode) => <Suspense fallback={<CargandoPantalla />}>{n}</Suspense>;

export const router = createBrowserRouter([
  { path: '/login', element: <SoloSinSesion><LoginPage /></SoloSinSesion> },
  { path: '/cambiar-password', element: <RequiereSesion roles={['aspirante', 'estudiante']}><CambiarPasswordPage /></RequiereSesion> },
  { path: '/registro/*', element: <RequiereSesion roles={['aspirante']}>{s(<RegistroPage />)}</RequiereSesion> },
  { path: '/evaluacion/:entregaId', element: <RequiereSesion roles={['estudiante']}>{s(<EvaluacionPage />)}</RequiereSesion> },
  {
    path: '/',
    element: <RequiereSesion roles={['estudiante']}><PortalLayout /></RequiereSesion>,
    children: [
      { index: true, element: s(<DashboardPage />) },
      { path: 'materias', element: s(<MateriasPage />) },
      { path: 'materias/:cursoId', element: s(<MateriaPage />) },
      { path: 'pagos', element: s(<PagosPage />) },
      { path: 'pagos/pagar', element: s(<PagosPage pagar />) },
      { path: 'avisos', element: s(<AvisosPage />) },
      { path: 'expediente', element: s(<ExpedientePage />) },
      { path: 'calendario', element: <Navigate to="/calendario/mes" replace /> },
      { path: 'calendario/:vista', element: s(<CalendarioPage />) },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
