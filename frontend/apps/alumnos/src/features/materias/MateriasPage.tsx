import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { Button, EncabezadoPagina, Escalonado, EstadoError, EstadoVacio, Pagina, ProgressBar, Segmentado, Skeleton, aparecer } from '@kairos/ui';
import { Portada } from '@/shared/Portada';
import { useMisCursos, type InscripcionAlumno } from './api';

const nombreCorto = (nombre: string) => nombre.split('·')[0].trim();

export default function MateriasPage() {
  const { data, isPending, isError, refetch } = useMisCursos();
  const navegar = useNavigate();

  // Una pestaña por periodo (el más reciente primero)
  const periodos = useMemo(() => {
    const m = new Map<string, { id: string; nombre: string; inicio: string; materias: InscripcionAlumno[] }>();
    for (const i of data ?? []) {
      const p = i.periodo_id;
      if (!m.has(p._id)) m.set(p._id, { id: p._id, nombre: nombreCorto(p.nombre), inicio: p.fecha_inicio, materias: [] });
      m.get(p._id)!.materias.push(i);
    }
    return [...m.values()].sort((a, b) => +new Date(a.inicio) - +new Date(b.inicio));
  }, [data]);

  const [periodo, setPeriodo] = useState<string>();
  useEffect(() => {
    if (!periodo && periodos.length) setPeriodo(periodos[periodos.length - 1].id);
  }, [periodos, periodo]);
  const actual = periodos.find((p) => p.id === periodo);

  return (
    <Pagina>
      <EncabezadoPagina titulo="Materias" />
      {isPending ? (
        <>
          <Skeleton className="h-11 w-72 rounded-control" />
          <div className="grid grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="overflow-hidden rounded-tarjeta border border-borde bg-superficie shadow-tarjeta">
                <Skeleton className="h-[140px] rounded-none" />
                <div className="flex flex-col gap-3 px-5 pt-[18px] pb-5">
                  <Skeleton className="h-5 w-3/4" />
                  <Skeleton className="h-3.5 w-1/2" />
                  <Skeleton className="h-1.5 w-full" />
                  <Skeleton className="h-10 w-28 rounded-control" />
                </div>
              </div>
            ))}
          </div>
        </>
      ) : isError ? (
        <EstadoError onReintentar={refetch} />
      ) : !periodos.length ? (
        <EstadoVacio titulo="Aún no tienes materias" descripcion="Cuando Control Escolar te inscriba a tu grupo, tus materias aparecerán aquí." />
      ) : (
        <>
          {periodo && (
            <Segmentado id="periodos" valor={periodo} onCambio={setPeriodo} opciones={periodos.map((p) => ({ valor: p.id, texto: p.nombre }))} />
          )}
          <Escalonado key={periodo} className="grid grid-cols-3 gap-4">
            {actual?.materias.map((i) => {
              const r = i.resumen;
              return (
                <motion.article
                  key={i._id}
                  variants={aparecer}
                  whileHover={{ y: -3, boxShadow: '0 10px 24px rgb(0 0 0 / 0.08)' }}
                  className="flex flex-col overflow-hidden rounded-tarjeta border border-borde bg-superficie shadow-tarjeta"
                >
                  <Portada imagen={i.curso_id.materia_id.imagen_url} nombre={i.curso_id.materia_id.nombre} className="h-[140px] w-full" />
                  <div className="flex flex-col gap-3.5 px-5 pt-[18px] pb-5">
                    <div className="flex flex-col gap-1">
                      <h2 className="text-subtitulo text-texto">{i.curso_id.materia_id.nombre}</h2>
                      <p className="text-pequeno text-texto-2">{i.curso_id.docente_id?.nombre_completo ?? 'Docente por asignar'}</p>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <div className="flex justify-between">
                        <span className="text-etiqueta text-texto-2">Avance</span>
                        <span className="text-chip text-texto">
                          {r.entregas_hechas}/{r.entregas_total} tareas
                        </span>
                      </div>
                      <ProgressBar valor={r.entregas_total ? (r.entregas_hechas / r.entregas_total) * 100 : 0} alto={6} />
                    </div>
                    <Button variante="secundario" className="self-start" onClick={() => navegar(`/materias/${i.curso_id._id}`)}>
                      Ver detalles
                    </Button>
                  </div>
                </motion.article>
              );
            })}
          </Escalonado>
        </>
      )}
    </Pagina>
  );
}
