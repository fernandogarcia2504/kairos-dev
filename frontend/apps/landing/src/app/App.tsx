import { lazy, Suspense } from 'react';
import { createBrowserRouter, RouterProvider, ScrollRestoration, Outlet } from 'react-router';
import { MotionConfig } from 'motion/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CargandoPantalla, Toaster } from '@kairos/ui';
import InicioPage from '@/features/inicio/InicioPage';

const PrivacidadPage = lazy(() => import('@/features/privacidad/PrivacidadPage'));

const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: 0 } } });

function Raiz() {
  return (
    <>
      <ScrollRestoration />
      <Outlet />
    </>
  );
}

const router = createBrowserRouter([
  {
    element: <Raiz />,
    children: [
      { path: '/', element: <InicioPage /> },
      {
        path: '/aviso-de-privacidad',
        element: (
          <Suspense fallback={<CargandoPantalla />}>
            <PrivacidadPage />
          </Suspense>
        ),
      },
      { path: '*', element: <InicioPage /> },
    ],
  },
]);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <RouterProvider router={router} />
        <Toaster />
      </MotionConfig>
    </QueryClientProvider>
  );
}
