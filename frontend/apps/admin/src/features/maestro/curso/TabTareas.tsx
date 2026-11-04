import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { formato } from '@kairos/api';
import { Button, Card, Chip, EncabezadoTabla, EstadoError, EstadoVacio, MenuAcciones, Modal, Segmentado, Select, Skeleton, avisar, cn, type EstadoChip } from '@kairos/ui';
import { AccionesCurso, useCursoActual } from '../CursoMaestroPage';
import { textoFormatos, useActividadesCurso, useEliminarActividad, useGuardarActividad, type ActividadResumen } from '../api';
import { ModalTarea } from './ModalTarea';

type Filtro = 'todas' | 'abiertas' | 'por_calificar' | 'cerradas' | 'borradores';

export function estadoTarea(a: ActividadResumen): {
  texto: string;
  chip: EstadoChip;
} {
  if (a.estado_actual === 'borrador') return { texto: 'Borrador', chip: 'contorno' };
  if (a.estado_actual === 'programada') return { texto: 'Programada', chip: 'neutro' };
  if (a.estado_actual === 'abierta') return { texto: 'Abierta', chip: 'info' };
  if (a.por_calificar > 0) return { texto: 'Por calificar', chip: 'advertencia' };
  return { texto: 'Calificada', chip: 'exito' };
}

