import { useSearchParams, Link, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { Avatar, Button, Card, Chip, EncabezadoPagina, EncabezadoTabla, EstadoError, EstadoVacio, KpiCard, Pagina, Segmentado, Skeleton, cn } from '@kairos/ui';
import { nombreNivel } from '@/shared/escolar';
import { useTablero } from '@/features/cursos/api';
import { useResumenDocente } from './api';
import { tonoCalificacion } from './util';

/** Calificaciones de todos los grupos del maestro + alumnos que necesitan atención. */
export default function CalificacionesPage() {
  const navegar = useNavigate();
  const [params, setParams] = useSearchParams();
  const vista = params.get('filtro') === 'riesgo' ? 'riesgo' : 'cursos';
  const tablero = useTablero();
  const resumen = useResumenDocente();
  const cursos = tablero.data?.cursos ?? [];
  const lista = resumen.data?.atencion.lista ?? [];

  const proms = cursos.map((c) => c.promedio).filter((x): x is number => x != null);
  const promedio = proms.length ? Math.round((proms.reduce((a, b) => a + b, 0) / proms.length) * 10) / 10 : null;

  return (
    <Pagina>
      <EncabezadoPagina titulo="Calificaciones" subtitulo="Libretas de tus grupos. Abre una para capturar y publicar por parcial." />
      {tablero.isPending ? (
        <>
          <div className="grid grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[100px] rounded-tarjeta" />
            ))}
          </div>
          <Skeleton className="h-[300px] rounded-tarjeta" />
        </>
      ) : tablero.isError ? (
        <EstadoError onReintentar={() => tablero.refetch()} />
      ) : !cursos.length ? (
        <EstadoVacio titulo="No tienes cursos asignados" />
      ) : (
        <>
          <div className="grid grid-cols-4 gap-4">
            <KpiCard etiqueta="Promedio general" valor={promedio?.toFixed(1) ?? '—'} nota={`${cursos.length} grupos`} />
            <KpiCard etiqueta="Alumnos en riesgo" valor={cursos.reduce((s, c) => s + c.en_riesgo, 0)} nota={<span className="text-peligro">Promedio menor a 7 o faltas</span>} />
            <KpiCard etiqueta="Por calificar" valor={cursos.reduce((s, c) => s + (c.por_calificar ?? 0), 0)} nota="entregas pendientes" />
            <KpiCard etiqueta="Alumnos" valor={tablero.data?.alumnos_inscritos ?? 0} nota="en tus grupos" />
          </div>
          <Segmentado
            id="vista-calificaciones"
            className="self-start"
            tamano="sm"
            opciones={[
              { valor: 'cursos', texto: 'Por grupo' },
              {
                valor: 'riesgo',
                texto: 'Necesitan atención',
                contador: resumen.data?.atencion.total,
              },
            ]}
            valor={vista}
            onCambio={(v) => setParams(v === 'riesgo' ? { filtro: 'riesgo' } : {})}
          />
          {vista === 'cursos' ? (
            <Card padding="p-0" className="overflow-hidden">
              <EncabezadoTabla>
                <span className="flex-1">Curso</span>
                <span className="w-[90px]">Alumnos</span>
                <span className="w-[90px]">Promedio</span>
                <span className="w-[100px]">Asistencia</span>
                <span className="w-[100px]">En riesgo</span>
                <span className="w-[110px]">Por calificar</span>
                <span className="w-[130px]" />
              </EncabezadoTabla>
              {cursos.map((c, i) => (
                <motion.div
                  key={c._id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    transition: { delay: i * 0.03 },
                  }}
                  className="flex items-center gap-4 border-b border-borde px-5 py-3 last:border-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-cuerpo-fuerte text-texto">{c.materia_id.nombre}</p>
                    <p className="text-etiqueta text-texto-2">
                      {nombreNivel(c.materia_id.nivel)} · Grupo {c.grupo_id.nombre}
                    </p>
                  </div>
                  <span className="w-[90px] text-cuerpo text-texto">{c.inscritos}</span>
                  <span className={cn('w-[90px] text-cuerpo-fuerte', tonoCalificacion(c.promedio))}>{c.promedio?.toFixed(1) ?? '—'}</span>
                  <span className="w-[100px] text-cuerpo text-texto">{c.asistencia != null ? `${c.asistencia}%` : '—'}</span>
                  <span className="w-[100px]">{c.en_riesgo ? <Chip estado="peligro">{c.en_riesgo}</Chip> : <span className="text-cuerpo text-texto-2">0</span>}</span>
                  <span className={cn('w-[110px] text-cuerpo', c.por_calificar ? 'font-semibold text-advertencia' : 'text-texto')}>{c.por_calificar ?? 0}</span>
                  <span className="flex w-[130px] justify-end">
                    <Button variante="secundario" onClick={() => navegar(`/cursos/${c._id}/calificaciones`)}>
                      Abrir libreta
                    </Button>
                  </span>
                </motion.div>
              ))}
            </Card>
          ) : resumen.isPending ? (
            <Skeleton className="h-[260px] rounded-tarjeta" />
          ) : !lista.length ? (
            <EstadoVacio titulo="Nadie necesita atención" descripcion="Ningún alumno tiene promedio bajo, faltas o tareas atrasadas." />
          ) : (
            <Card padding="p-0" className="overflow-hidden">
              <EncabezadoTabla>
                <span className="flex-1">Alumno</span>
                <span className="w-[240px]">Curso</span>
                <span className="w-[260px]">Motivo</span>
                <span className="w-[90px]" />
              </EncabezadoTabla>
              {lista.map((a, i) => (
                <motion.div
                  key={`${a.alumno_id}-${a.curso_id}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { delay: i * 0.03 } }}
                  className="flex items-center gap-4 border-b border-borde px-5 py-3 last:border-0"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar nombre={a.nombre_completo} tono={a.gravedad === 'alta' ? 3 : 2} />
                    <span className="truncate text-cuerpo-fuerte text-texto">{a.nombre_completo}</span>
                  </div>
                  <span className="w-[240px] truncate text-cuerpo text-texto">{a.curso}</span>
                  <span className="w-[260px]">
                    <Chip estado={a.gravedad === 'alta' ? 'peligro' : 'advertencia'}>{a.motivo}</Chip>
                  </span>
                  <Link to={`/cursos/${a.curso_id}/alumno/${a.alumno_id}`} className="w-[90px] text-right text-cuerpo-fuerte text-marca-fuerte hover:underline">
                    Ver ficha
                  </Link>
                </motion.div>
              ))}
            </Card>
          )}
        </>
      )}
    </Pagina>
  );
}
