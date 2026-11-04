import { useMemo, useState } from 'react';
import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router';
import { motion } from 'motion/react';
import { formato } from '@kairos/api';
import { Button, Campo, Card, Chip, EncabezadoPagina, EncabezadoTabla, EstadoError, EstadoVacio, KpiCard, Modal, Pagina, Segmentado, Select, Skeleton, cn } from '@kairos/ui';
import { useTablero } from '@/features/cursos/api';
import { nombreCorte, useActividad, useMisActividades } from './api';

/** /evaluaciones/:id (enlace del dashboard) → el editor dentro de su curso. */
function IrAEvaluacion() {
  const { id } = useParams();
  const q = useActividad(id);
  if (q.isPending)
    return (
      <Pagina>
        <Skeleton className="h-[300px] rounded-tarjeta" />
      </Pagina>
    );
  if (q.isError || !q.data)
    return (
      <Pagina>
        <EstadoError mensaje="No encontramos esta evaluación." />
      </Pagina>
    );
  const curso = typeof q.data.curso_id === 'string' ? q.data.curso_id : q.data.curso_id._id;
  return <Navigate to={`/cursos/${curso}/evaluaciones/${q.data._id}`} replace />;
}

type Filtro = 'proximas' | 'en_curso' | 'cerradas' | 'borradores';