function IconoDoc() {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-borde bg-sutil text-texto-2">
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
        <path d="M4 1.5h5.5L13 5v9.5H4z M9.5 1.5V5H13" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

export function TabTareas() {
  const curso = useCursoActual();
  const navegar = useNavigate();
  const q = useActividadesCurso(curso._id, 'tarea');
  const eliminar = useEliminarActividad();
  const guardar = useGuardarActividad();
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [unidad, setUnidad] = useState('');
  const [modal, setModal] = useState<{ id?: string } | null>(null);
  const [borrar, setBorrar] = useState<ActividadResumen | null>(null);

  const datos = q.data?.datos ?? [];
  const inscritos = q.data?.inscritos ?? 0;
  const unidades = [...new Set(datos.map((a) => a.unidad).filter((u): u is number => u != null))].sort((a, b) => a - b);
  const nombreUnidad = (n: number) => curso.unidades?.find((u) => u.numero === n)?.titulo;

  const lista = useMemo(
    () =>
      datos.filter(
        (a) =>
          (!unidad || String(a.unidad) === unidad) &&
          (filtro === 'todas' ||
            (filtro === 'abiertas' && a.estado_actual === 'abierta') ||
            (filtro === 'por_calificar' && a.por_calificar > 0) ||
            (filtro === 'cerradas' && a.estado_actual === 'cerrada') ||
            (filtro === 'borradores' && a.estado_actual === 'borrador'))
      ),
    [datos, filtro, unidad]
  );

  async function confirmarBorrado() {
    if (!borrar) return;
    try {
      await eliminar.mutateAsync(borrar._id);
      avisar.exito('Tarea eliminada');
      setBorrar(null);
    } catch (e) {
      avisar.error('No se pudo eliminar', (e as Error).message);
    }
  }

  async function aBorrador(a: ActividadResumen) {
    try {
      await guardar.mutateAsync({ id: a._id, datos: { estado: 'borrador' } });
      avisar.exito('La tarea quedó oculta como borrador');
    } catch (e) {
      avisar.error('No se pudo cambiar', (e as Error).message);
    }
  }

  return (
    <>
      <AccionesCurso>
        <Button variante="secundario" onClick={() => navegar(`/cursos/${curso._id}/evaluaciones/nueva`)}>
          Nueva evaluación
        </Button>
        <Button onClick={() => setModal({})}>+ Nueva tarea</Button>
      </AccionesCurso>
      <ModalTarea abierto={!!modal} onCerrar={() => setModal(null)} actividadId={modal?.id} />
      <Modal
        abierto={!!borrar}
        onCerrar={() => setBorrar(null)}
        titulo="¿Eliminar la tarea?"
        descripcion={borrar?.titulo}
        pie={
          <>
            <Button variante="secundario" onClick={() => setBorrar(null)}>
              Cancelar
            </Button>
            <Button variante="peligro" onClick={confirmarBorrado} cargando={eliminar.isPending}>
              Eliminar
            </Button>
          </>
        }
      >
        <p className="text-cuerpo text-texto-2">Solo se pueden eliminar tareas sin entregas. Si ya hay entregas, cámbiala a borrador para ocultarla.</p>
      </Modal>

      <div className="mt-3 flex items-center gap-3">
        <Segmentado
          id="filtro-tareas"
          tamano="sm"
          opciones={[
            { valor: 'todas', texto: 'Todas' },
            { valor: 'abiertas', texto: 'Abiertas' },
            { valor: 'por_calificar', texto: 'Por calificar' },
            { valor: 'cerradas', texto: 'Cerradas' },
            { valor: 'borradores', texto: 'Borradores' },
          ]}
          valor={filtro}
          onCambio={setFiltro}
        />
        <div className="flex-1" />
        <div className="w-[220px] shrink-0">
          <Select aria-label="Unidad" value={unidad} onChange={(e) => setUnidad(e.target.value)} className="h-10">
            <option value="">Todas las unidades</option>
            {unidades.map((u) => (
              <option key={u} value={u}>
                Unidad {u}
                {nombreUnidad(u) ? ` · ${nombreUnidad(u)}` : ''}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {q.isPending ? (
        <Skeleton className="mt-2 h-[320px] rounded-tarjeta" />
      ) : q.isError ? (
        <EstadoError onReintentar={() => q.refetch()} />
      ) : !datos.length ? (
        <EstadoVacio
          titulo="Aún no hay tareas"
          descripcion="Crea la primera tarea del curso; puedes dejarla en borrador hasta que esté lista."
          accion={<Button onClick={() => setModal({})}>+ Nueva tarea</Button>}
        />
      ) : (
        <Card padding="p-0" className="mt-2 overflow-hidden">
          <EncabezadoTabla>
            <span className="flex-1">Tarea</span>
            <span className="w-[120px]">Fecha límite</span>
            <span className="w-[110px]">Entregas</span>
            <span className="w-[100px] whitespace-nowrap">Por calificar</span>
            <span className="w-[100px]">Estado</span>
            <span className="w-[150px]" />
          </EncabezadoTabla>
          {!lista.length && <EstadoVacio className="py-10" titulo="Ninguna tarea en este filtro" />}
          <AnimatePresence initial={false}>
            {lista.map((a, i) => {
              const est = estadoTarea(a);
              const pct = inscritos ? (a.entregadas / inscritos) * 100 : 0;
              return (
                <motion.div
                  key={a._id}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    transition: { delay: i * 0.03 },
                  }}
                  exit={{ opacity: 0 }}
                  className="flex items-center gap-4 border-b border-borde px-5 py-3 last:border-0"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <IconoDoc />
                    <div className="min-w-0">
                      <p className="truncate text-cuerpo-fuerte text-texto">{a.titulo}</p>
                      <p className="truncate text-etiqueta text-texto-2">
                        {[a.unidad && `Unidad ${a.unidad}`, textoFormatos(a.formatos_permitidos), `${a.valor_puntos} pts`].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                  </div>
                  <span className="w-[120px] text-cuerpo text-texto">{a.estado_actual === 'borrador' ? 'Sin publicar' : `${formato.fecha(a.fecha_limite)} · ${formato.hora(a.fecha_limite)}`}</span>
                  <div className="flex w-[110px] flex-col gap-1">
                    {a.estado_actual === 'borrador' ? (
                      <span className="text-cuerpo text-texto">—</span>
                    ) : (
                      <>
                        <span className="text-cuerpo text-texto">
                          {a.entregadas} / {inscritos}
                        </span>
                        <div className="h-1.5 w-[88px] overflow-hidden rounded-full bg-pista">
                          <motion.div
                            className="h-full rounded-full bg-marca"
                            initial={{ width: 0 }}
                            animate={{
                              width: `${Math.max(pct, a.entregadas ? 0 : 2)}%`,
                            }}
                            transition={{ duration: 0.6 }}
                          />
                        </div>
                      </>
                    )}
                  </div>
                  <span className={cn('w-[100px] text-cuerpo', a.por_calificar ? 'font-semibold text-advertencia' : 'text-texto')}>{a.estado_actual === 'borrador' ? '—' : a.por_calificar}</span>
                  <span className="w-[100px]">
                    <Chip estado={est.chip}>{est.texto}</Chip>
                  </span>
                  <div className="flex w-[150px] items-center justify-end gap-1">
                    {a.por_calificar > 0 ? (
                      <Button onClick={() => navegar(`/cursos/${curso._id}/calificar/${a._id}`)}>Calificar</Button>
                    ) : a.entregadas > 0 ? (
                      <Button variante="secundario" onClick={() => navegar(`/cursos/${curso._id}/calificar/${a._id}?ver=todas`)}>
                        Ver entregas
                      </Button>
                    ) : (
                      <Button variante="secundario" onClick={() => setModal({ id: a._id })}>
                        Editar
                      </Button>
                    )}
                    <MenuAcciones
                      opciones={[
                        {
                          texto: 'Editar',
                          onClick: () => setModal({ id: a._id }),
                        },
                        ...(a.entregadas
                          ? [
                              {
                                texto: 'Ver entregas',
                                onClick: () => navegar(`/cursos/${curso._id}/calificar/${a._id}?ver=todas`),
                              },
                            ]
                          : []),
                        ...(a.estado === 'publicada' && !a.entregadas
                          ? [
                              {
                                texto: 'Pasar a borrador',
                                onClick: () => aBorrador(a),
                              },
                            ]
                          : []),
                        ...(!a.entregadas
                          ? [
                              {
                                texto: 'Eliminar',
                                onClick: () => setBorrar(a),
                                peligro: true,
                              },
                            ]
                          : []),
                      ]}
                    />
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </Card>
      )}
    </>
  );
}
