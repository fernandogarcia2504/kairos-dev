import { createContext, useContext, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, Navigate, Route, Routes, useParams } from 'react-router';
import { motion } from 'motion/react';
import { EncabezadoPagina, EstadoError, Pagina, Skeleton, cn } from '@kairos/ui';
import { Migas } from '@/shared/Migas';
import { nombreNivel } from '@/shared/escolar';
import { useCurso, type CursoDetalle } from '@/features/cursos/api';
import { TabEstudiantes } from './curso/TabEstudiantes';
import { TabTareas } from './curso/TabTareas';
import { TabEvaluaciones } from './curso/TabEvaluaciones';
import { TabCalificaciones } from './curso/TabCalificaciones';
import { TabMaterial } from './curso/TabMaterial';
import { CalificarPage } from './curso/CalificarPage';
import { EditorEvaluacion } from './curso/EditorEvaluacion';
import { MaterialDetalle } from './curso/MaterialDetalle';
import { FichaAlumno } from './curso/FichaAlumno';

/** El curso abierto, para que las pestañas no lo vuelvan a pedir. */
const CursoCtx = createContext<CursoDetalle | null>(null);
export const useCursoActual = () => useContext(CursoCtx)!;

/** Las pestañas ponen sus botones en el encabezado ("+ Nueva tarea", "Publicar calificaciones"…). */
const SlotCtx = createContext<HTMLElement | null>(null);
export function AccionesCurso({ children }: { children: ReactNode }) {
  const slot = useContext(SlotCtx);
  return slot ? createPortal(children, slot) : null;
}

const PESTANAS = [
  { to: '', texto: 'Estudiantes' },
  { to: 'tareas', texto: 'Tareas' },
  { to: 'evaluaciones', texto: 'Evaluaciones' },
  { to: 'calificaciones', texto: 'Calificaciones' },
  { to: 'material', texto: 'Material' },
];

export const migasCurso = (c: CursoDetalle, extra: { texto: string; to?: string }[] = []) => [
  { texto: 'Mis cursos', to: '/cursos' },
  ...(extra.length
    ? [
        {
          texto: `${c.materia_id.nombre} · ${c.grupo_id.nombre}`,
          to: `/cursos/${c._id}`,
        },
        ...extra,
      ]
    : [{ texto: nombreNivel(c.materia_id.nivel) }, { texto: `Grupo ${c.grupo_id.nombre}` }]),
];

function ConPestanas({ curso, children }: { curso: CursoDetalle; children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    <SlotCtx.Provider value={slot}>
      <Pagina className="gap-5">
        <EncabezadoPagina migas={<Migas items={migasCurso(curso)} />} titulo={curso.materia_id.nombre} acciones={<div ref={setSlot} className="flex items-center gap-3" />} />
        <nav className="-mt-1 flex gap-6 border-b border-borde" aria-label="Secciones del curso">
          {PESTANAS.map((p) => (
            <NavLink key={p.to} to={p.to ? `/cursos/${curso._id}/${p.to}` : `/cursos/${curso._id}`} end={!p.to} className="relative pb-2.5">
              {({ isActive }) => (
                <>
                  <span className={cn('text-cuerpo transition-colors', isActive ? 'font-semibold text-texto' : 'text-texto-2 hover:text-texto')}>{p.texto}</span>
                  {isActive && <motion.span layoutId="pestana-curso" className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-marca" />}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        {children}
      </Pagina>
    </SlotCtx.Provider>
  );
}

export default function CursoMaestroPage() {
  const { id = '' } = useParams();
  const q = useCurso(id);

  if (q.isPending)
    return (
      <Pagina>
        <Skeleton className="h-12 w-[420px]" />
        <Skeleton className="h-8 w-full" />
        <div className="grid grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[100px] rounded-tarjeta" />
          ))}
        </div>
        <Skeleton className="h-[360px] rounded-tarjeta" />
      </Pagina>
    );
  if (q.isError || !q.data)
    return (
      <Pagina>
        <EstadoError mensaje="No pudimos abrir este curso. Puede que ya no esté asignado a ti." onReintentar={() => q.refetch()} />
      </Pagina>
    );

  const c = q.data;
  const tab = (n: ReactNode) => <ConPestanas curso={c}>{n}</ConPestanas>;
  return (
    <CursoCtx.Provider value={c}>
      <Routes>
        <Route index element={tab(<TabEstudiantes />)} />
        <Route path="tareas" element={tab(<TabTareas />)} />
        <Route path="evaluaciones" element={tab(<TabEvaluaciones />)} />
        <Route path="calificaciones" element={tab(<TabCalificaciones />)} />
        <Route path="material" element={tab(<TabMaterial />)} />
        <Route path="material/:materialId" element={<MaterialDetalle />} />
        <Route path="calificar/:actividadId" element={<CalificarPage />} />
        <Route path="evaluaciones/nueva" element={<EditorEvaluacion />} />
        <Route path="evaluaciones/:actividadId" element={<EditorEvaluacion />} />
        <Route path="alumno/:alumnoId" element={<FichaAlumno />} />
        <Route path="*" element={<Navigate to={`/cursos/${c._id}`} replace />} />
      </Routes>
    </CursoCtx.Provider>
  );
}
