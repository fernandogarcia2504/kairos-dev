import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { formato } from '@kairos/api';
import { Button, Card, Chip, EncabezadoTabla, EstadoError, EstadoVacio, KpiCard, Skeleton, cn, type EstadoChip } from '@kairos/ui';
import { AccionesCurso, useCursoActual } from '../CursoMaestroPage';
import { nombreCorte, useActividadesCurso, type ActividadResumen } from '../api';

export function estadoEvaluacion(a: ActividadResumen): {
  texto: string;
  chip: EstadoChip;
} {
  if (a.estado_actual === 'borrador') return { texto: 'Borrador', chip: 'contorno' };
  if (a.estado_actual === 'programada') return { texto: 'Programada', chip: 'info' };
  if (a.estado_actual === 'abierta') return { texto: 'En curso', chip: 'exito' };
  if (a.preguntas_por_revisar > 0 || a.por_calificar > 0)
    return {
      texto: `${a.preguntas_por_revisar || a.por_calificar} por revisar`,
      chip: 'advertencia',
    };
  return { texto: 'Cerrada', chip: 'exito' };
}

export const aplicacion = (a: Pick<ActividadResumen, 'fecha_apertura' | 'fecha_limite' | 'estado_actual'>) => {
  if (a.estado_actual === 'borrador') return 'Por definir';
  const mismoDia = formato.fecha(a.fecha_apertura) === formato.fecha(a.fecha_limite);
  return mismoDia ? `${formato.fecha(a.fecha_apertura)} · ${formato.hora(a.fecha_apertura)}–${formato.hora(a.fecha_limite)}` : `${formato.fecha(a.fecha_apertura)} – ${formato.fecha(a.fecha_limite)}`;
};

function IconoExamen() {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] bg-info-fondo text-info">
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
        <path d="M3 8.5 6.3 12 13 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

