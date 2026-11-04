import { useMemo } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Button, EstadoError, Skeleton, pagina } from '@kairos/ui';
import { useLogout } from '@/features/auth/hooks';
import { useSolicitud } from './api';
import { PASOS, enviada, pasosCompletos, type RutaPaso } from './pasos';
import { SidebarRegistro } from './components/SidebarRegistro';
import type { ContextoRegistro } from './contexto';
import PasoDatos from './pasos/PasoDatos';
import PasoDomicilio from './pasos/PasoDomicilio';
import PasoEmergencia from './pasos/PasoEmergencia';
import PasoDocumentos from './pasos/PasoDocumentos';
import PasoRevision from './pasos/PasoRevision';
import EstadoSolicitud from './pasos/EstadoSolicitud';

function Layout() {
  const q = useSolicitud();
  const logout = useLogout();
  const { pathname } = useLocation();
  const ruta = pathname.split('/')[2] as RutaPaso | 'estado' | undefined;
  const completos = useMemo(() => pasosCompletos(q.data), [q.data]);
  // Se puede ir a cualquier paso completo y al primero pendiente; nunca saltarse uno.
  const primero = completos.findIndex((c) => !c);
  const habilitado = (i: number) => enviada(q.data) || i <= (primero === -1 ? PASOS.length - 1 : primero);
  const actual = PASOS.find((p) => p.ruta === ruta)?.ruta ?? null;

  const salir = (
    <Button variante="marca" className="self-start" cargando={logout.isPending} onClick={() => logout.mutate()}>
      Guardar y salir
    </Button>
  );

  let contenido;
  if (q.isPending)
    contenido = (
      <div className="flex w-full flex-col gap-7">
        <Skeleton className="h-2 w-full" />
        <Skeleton className="h-12 w-80" />
        <Skeleton className="h-64 w-full rounded-tarjeta" />
      </div>
    );
  else if (q.isError) contenido = <EstadoError onReintentar={() => q.refetch()} />;
  else {
    const i = PASOS.findIndex((p) => p.ruta === ruta);
    // Rutas inválidas o pasos bloqueados → al paso que toca
    const destino = enviada(q.data) ? 'estado' : PASOS[primero === -1 ? PASOS.length - 1 : primero].ruta;
    if (!ruta || (ruta !== 'estado' && i === -1) || (i >= 0 && !habilitado(i)) || (ruta === 'estado' && !enviada(q.data))) return <Navigate to={`/registro/${destino}`} replace />;
    contenido = (
      <AnimatePresence mode="wait">
        <motion.div key={ruta} variants={pagina} initial="inicial" animate="visible" exit="salida" className="w-full">
          <Outlet context={{ solicitud: q.data, completos } satisfies ContextoRegistro} />
        </motion.div>
      </AnimatePresence>
    );
  }

  return (
    <div className="flex min-h-screen bg-pagina">
      <SidebarRegistro actual={ruta === 'estado' ? null : actual} completos={completos} habilitado={habilitado} pie={salir} />
      <main className="min-w-0 flex-1 pt-12 pb-14">
        <div className="mx-auto flex w-full max-w-[920px] flex-col px-6">{contenido}</div>
      </main>
    </div>
  );
}

export default function RegistroPage() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={null} />
        <Route path="datos" element={<PasoDatos />} />
        <Route path="domicilio" element={<PasoDomicilio />} />
        <Route path="emergencia" element={<PasoEmergencia />} />
        <Route path="documentos" element={<PasoDocumentos />} />
        <Route path="revision" element={<PasoRevision />} />
        <Route path="estado" element={<EstadoSolicitud />} />
        <Route path="*" element={null} />
      </Route>
    </Routes>
  );
}