function Lista() {
  const navegar = useNavigate();
  const q = useMisActividades('examen');
  const tablero = useTablero();
  const [filtro, setFiltro] = useState<Filtro>('proximas');
  const [elegir, setElegir] = useState(false);
  const [cursoNuevo, setCursoNuevo] = useState('');

  const cursos = useMemo(() => new Map((tablero.data?.cursos ?? []).map((c) => [c._id, c])), [tablero.data]);
  const ahora = new Date();
  const datos = (q.data ?? []).map((a) => {
    const est = a.estado === 'borrador' ? 'borrador' : ahora < new Date(a.fecha_apertura) ? 'programada' : ahora <= new Date(a.fecha_limite) ? 'abierta' : 'cerrada';
    return {
      ...a,
      est,
      cursoId: typeof a.curso_id === 'string' ? a.curso_id : a.curso_id._id,
    };
  });
  const lista = datos
    .filter((a) => (filtro === 'proximas' ? a.est === 'programada' : filtro === 'en_curso' ? a.est === 'abierta' : filtro === 'cerradas' ? a.est === 'cerrada' : a.est === 'borrador'))
    .sort((a, b) => (filtro === 'cerradas' ? -1 : 1) * (+new Date(a.fecha_apertura) - +new Date(b.fecha_apertura)));
  const proxima = datos.filter((a) => a.est === 'programada').sort((a, b) => +new Date(a.fecha_apertura) - +new Date(b.fecha_apertura))[0];
  const semana = datos.filter((a) => a.est !== 'borrador' && Math.abs(formato.diasHasta(a.fecha_apertura)) <= 7 && new Date(a.fecha_apertura) >= ahora).length;

  return (
    <Pagina>
      <EncabezadoPagina
        titulo="Evaluaciones"
        subtitulo="Exámenes en plataforma de todos tus grupos"
        acciones={
          <Button onClick={() => (setCursoNuevo(tablero.data?.cursos[0]?._id ?? ''), setElegir(true))} disabled={!tablero.data?.cursos.length}>
            + Nueva evaluación
          </Button>
        }
      />
      <Modal
        abierto={elegir}
        onCerrar={() => setElegir(false)}
        titulo="Nueva evaluación"
        descripcion="Elige el curso; después puedes copiarla a otros grupos de la misma materia."
        pie={
          <>
            <Button variante="secundario" onClick={() => setElegir(false)}>
              Cancelar
            </Button>
            <Button onClick={() => navegar(`/cursos/${cursoNuevo}/evaluaciones/nueva`)} disabled={!cursoNuevo}>
              Continuar
            </Button>
          </>
        }
      >
        <Campo etiqueta="Curso">
          {(id) => (
            <Select id={id} value={cursoNuevo} onChange={(e) => setCursoNuevo(e.target.value)}>
              {(tablero.data?.cursos ?? []).map((c) => (
                <option key={c._id} value={c._id}>
                  {c.materia_id.nombre} · Grupo {c.grupo_id.nombre}
                </option>
              ))}
            </Select>
          )}
        </Campo>
      </Modal>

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
            <KpiCard
              etiqueta="Próxima evaluación"
              valor={proxima ? formato.fecha(proxima.fecha_apertura) : '—'}
              nota={proxima ? <span className="truncate">{proxima.titulo}</span> : 'Nada programado'}
            />
            <KpiCard etiqueta="Esta semana" valor={semana} nota="evaluaciones programadas" />
            <KpiCard etiqueta="En curso ahora" valor={datos.filter((a) => a.est === 'abierta').length} nota="abiertas en este momento" />
            <KpiCard etiqueta="Borradores" valor={datos.filter((a) => a.est === 'borrador').length} nota="sin publicar" />
          </div>
          <Segmentado
            id="filtro-evaluaciones"
            className="self-start"
            tamano="sm"
            opciones={[
              { valor: 'proximas', texto: 'Próximas' },
              { valor: 'en_curso', texto: 'En curso' },
              { valor: 'cerradas', texto: 'Cerradas' },
              { valor: 'borradores', texto: 'Borradores' },
            ]}
            valor={filtro}
            onCambio={setFiltro}
          />
          {!lista.length ? (
            <EstadoVacio
              titulo={datos.length ? 'Nada en este filtro' : 'Aún no tienes evaluaciones'}
              descripcion={datos.length ? undefined : 'Crea un examen en plataforma para cualquiera de tus grupos.'}
            />
          ) : (
            <Card padding="p-0" className="overflow-hidden">
              <EncabezadoTabla>
                <span className="flex-1">Evaluación</span>
                <span className="w-[220px]">Curso</span>
                <span className="w-[160px]">Aplicación</span>
                <span className="w-[90px]">Parcial</span>
                <span className="w-[110px]" />
              </EncabezadoTabla>
              {lista.map((a, i) => {
                const c = cursos.get(a.cursoId);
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
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-cuerpo-fuerte text-texto">{a.titulo}</p>
                      <p className="text-etiqueta text-texto-2">
                        {a.preguntas?.length ?? 0} preguntas · {a.config_examen?.duracion_min ?? '—'} min · {a.valor_puntos} pts
                      </p>
                    </div>
                    <span className="w-[220px] truncate text-cuerpo text-texto">{c ? `${c.materia_id.nombre} · ${c.grupo_id.nombre}` : '—'}</span>
                    <span className="w-[160px] text-cuerpo text-texto">{a.est === 'borrador' ? 'Por definir' : `${formato.diaCorto(a.fecha_apertura)} · ${formato.hora(a.fecha_apertura)}`}</span>
                    <span className="w-[90px]">
                      <Chip>{nombreCorte(a.corte)}</Chip>
                    </span>
                    <span className={cn('flex w-[110px] justify-end')}>
                      {a.est === 'cerrada' || a.est === 'abierta' ? (
                        <Button variante="secundario" onClick={() => navegar(`/cursos/${a.cursoId}/calificar/${a._id}?ver=todas`)}>
                          Resultados
                        </Button>
                      ) : (
                        <Button variante="secundario" onClick={() => navegar(`/cursos/${a.cursoId}/evaluaciones/${a._id}`)}>
                          Editar
                        </Button>
                      )}
                    </span>
                  </motion.div>
                );
              })}
            </Card>
          )}
        </>
      )}
    </Pagina>
  );
}

export default function EvaluacionesPage() {
  return (
    <Routes>
      <Route index element={<Lista />} />
      <Route path=":id" element={<IrAEvaluacion />} />
    </Routes>
  );
}
