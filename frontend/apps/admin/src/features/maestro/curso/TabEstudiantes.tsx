import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Avatar, Buscador, Button, Card, Chip, EncabezadoTabla, EstadoError, EstadoVacio, KpiCard, Segmentado, Skeleton, cn } from '@kairos/ui';
import { useEstudiantesCurso } from '@/features/cursos/api';
import { AccionesCurso, useCursoActual } from '../CursoMaestroPage';
import { CORTES, a10, corteActual, nombreCorte, useLibreta } from '../api';
import { tonoCalificacion } from '../util';
import { ModalTarea } from './ModalTarea';

const prom = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
};

export function TabEstudiantes() {
  const curso = useCursoActual();
  const navegar = useNavigate();
  const estudiantes = useEstudiantesCurso(curso._id);
  const libreta = useLibreta(curso._id);
  const [filtro, setFiltro] = useState<'todos' | 'riesgo' | 'sin_entregar'>('todos');
  const [busqueda, setBusqueda] = useState('');
  const [nuevaTarea, setNuevaTarea] = useState(false);

  const datos = estudiantes.data ?? [];
  const lib = libreta.data;

  // Último examen calificado de cada alumno (0–10) y entregas pendientes de calificar
  const { ultimoExamen, porCalificar, pendientesTitulos } = useMemo(() => {
    const examenes = (lib?.actividades ?? []).filter((a) => a.tipo === 'examen').sort((a, b) => +new Date(b.fecha_limite) - +new Date(a.fecha_limite));
    const ultimo = new Map<string, number | null>();
    const indice = new Map<string, number>();
    for (const e of lib?.entregas ?? []) {
      const i = examenes.findIndex((x) => x._id === e.actividad_id);
      if (i < 0 || e.puntos == null) continue;
      const prev = indice.get(e.alumno_id);
      if (prev == null || i < prev) {
        indice.set(e.alumno_id, i);
        ultimo.set(e.alumno_id, a10(e.puntos, examenes[i].valor_puntos));
      }
    }
    const pend = (lib?.entregas ?? []).filter((e) => e.estado === 'entregada');
    const titulos = [
      ...new Set(
        pend
          .map((e) =>
            lib?.actividades
              .find((a) => a._id === e.actividad_id)
              ?.titulo.split('·')[0]
              .trim()
          )
          .filter(Boolean)
      ),
    ];
    return {
      ultimoExamen: ultimo,
      porCalificar: pend.length,
      pendientesTitulos: titulos,
    };
  }, [lib]);

  const stats = useMemo(() => {
    const promedio = prom(datos.map((d) => d.resumen?.promedio_actual));
    const actual = corteActual(datos);
    const idx = CORTES.findIndex((c) => c.valor === actual);
    const anterior = idx > 0 ? CORTES[idx - 1] : null;
    const promAnterior = anterior ? prom(datos.map((d) => d.calificaciones.find((c) => c.corte === anterior.valor)?.calificacion)) : null;
    return {
      promedio,
      variacion: promedio != null && promAnterior != null ? Math.round((promedio - promAnterior) * 10) / 10 : null,
      anterior: anterior ? nombreCorte(anterior.valor).toLowerCase() : null,
      riesgo: datos.filter((d) => d.resumen?.riesgo === 'en_riesgo').length,
      asistencia: prom(datos.map((d) => d.resumen?.porcentaje_asistencia)),
    };
  }, [datos]);

  const lista = useMemo(() => {
    const t = busqueda.trim().toLowerCase();
    return datos.filter(
      (d) =>
        (filtro === 'todos' || (filtro === 'riesgo' ? d.resumen?.riesgo === 'en_riesgo' : (d.resumen?.entregas_hechas ?? 0) < (d.resumen?.entregas_total ?? 0))) &&
        (!t || `${d.alumno_id.nombre_completo} ${d.alumno_id.matricula}`.toLowerCase().includes(t))
    );
  }, [datos, filtro, busqueda]);

  return (
    <>
      <AccionesCurso>
        <Button variante="secundario" onClick={() => navegar(`/cursos/${curso._id}/evaluaciones/nueva`)}>
          Nueva evaluación
        </Button>
        <Button onClick={() => setNuevaTarea(true)}>+ Nueva tarea</Button>
      </AccionesCurso>
      <ModalTarea abierto={nuevaTarea} onCerrar={() => setNuevaTarea(false)} />

      {estudiantes.isPending ? (
        <>
          <div className="grid grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[100px] rounded-tarjeta" />
            ))}
          </div>
          <Skeleton className="h-[420px] rounded-tarjeta" />
        </>
      ) : estudiantes.isError ? (
        <EstadoError onReintentar={() => estudiantes.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-4 gap-4">
            <KpiCard
              etiqueta="Promedio del grupo"
              valor={stats.promedio?.toFixed(1) ?? '—'}
              nota={
                stats.variacion != null ? (
                  <span className={stats.variacion >= 0 ? 'text-exito' : 'text-peligro'}>
                    {stats.variacion >= 0 ? '+' : ''}
                    {stats.variacion.toFixed(1)} vs. {stats.anterior}
                  </span>
                ) : (
                  'Ponderado del ciclo'
                )
              }
            />
            <KpiCard
              etiqueta="Entregas por calificar"
              valor={porCalificar}
              nota={<span className="truncate">{pendientesTitulos.length ? pendientesTitulos.slice(0, 2).join(' y ') : 'Todo al día'}</span>}
            />
            <KpiCard
              etiqueta="Alumnos en riesgo"
              valor={stats.riesgo}
              nota={<span className={stats.riesgo ? 'text-peligro' : ''}>{stats.riesgo ? 'Promedio menor a 7.0 o faltas' : 'Nadie en riesgo'}</span>}
            />
            <KpiCard etiqueta="Asistencia" valor={stats.asistencia != null ? `${Math.round(stats.asistencia)}%` : '—'} nota="Promedio del grupo" />
          </div>

          <Card padding="p-0" className="overflow-hidden">
            <div className="flex items-center gap-4 px-5 py-4">
              <h2 className="flex-1 text-titulo-tarjeta text-texto">Estudiantes del curso ({datos.length})</h2>
              <Segmentado
                id="filtro-estudiantes"
                tamano="sm"
                opciones={[
                  { valor: 'todos', texto: 'Todos' },
                  { valor: 'riesgo', texto: 'En riesgo' },
                  { valor: 'sin_entregar', texto: 'Sin entregar' },
                ]}
                valor={filtro}
                onCambio={setFiltro}
              />
              <Buscador placeholder="Buscar alumno…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} className="w-[200px]" />
            </div>
            <EncabezadoTabla>
              <span className="flex-1">Alumno</span>
              <span className="w-[90px]">Promedio</span>
              <span className="w-[150px]">Tareas entregadas</span>
              <span className="w-[110px]">Último examen</span>
              <span className="w-[100px]">Asistencia</span>
              <span className="w-[110px]">Estado</span>
              <span className="w-[80px]" />
            </EncabezadoTabla>
            {!lista.length ? (
              <EstadoVacio
                className="py-12"
                titulo={datos.length ? 'Nadie coincide con el filtro' : 'Aún no hay alumnos inscritos'}
                descripcion={datos.length ? 'Prueba con otro filtro o búsqueda.' : 'Control Escolar inscribe a los alumnos en el curso.'}
              />
            ) : (
              <AnimatePresence initial={false}>
                {lista.map((d, i) => {
                  const r = d.resumen;
                  const riesgo = r?.riesgo === 'en_riesgo';
                  const ex = ultimoExamen.get(d.alumno_id._id);
                  return (
                    <motion.div
                      key={d._id}
                      layout
                      initial={{ opacity: 0, y: 6 }}
                      animate={{
                        opacity: 1,
                        y: 0,
                        transition: { delay: Math.min(i, 12) * 0.02 },
                      }}
                      exit={{ opacity: 0 }}
                      className="flex items-center gap-4 border-b border-borde px-5 py-2.5 last:border-0 hover:bg-sutil/60"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <Avatar nombre={d.alumno_id.nombre_completo} tono={riesgo ? 2 : 0} />
                        <div className="min-w-0">
                          <p className="truncate text-cuerpo-fuerte text-texto">{d.alumno_id.nombre_completo}</p>
                          <p className="text-etiqueta text-texto-2">{d.alumno_id.matricula}</p>
                        </div>
                      </div>
                      <span className={cn('w-[90px] text-cuerpo-fuerte', tonoCalificacion(r?.promedio_actual))}>{r?.promedio_actual?.toFixed(1) ?? '—'}</span>
                      <span className="w-[150px] text-cuerpo text-texto">
                        {r?.entregas_hechas ?? 0} / {r?.entregas_total ?? 0}
                      </span>
                      <span className="w-[110px] text-cuerpo text-texto">{ex != null ? ex.toFixed(1) : '—'}</span>
                      <span className="w-[100px] text-cuerpo text-texto">{r?.porcentaje_asistencia != null ? `${r.porcentaje_asistencia}%` : '—'}</span>
                      <span className="w-[110px]">
                        <Chip estado={riesgo ? 'peligro' : 'neutro'}>{riesgo ? 'En riesgo' : 'Regular'}</Chip>
                      </span>
                      <Link to={`/cursos/${curso._id}/alumno/${d.alumno_id._id}`} className="w-[80px] text-right text-cuerpo-fuerte text-marca-fuerte hover:underline">
                        Ver ficha
                      </Link>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            )}
          </Card>
        </>
      )}
    </>
  );
}