export function TabEvaluaciones() {
  const curso = useCursoActual();
  const navegar = useNavigate();
  const q = useActividadesCurso(curso._id, 'examen');
  const datos = q.data?.datos ?? [];
  const inscritos = q.data?.inscritos ?? 0;

  const kpis = useMemo(() => {
    const publicadas = datos.filter((a) => a.estado === 'publicada');
    const cerradas = datos.filter((a) => a.estado_actual === 'cerrada' && a.promedio != null).sort((a, b) => +new Date(b.fecha_limite) - +new Date(a.fecha_limite));
    const prom = cerradas.length ? Math.round((cerradas.reduce((s, a) => s + (a.promedio ?? 0), 0) / cerradas.length) * 10) / 10 : null;
    const proxima = datos.filter((a) => a.estado === 'publicada' && new Date(a.fecha_limite) > new Date()).sort((a, b) => +new Date(a.fecha_apertura) - +new Date(b.fecha_apertura))[0];
    return {
      publicadas: publicadas.length,
      total: datos.length,
      prom,
      ultima: cerradas[0],
      proxima,
      revisar: datos.reduce((s, a) => s + a.preguntas_por_revisar, 0),
    };
  }, [datos]);

  const nueva = () => navegar(`/cursos/${curso._id}/evaluaciones/nueva`);
  return (
    <>
      <AccionesCurso>
        <Button onClick={nueva}>+ Nueva evaluación</Button>
      </AccionesCurso>
      {q.isPending ? (
        <>
          <div className="grid grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[100px] rounded-tarjeta" />
            ))}
          </div>
          <Skeleton className="h-[300px] rounded-tarjeta" />
        </>
      ) : q.isError ? (
        <EstadoError onReintentar={() => q.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-4 gap-4">
            <KpiCard etiqueta="Evaluaciones publicadas" valor={kpis.publicadas} nota={`de ${kpis.total} del curso`} />
            <KpiCard
              etiqueta="Promedio en exámenes"
              valor={kpis.prom?.toFixed(1) ?? '—'}
              nota={
                kpis.ultima ? (
                  <span className="truncate text-advertencia">
                    {kpis.ultima.titulo.split('·')[0].trim()}: {kpis.ultima.promedio?.toFixed(1)}
                  </span>
                ) : (
                  'Sin exámenes cerrados'
                )
              }
            />
            <KpiCard
              etiqueta="Próxima evaluación"
              valor={kpis.proxima ? formato.fecha(kpis.proxima.fecha_apertura) : '—'}
              nota={kpis.proxima ? `${nombreCorte(kpis.proxima.corte)} · ${kpis.proxima.config_examen?.duracion_min ?? '—'} min` : 'Nada programado'}
            />
            <KpiCard
              etiqueta="Respuestas por revisar"
              valor={kpis.revisar}
              nota={<span className={kpis.revisar ? 'text-advertencia' : ''}>{kpis.revisar ? 'Preguntas abiertas' : 'Todo revisado'}</span>}
            />
          </div>
          {!datos.length ? (
            <EstadoVacio
              titulo="Aún no hay evaluaciones"
              descripcion="Crea exámenes en plataforma: las preguntas de opción múltiple se califican solas."
              accion={<Button onClick={nueva}>+ Nueva evaluación</Button>}
            />
          ) : (
            <Card padding="p-0" className="overflow-hidden">
              <EncabezadoTabla>
                <span className="flex-1">Evaluación</span>
                <span className="w-[150px]">Aplicación</span>
                <span className="w-[150px]">Resultados</span>
                <span className="w-[70px]">Valor</span>
                <span className="w-[120px]">Estado</span>
                <span className="w-[120px]" />
              </EncabezadoTabla>
              {datos.map((a, i) => {
                const est = estadoEvaluacion(a);
                const conResultados = a.estado_actual === 'cerrada' || a.entregadas > 0;
                const revisar = a.preguntas_por_revisar > 0 || a.por_calificar > 0;
                return (
                  <motion.div
                    key={a._id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{
                      opacity: 1,
                      y: 0,
                      transition: { delay: i * 0.03 },
                    }}
                    className="flex items-center gap-4 border-b border-borde px-5 py-3 last:border-0"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <IconoExamen />
                      <div className="min-w-0">
                        <p className="truncate text-cuerpo-fuerte text-texto">{a.titulo}</p>
                        <p className="truncate text-etiqueta text-texto-2">
                          {a.num_preguntas
                            ? [
                                `${a.num_preguntas} preguntas`,
                                a.preguntas_abiertas ? `${a.preguntas_abiertas} abiertas` : `${a.config_examen?.duracion_min ?? '—'} min`,
                                a.config_examen?.intentos ? `${a.config_examen.intentos} ${a.config_examen.intentos === 1 ? 'intento' : 'intentos'}` : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')
                            : 'Sin preguntas aún'}
                        </p>
                      </div>
                    </div>
                    <span className="w-[150px] text-cuerpo text-texto">{aplicacion(a)}</span>
                    <div className="flex w-[150px] flex-col gap-1">
                      {conResultados ? (
                        <>
                          <span className="text-cuerpo text-texto">
                            {a.entregadas} / {inscritos}
                            {a.promedio != null && ` · prom. ${a.promedio.toFixed(1)}`}
                          </span>
                          <div className="h-1.5 w-[102px] overflow-hidden rounded-full bg-pista">
                            <motion.div
                              className="h-full rounded-full bg-marca"
                              initial={{ width: 0 }}
                              animate={{
                                width: `${inscritos ? (a.entregadas / inscritos) * 100 : 0}%`,
                              }}
                              transition={{ duration: 0.6 }}
                            />
                          </div>
                        </>
                      ) : (
                        <span className="text-cuerpo text-texto">—</span>
                      )}
                    </div>
                    <span className="w-[70px] text-cuerpo text-texto">{a.valor_puntos ? `${a.valor_puntos} pts` : '—'}</span>
                    <span className="w-[120px]">
                      <Chip estado={est.chip}>{est.texto}</Chip>
                    </span>
                    <div className={cn('flex w-[120px] justify-end')}>
                      {revisar ? (
                        <Button onClick={() => navegar(`/cursos/${curso._id}/calificar/${a._id}`)}>Revisar</Button>
                      ) : conResultados ? (
                        <Button variante="secundario" onClick={() => navegar(`/cursos/${curso._id}/calificar/${a._id}?ver=todas`)}>
                          Ver resultados
                        </Button>
                      ) : (
                        <Button variante="secundario" onClick={() => navegar(`/cursos/${curso._id}/evaluaciones/${a._id}`)}>
                          Editar
                        </Button>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </Card>
          )}
        </>
      )}
    </>
  );
}
