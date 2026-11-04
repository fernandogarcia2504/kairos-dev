import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { ApiError } from '@kairos/api';
import {
  Avatar,
  BarraSeleccion,
  Buscador,
  Button,
  Card,
  Casilla,
  Chip,
  EncabezadoPagina,
  EncabezadoTabla,
  EstadoError,
  EstadoVacio,
  MenuAcciones,
  Modal,
  Pagina,
  ProgressBar,
  Skeleton,
  avisar,
  cn,
} from '@kairos/ui';
import { Migas } from '@/shared/Migas';
import { horarioLargo, nombreNivel } from '@/shared/escolar';
import { useCurso, useEstudiantesCurso, useQuitarDelCurso, type EstudianteCurso } from './api';
import { estadoCurso } from './estado';
import { ModalCurso } from './components/ModalCurso';
import { ModalMover } from './components/ModalMover';

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-t border-borde py-3 text-pequeno">
      <span className="text-texto-2">{etiqueta}</span>
      <span className="truncate text-right text-texto">{children}</span>
    </div>
  );
}

export default function CursoPage() {
  const { id = '' } = useParams();
  const navegar = useNavigate();
  const curso = useCurso(id);
  const estudiantes = useEstudiantesCurso(id);
  const quitar = useQuitarDelCurso(id);
  const [busqueda, setBusqueda] = useState('');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [editar, setEditar] = useState(false);
  const [mover, setMover] = useState(false);
  const [confirmarQuitar, setConfirmarQuitar] = useState(false);

  const lista = useMemo(() => {
    const t = busqueda.trim().toLowerCase();
    return (estudiantes.data ?? []).filter((e) => !t || `${e.alumno_id.nombre_completo} ${e.alumno_id.matricula}`.toLowerCase().includes(t));
  }, [estudiantes.data, busqueda]);
  const seleccion = (estudiantes.data ?? []).filter((e) => sel.has(e._id));
  const stats = useMemo(() => {
    const e = estudiantes.data ?? [];
    const proms = e.map((x) => x.resumen?.promedio_actual).filter((x): x is number => x != null);
    const asis = e.map((x) => x.resumen?.porcentaje_asistencia).filter((x): x is number => x != null);
    return {
      promedio: proms.length ? proms.reduce((a, b) => a + b, 0) / proms.length : null,
      asistencia: asis.length ? asis.reduce((a, b) => a + b, 0) / asis.length : null,
      riesgo: e.filter((x) => x.resumen?.riesgo === 'en_riesgo').length,
    };
  }, [estudiantes.data]);

  const alternar = (e: EstudianteCurso) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(e._id)) n.delete(e._id);
      else n.add(e._id);
      return n;
    });

  async function quitarSeleccion() {
    try {
      const r = await quitar.mutateAsync({ alumno_ids: seleccion.map((s) => s.alumno_id._id), motivo: 'Quitado del curso por Control Escolar' });
      avisar.exito(`${r.quitados} alumno${r.quitados !== 1 ? 's' : ''} fuera del curso`, 'Su historial queda guardado en el expediente.');
      setSel(new Set());
      setConfirmarQuitar(false);
    } catch (e) {
      avisar.error('No se pudo quitar', e instanceof ApiError ? e.message : undefined);
    }
  }

  if (curso.isError) return <Pagina><EstadoError mensaje={(curso.error as ApiError)?.status === 404 ? 'Este curso no existe o fue eliminado.' : undefined} onReintentar={() => curso.refetch()} /></Pagina>;
  const c = curso.data;
  const inscritos = estudiantes.data?.length ?? 0;
  const cupo = c?.cupo_maximo ?? 0;
  const est = c ? estadoCurso({ ...c, inscritos, grupo_id: { ...c.grupo_id, cupo_maximo: cupo } as never }) : null;

  return (
    <Pagina>
      <EncabezadoPagina
        migas={c ? <Migas items={[{ texto: 'Cursos', to: '/cursos' }, { texto: nombreNivel(c.materia_id.nivel), to: '/cursos' }, { texto: `Grupo ${c.grupo_id.nombre}` }]} /> : <Skeleton className="h-4 w-48" />}
        titulo={c ? c.materia_id.nombre : <Skeleton className="h-7 w-80" />}
        acciones={
          <>
            <Button variante="secundario" tamano="lg" disabled={!c} onClick={() => (sel.size ? setMover(true) : avisar.info('Selecciona alumnos', 'Marca en la tabla a quiénes quieres mover.'))}>
              Mover estudiantes
            </Button>
            <Button tamano="lg" disabled={!c} onClick={() => setEditar(true)}>
              Editar curso
            </Button>
          </>
        }
      />
      {c && est && (
        <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="-mt-2 flex flex-wrap gap-2">
          <Chip estado={est.chip}>{est.texto}</Chip>
          <Chip estado="neutro">{c.materia_id.clave}</Chip>
          <Chip estado="neutro">Grupo {c.grupo_id.nombre}</Chip>
          <Chip estado="contorno">
            {inscritos} / {cupo || '—'} alumnos
          </Chip>
        </motion.div>
      )}

      <div className="grid grid-cols-[358px_minmax(0,1fr)] items-start gap-4">
        <div className="flex flex-col gap-4">
          <Card padding="p-5" className="flex flex-col">
            <h2 className="pb-3 text-titulo-tarjeta text-texto">Información del curso</h2>
            {c ? (
              <>
                <Dato etiqueta="Docente">{c.docente_id?.nombre_completo ?? <span className="font-semibold text-peligro">Sin docente</span>}</Dato>
                <Dato etiqueta="Periodo">{c.periodo_id.nombre}</Dato>
                <Dato etiqueta="Horario">{horarioLargo(c.horario)}</Dato>
                <Dato etiqueta="Aula virtual">
                  {c.aula_virtual_url ? (
                    <a href={/^https?:/.test(c.aula_virtual_url) ? c.aula_virtual_url : `https://${c.aula_virtual_url}`} target="_blank" rel="noreferrer" className="hover:underline">
                      {c.aula_virtual_url.replace(/^https?:\/\//, '')}
                    </a>
                  ) : (
                    '—'
                  )}
                </Dato>
                <Dato etiqueta="Cupo">
                  {inscritos} de {cupo || '—'} lugares
                </Dato>
              </>
            ) : (
              <Skeleton className="h-44" />
            )}
          </Card>
          <Card padding="p-5" className="flex flex-col gap-3.5">
            <h2 className="text-titulo-tarjeta text-texto">Ponderación de la calificación</h2>
            {c &&
              (
                [
                  ['Exámenes', c.ponderacion.examenes],
                  ['Tareas', c.ponderacion.tareas],
                  ['Participación', c.ponderacion.participacion],
                ] as const
              ).map(([t, v]) => (
                <div key={t} className="flex flex-col gap-2">
                  <div className="flex justify-between text-pequeno">
                    <span className="text-texto">{t}</span>
                    <span className="font-semibold text-texto">{v}%</span>
                  </div>
                  <ProgressBar valor={v} alto={6} />
                </div>
              ))}
          </Card>
          <Card padding="p-5" className="grid grid-cols-3 gap-2">
            <div>
              <p className="text-etiqueta text-texto-2">Promedio</p>
              <p className="text-[22px] leading-[1.2] font-semibold text-texto">{stats.promedio?.toFixed(1) ?? '—'}</p>
            </div>
            <div>
              <p className="text-etiqueta text-texto-2">Asistencia</p>
              <p className="text-[22px] leading-[1.2] font-semibold text-texto">{stats.asistencia != null ? `${Math.round(stats.asistencia)}%` : '—'}</p>
            </div>
            <div>
              <p className="text-etiqueta text-texto-2">En riesgo</p>
              <p className={cn('text-[22px] leading-[1.2] font-semibold', stats.riesgo ? 'text-peligro' : 'text-texto')}>{stats.riesgo}</p>
            </div>
          </Card>
        </div>

        <Card padding="" className="overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4">
            <h2 className="text-titulo-tarjeta text-texto">Estudiantes inscritos</h2>
            <Buscador className="w-[200px]" placeholder="Buscar alumno…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          </div>
          <BarraSeleccion cantidad={sel.size} onLimpiar={() => setSel(new Set())}>
            <button type="button" className="text-cuerpo-fuerte text-marca-fuerte hover:underline" onClick={() => setMover(true)}>
              Mover
            </button>
            <button type="button" className="text-cuerpo-fuerte text-marca-fuerte hover:underline" onClick={() => setConfirmarQuitar(true)}>
              Quitar del curso
            </button>
          </BarraSeleccion>
          <EncabezadoTabla>
            <Casilla
              marcada={lista.length > 0 && lista.every((e) => sel.has(e._id))}
              indeterminada={sel.size > 0}
              onCambio={(v) => setSel(v ? new Set(lista.map((e) => e._id)) : new Set())}
            />
            <p className="flex-1">Alumno</p>
            <p className="w-[80px]">Promedio</p>
            <p className="w-[90px]">Entregas</p>
            <p className="w-[100px]">Estado</p>
            <p className="w-8" />
          </EncabezadoTabla>
          {estudiantes.isPending ? (
            Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 border-b border-borde px-5 py-3.5">
                <Skeleton className="size-[18px]" />
                <Skeleton className="size-[30px] rounded-full" />
                <Skeleton className="h-4 flex-1" />
              </div>
            ))
          ) : estudiantes.isError ? (
            <EstadoError className="m-5" onReintentar={() => estudiantes.refetch()} />
          ) : lista.length === 0 ? (
            <EstadoVacio className="py-12" titulo={inscritos ? 'Nadie coincide con la búsqueda' : 'Aún no hay alumnos inscritos'} descripcion={inscritos ? undefined : 'Los alumnos se inscriben al aceptarlos en Aspirantes o al moverlos desde otro grupo.'} />
          ) : (
            <motion.div initial="inicial" animate="visible" variants={{ visible: { transition: { staggerChildren: 0.025 } } }}>
              {lista.map((e) => {
                const riesgo = e.resumen?.riesgo === 'en_riesgo';
                const marcado = sel.has(e._id);
                return (
                  <motion.div
                    key={e._id}
                    variants={{ inicial: { opacity: 0, y: 6 }, visible: { opacity: 1, y: 0 } }}
                    className={cn('flex cursor-pointer items-center gap-4 border-b border-borde px-5 py-3 transition-colors last:border-0', marcado ? 'bg-exito-fondo/50' : 'hover:bg-sutil/70')}
                    onClick={() => navegar(`/estudiantes/${e.alumno_id._id}`)}
                  >
                    <Casilla marcada={marcado} onCambio={() => alternar(e)} />
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <Avatar nombre={e.alumno_id.nombre_completo} tono={riesgo ? 2 : 0} />
                      <div className="min-w-0">
                        <p className="truncate text-cuerpo-fuerte text-texto">{e.alumno_id.nombre_completo}</p>
                        <p className="text-etiqueta text-texto-2">{e.alumno_id.matricula}</p>
                      </div>
                    </div>
                    <p className={cn('w-[80px] text-cuerpo-fuerte', riesgo ? 'text-peligro' : 'text-texto')}>{e.resumen?.promedio_actual?.toFixed(1) ?? '—'}</p>
                    <p className="w-[90px] text-cuerpo text-texto">
                      {e.resumen?.entregas_hechas ?? 0} / {e.resumen?.entregas_total ?? 0}
                    </p>
                    <div className="w-[100px]">
                      <Chip estado={riesgo ? 'peligro' : 'neutro'}>{riesgo ? 'En riesgo' : 'Regular'}</Chip>
                    </div>
                    <div className="w-8" onClick={(ev) => ev.stopPropagation()}>
                      <MenuAcciones
                        opciones={[
                          { texto: 'Ver ficha', onClick: () => navegar(`/estudiantes/${e.alumno_id._id}`) },
                          { texto: 'Mover a otro grupo', onClick: () => (setSel(new Set([e._id])), setMover(true)) },
                          { texto: 'Quitar del curso', peligro: true, onClick: () => (setSel(new Set([e._id])), setConfirmarQuitar(true)) },
                        ]}
                      />
                    </div>
                  </motion.div>
                );
              })}
            </motion.div>
          )}
        </Card>
      </div>

      {c && <ModalCurso abierto={editar} onCerrar={() => setEditar(false)} curso={c} />}
      {c && <ModalMover abierto={mover} onCerrar={() => setMover(false)} curso={c} seleccion={seleccion} onQuitar={(i) => setSel((s) => new Set([...s].filter((x) => x !== i)))} onListo={() => setSel(new Set())} />}
      <Modal
        abierto={confirmarQuitar}
        onCerrar={() => setConfirmarQuitar(false)}
        titulo={`¿Quitar ${seleccion.length === 1 ? 'a este alumno' : `a ${seleccion.length} alumnos`} del curso?`}
        descripcion="Dejarán de ver el curso. Sus calificaciones y asistencias se conservan en el expediente."
        ancho={480}
        pie={
          <>
            <Button variante="secundario" onClick={() => setConfirmarQuitar(false)}>
              Cancelar
            </Button>
            <Button variante="peligro" cargando={quitar.isPending} onClick={quitarSeleccion}>
              Quitar del curso
            </Button>
          </>
        }
      >
        <ul className="flex flex-col gap-1.5">
          <AnimatePresence>
            {seleccion.map((s) => (
              <li key={s._id} className="flex items-center gap-2.5 text-cuerpo text-texto">
                <Avatar nombre={s.alumno_id.nombre_completo} tamano={26} /> {s.alumno_id.nombre_completo}
              </li>
            ))}
          </AnimatePresence>
        </ul>
      </Modal>
    </Pagina>
  );
}
