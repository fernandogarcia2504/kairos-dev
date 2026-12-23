import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import { CargandoPantalla } from '@kairos/ui';
import { PortalLayout } from './layouts/PortalLayout';
import { RequiereSesion, SoloSinSesion } from '@/features/auth/RequiereSesion';
import { LoginPage } from '@/features/auth/LoginPage';
import { CambiarPasswordPage } from '@/features/auth/CambiarPasswordPage';
import { PorRol } from './PorRol';

const s = (n: ReactNode) => <Suspense fallback={<CargandoPantalla />}>{n}</Suspense>;

// Administración
const DashboardAdmin = lazy(() => import('@/features/dashboard/DashboardAdmin'));
const CursosAdmin = lazy(() => import('@/features/cursos/CursosPage'));
const CursoAdmin = lazy(() => import('@/features/cursos/CursoPage'));
const PagosAdmin = lazy(() => import('@/features/pagos/PagosPage'));
const AvisosPage = lazy(() => import('@/features/avisos/AvisosPage'));
const EstudiantesPage = lazy(() => import('@/features/estudiantes/EstudiantesPage'));
const EstudiantePage = lazy(() => import('@/features/estudiantes/EstudiantePage'));
const AspirantesPage = lazy(() => import('@/features/aspirantes/AspirantesPage'));
const AspirantePage = lazy(() => import('@/features/aspirantes/AspirantePage'));
const ReinscripcionesPage = lazy(() => import('@/features/reinscripciones/ReinscripcionesPage'));
const CatalogosPage = lazy(() => import('@/features/catalogos/CatalogosPage'));
// Maestros (fase 5)
const DashboardMaestro = lazy(() => import('@/features/maestro/DashboardMaestro'));
const MisCursos = lazy(() => import('@/features/maestro/MisCursosPage'));
const CursoMaestro = lazy(() => import('@/features/maestro/CursoMaestroPage'));
const EvaluacionesMaestro = lazy(() => import('@/features/maestro/EvaluacionesPage'));
const CalificacionesMaestro = lazy(() => import('@/features/maestro/CalificacionesPage'));
const CalendarioMaestro = lazy(() => import('@/features/maestro/CalendarioPage'));

export const router = createBrowserRouter([
  { path: '/login', element: <SoloSinSesion><LoginPage /></SoloSinSesion> },
  { path: '/cambiar-password', element: <RequiereSesion roles={['admin', 'docente']}><CambiarPasswordPage /></RequiereSesion> },
  {
    path: '/',
    element: <RequiereSesion roles={['admin', 'docente']}><PortalLayout /></RequiereSesion>,
    children: [
      { index: true, element: <PorRol admin={s(<DashboardAdmin />)} docente={s(<DashboardMaestro />)} /> },
      { path: 'cursos', element: <PorRol admin={s(<CursosAdmin />)} docente={s(<MisCursos />)} /> },
      { path: 'cursos/:id/*', element: <PorRol admin={s(<CursoAdmin />)} docente={s(<CursoMaestro />)} /> },
      { path: 'avisos', element: s(<AvisosPage />) },
      { path: 'avisos/nuevo', element: s(<AvisosPage nuevo />) },
      { path: 'pagos', element: <PorRol admin={s(<PagosAdmin />)} /> },
      { path: 'estudiantes', element: <PorRol admin={s(<EstudiantesPage />)} /> },
      { path: 'estudiantes/:id', element: <PorRol admin={s(<EstudiantePage />)} /> },
      { path: 'aspirantes', element: <PorRol admin={s(<AspirantesPage />)} /> },
      { path: 'aspirantes/:id/*', element: <PorRol admin={s(<AspirantePage />)} /> },
      { path: 'reinscripciones', element: <PorRol admin={s(<ReinscripcionesPage />)} /> },
      { path: 'catalogos', element: <PorRol admin={s(<CatalogosPage />)} /> },
      { path: 'evaluaciones/*', element: <PorRol docente={s(<EvaluacionesMaestro />)} /> },
      { path: 'calificaciones', element: <PorRol docente={s(<CalificacionesMaestro />)} /> },
      { path: 'calendario/*', element: <PorRol docente={s(<CalendarioMaestro />)} /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
