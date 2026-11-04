import { useEffect } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router';
import { MotionConfig } from 'motion/react';
import { Toaster, avisar } from '@kairos/ui';
import { queryClient } from '@/shared/queryClient';
import { eventosSesion } from '@/shared/api';
import { CLAVE_SESION } from '@/features/auth/hooks';
import { router } from './router';

export function App() {
  useEffect(() => {
    const perdida = () => {
      queryClient.setQueryData(CLAVE_SESION, null);
      avisar.info('Tu sesión terminó', 'Vuelve a iniciar sesión para continuar.');
      router.navigate(`/login?siguiente=${encodeURIComponent(location.pathname)}`, { replace: true });
    };
    const cambiar = () => router.navigate('/cambiar-password', { replace: true });
    eventosSesion.addEventListener('perdida', perdida);
    eventosSesion.addEventListener('cambiar-password', cambiar);
    return () => {
      eventosSesion.removeEventListener('perdida', perdida);
      eventosSesion.removeEventListener('cambiar-password', cambiar);
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <RouterProvider router={router} />
        <Toaster />
      </MotionConfig>
    </QueryClientProvider>
  );
}
