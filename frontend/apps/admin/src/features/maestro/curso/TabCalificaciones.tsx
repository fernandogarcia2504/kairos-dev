import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import type { Corte } from '@kairos/api';
import { Alerta, Avatar, Button, Card, Casilla, EstadoError, EstadoVacio, Modal, Segmentado, Skeleton, avisar, cn } from '@kairos/ui';
import { descargarCsv } from '@/shared/escolar';
import { AccionesCurso, useCursoActual } from '../CursoMaestroPage';
import { CORTES, a10, corteActual, nombreCorte, useAjustarCorte, useCalificarEntrega, useLibreta, usePublicarCorte, type EntregaLibreta } from '../api';

const CORTO: Record<string, string> = {
  tareas: 'pts',
  examenes: 'pts',
  participacion: 'pts',
};
const abreviar = (t: string) => {
  const base = t.split('·')[0].trim();
  return base.length > 12 ? `${base.slice(0, 8).trim()}. ${base.match(/\d+$/)?.[0] ?? ''}`.trim() : base;
};

/** Celda editable: clic → input; Enter/Tab guarda, Esc cancela. */
function Celda({ valor, onGuardar, clase, editable, titulo, vacio = '—', onAbrir }: { valor: number | null; onGuardar?: (v: number) => Promise<void>; clase?: string; editable: boolean; titulo?: string; vacio?: string; onAbrir?: () => void }) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState('');
  const [guardando, setGuardando] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editando) ref.current?.select();
  }, [editando]);

  async function confirmar() {
    const n = Number(texto.replace(',', '.'));
    if (texto === '' || n === valor) return setEditando(false);
    if (isNaN(n) || n < 0 || n > 10) {
      avisar.error('Escribe un número de 0 a 10');
      return ref.current?.focus();
    }
    setGuardando(true);
    try {
      await onGuardar?.(Math.round(n * 10) / 10);
      setEditando(false);
    } catch (e) {
      avisar.error('No se guardó', (e as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <td className={cn('relative h-[42px] border-l border-borde p-0 text-center text-cuerpo', clase)} title={titulo}>
      {editando ? (
        <input
          ref={ref}
          aria-label="Calificación"
          inputMode="decimal"
          value={texto}
          disabled={guardando}
          onChange={(e) => setTexto(e.target.value)}
          onBlur={confirmar}
          onKeyDown={(e) => (e.key === 'Enter' ? confirmar() : e.key === 'Escape' && setEditando(false))}
          className="absolute inset-0 w-full bg-superficie text-center text-cuerpo-fuerte outline-2 -outline-offset-2 outline-marca"
        />
      ) : (
        <button
          type="button"
          disabled={!editable && !onAbrir}
          onClick={() => (onAbrir ? onAbrir() : (setTexto(valor != null ? String(valor) : ''), setEditando(true)))}
          className={cn('h-full w-full', editable && 'cursor-text hover:bg-exito-fondo/50', onAbrir && 'cursor-pointer underline-offset-2 hover:underline')}
        >
          {valor == null ? vacio : valor >= 10 ? '10' : valor.toFixed(1)}
        </button>
      )}
    </td>
  );
}

function ModalPublicar({
  abierto,
  onCerrar,
  corte,
  stats,
}: {
  abierto: boolean;
  onCerrar: () => void;
  corte: Corte;
  stats: {
    alumnos: number;
    promedio: number | null;
    reprobados: number;
    editadas: number;
    sinEntregar: { titulo: string; n: number }[];
    riesgo: number;
  };
}) {
  const curso = useCursoActual();
  const publicar = usePublicarCorte(curso._id);
  const [ok, setOk] = useState(false);
  useEffect(() => setOk(false), [abierto]);

  async function confirmar() {
    try {
      const r = await publicar.mutateAsync(corte);
      avisar.exito(`${nombreCorte(corte)} publicado`, `${r.publicadas} alumnos ya pueden ver su calificación`);
      onCerrar();
    } catch (e) {
      avisar.error('No se pudo publicar', (e as Error).message);
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      separado
      ancho={436}
      titulo={`Publicar calificaciones · ${nombreCorte(corte)}`}
      descripcion={`${curso.materia_id.nombre} · Grupo ${curso.grupo_id.nombre}`}
      pie={
        <>
          <Button variante="secundario" onClick={onCerrar}>
            Revisar de nuevo
          </Button>
          <Button onClick={confirmar} cargando={publicar.isPending} disabled={!ok}>
            Publicar calificaciones
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-4 gap-2">
          {[
            { e: 'Alumnos', v: stats.alumnos, c: 'text-texto' },
            {
              e: 'Promedio',
              v: stats.promedio?.toFixed(1) ?? '—',
              c: 'text-texto',
            },
            {
              e: 'Reprobatorios',
              v: stats.reprobados,
              c: stats.reprobados ? 'text-peligro' : 'text-texto',
            },
            {
              e: 'Editadas',
              v: stats.editadas,
              c: stats.editadas ? 'text-advertencia' : 'text-texto',
            },
          ].map((k) => (
            <div key={k.e} className="rounded-control bg-sutil px-2.5 py-2">
              <p className="text-etiqueta text-texto-2">{k.e}</p>
              <p className={cn('text-[19px] font-semibold', k.c)}>{k.v}</p>
            </div>
          ))}
        </div>
        {stats.sinEntregar.map((s) => (
          <Alerta key={s.titulo} tipo="advertencia">
            {s.n} {s.n === 1 ? 'alumno no entregó' : 'alumnos no entregaron'} {s.titulo}. Se publicará con 0 en esa actividad.
          </Alerta>
        ))}
        <div className="flex flex-col gap-2.5">
          <p className="text-cuerpo-fuerte text-texto">Al publicar</p>
          <Casilla marcada onCambio={() => undefined} etiqueta="Se notifica a los alumnos del grupo" />
          {stats.riesgo > 0 && <Casilla marcada onCambio={() => undefined} etiqueta={`Control Escolar ve a los ${stats.riesgo} alumnos en riesgo en su tablero`} />}
          <Casilla marcada={ok} onCambio={setOk} etiqueta="Revisé las calificaciones y están completas" />
        </div>
        <Alerta tipo="info">Después de publicar, cualquier cambio requiere autorización de Control Escolar y queda registrado.</Alerta>
      </div>
    </Modal>
  );
}

/** Figma "Curso · Calificaciones": libreta por parcial, celdas editables y publicación. */
export function TabCalificaciones() {
  const curso = useCursoActual();
  const navegar = useNavigate();
  const q = useLibreta(curso._id);
  const calificar = useCalificarEntrega();
  const ajustar = useAjustarCorte();
  const [corte, setCorte] = useState<Corte | null>(null);
  const [publicar, setPublicar] = useState(false);

  const lib = q.data;
  const actual = corte ?? (lib ? corteActual(lib.inscripciones) : 'parcial_1');
  const columnas = useMemo(
    () => (lib?.actividades ?? []).filter((a) => a.corte === actual && a.estado === 'publicada' && (!a.fecha_apertura || new Date(a.fecha_apertura) <= new Date())).sort((a, b) => +new Date(a.fecha_limite) - +new Date(b.fecha_limite)),
    [lib, actual]
  );
  const mapa = useMemo(() => {
    const m = new Map<string, EntregaLibreta>();
    for (const e of lib?.entregas ?? []) {
      const k = `${e.alumno_id}:${e.actividad_id}`;
      const p = m.get(k);
      if (!p || (e.puntos ?? -1) > (p.puntos ?? -1)) m.set(k, e);
    }
    return m;
  }, [lib]);
  const filas = useMemo(() => [...(lib?.inscripciones ?? [])].sort((a, b) => a.alumno_id.nombre_completo.localeCompare(b.alumno_id.nombre_completo, 'es')), [lib]);
  const regCorte = (i: (typeof filas)[number]) => i.calificaciones.find((c) => c.corte === actual);
  const publicado = filas.length > 0 && filas.every((f) => regCorte(f)?.estado === 'publicada');
  const ahora = new Date();

  const stats = useMemo(() => {
    const vals = filas.map((f) => regCorte(f)?.calificacion).filter((v): v is number => v != null);
    return {
      alumnos: filas.length,
      promedio: vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null,
      reprobados: vals.filter((v) => v < 6).length,
      editadas: filas.filter((f) => regCorte(f)?.editada_manual && regCorte(f)?.estado === 'borrador').length,
      riesgo: filas.filter((f) => f.resumen?.riesgo === 'en_riesgo').length,
      sinEntregar: columnas
        .filter((a) => new Date(a.fecha_limite) < ahora)
        .map((a) => ({
          titulo: a.titulo.split('·')[0].trim(),
          n: filas.filter((f) => !mapa.has(`${f.alumno_id._id}:${a._id}`) || mapa.get(`${f.alumno_id._id}:${a._id}`)?.estado === 'sin_entregar').length,
        }))
        .filter((s) => s.n > 0),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filas, columnas, mapa, actual]);

  function exportar() {
    descargarCsv(`calificaciones-${curso.materia_id.clave}-${curso.grupo_id.nombre}-${actual}.csv`, [
      ['Matrícula', 'Alumno', ...columnas.map((a) => `${a.titulo} (${a.valor_puntos} pts)`), `Promedio ${nombreCorte(actual)}`, 'Estado'],
      ...filas.map((f) => [
        f.alumno_id.matricula,
        f.alumno_id.nombre_completo,
        ...columnas.map((a) => {
          const e = mapa.get(`${f.alumno_id._id}:${a._id}`);
          return e?.puntos != null ? e.puntos : '';
        }),
        regCorte(f)?.calificacion ?? '',
        regCorte(f)?.estado === 'publicada' ? 'Publicada' : 'Borrador',
      ]),
    ]);
  }

  return (
    <>
      <AccionesCurso>
        <Button variante="secundario" onClick={exportar} disabled={!filas.length}>
          Exportar a Excel
        </Button>
        <Button onClick={() => setPublicar(true)} disabled={!filas.length || publicado}>
          {publicado ? `${nombreCorte(actual)} publicado` : 'Publicar calificaciones'}
        </Button>
      </AccionesCurso>
      <ModalPublicar abierto={publicar} onCerrar={() => setPublicar(false)} corte={actual} stats={stats} />

      <div className="mt-3 flex items-center gap-4">
        <Segmentado id="corte" tamano="sm" opciones={CORTES.map((c) => ({ valor: c.valor, texto: c.texto }))} valor={actual} onCambio={setCorte} />
        <div className="flex-1" />
        {[
          { c: 'bg-advertencia-fondo', t: 'Editada sin publicar' },
          { c: 'bg-peligro-fondo', t: 'Reprobatoria' },
          { c: 'bg-neutro-fondo', t: 'Sin entregar' },
        ].map((l) => (
          <span key={l.t} className="flex items-center gap-1.5 text-etiqueta text-texto-2">
            <span className={cn('size-2.5 rounded-[3px]', l.c)} />
            {l.t}
          </span>
        ))}
      </div>

      {q.isPending ? (
        <Skeleton className="mt-2 h-[400px] rounded-tarjeta" />
      ) : q.isError ? (
        <EstadoError onReintentar={() => q.refetch()} />
      ) : !filas.length ? (
        <EstadoVacio titulo="Aún no hay alumnos inscritos" />
      ) : (
        <>
          {publicado && <Alerta tipo="exito">{nombreCorte(actual)} ya está publicado. Para corregir una calificación pide autorización a Control Escolar.</Alerta>}
          <Card padding="p-0" className="mt-2 overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-sutil text-encabezado-tabla text-texto-2">
                  <th className="sticky left-0 z-10 min-w-[230px] bg-sutil px-4 py-2 text-left font-medium">ALUMNO</th>
                  {columnas.map((a) => (
                    <th key={a._id} className="min-w-[64px] border-l border-borde px-1.5 py-2 font-medium" title={a.titulo}>
                      <span className="block uppercase">{abreviar(a.titulo)}</span>
                      <span className="block text-[10px] font-normal normal-case">
                        {a.valor_puntos} {CORTO[a.categoria_ponderacion]}
                      </span>
                    </th>
                  ))}
                  <th className="min-w-[80px] border-l border-borde px-2 py-2 font-medium">
                    <span className="block">PROMEDIO</span>
                    <span className="block text-[10px] font-normal normal-case">Ponderado</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f, i) => {
                  const reg = regCorte(f);
                  const prom = reg?.calificacion ?? null;
                  const editadaSinPublicar = reg?.editada_manual && reg.estado === 'borrador';
                  return (
                    <motion.tr
                      key={f._id}
                      initial={{ opacity: 0 }}
                      animate={{
                        opacity: 1,
                        transition: { delay: Math.min(i, 15) * 0.02 },
                      }}
                      className="border-t border-borde"
                    >
                      <td className="sticky left-0 z-10 bg-superficie px-4">
                        <Link to={`/cursos/${curso._id}/alumno/${f.alumno_id._id}`} className="flex items-center gap-2.5 py-2 hover:underline">
                          <Avatar nombre={f.alumno_id.nombre_completo} tamano={24} tono={f.resumen?.riesgo === 'en_riesgo' ? 2 : 0} />
                          <span className="truncate text-cuerpo-fuerte text-texto">{f.alumno_id.nombre_completo}</span>
                        </Link>
                      </td>
                      {columnas.map((a) => {
                        const e = mapa.get(`${f.alumno_id._id}:${a._id}`);
                        const pendiente = e?.estado === 'entregada';
                        const v = e && e.estado !== 'en_curso' && !pendiente ? a10(e.puntos, a.valor_puntos) : null;
                        const sin = !e || e.estado === 'sin_entregar';
                        // Los exámenes con preguntas abiertas se califican pregunta por pregunta (pantalla Calificar)
                        const editable = !publicado && !!e && (e.estado === 'calificada' || e.estado === 'sin_entregar' || (pendiente && a.tipo === 'tarea'));
                        return (
                          <Celda
                            key={a._id}
                            valor={sin && (!e || e.puntos == null) ? null : v}
                            vacio={pendiente ? 'Revisar' : undefined}
                            editable={editable}
                            onAbrir={pendiente && a.tipo === 'examen' ? () => navegar(`/cursos/${curso._id}/calificar/${a._id}`) : undefined}
                            titulo={!e ? 'Sin entrega: no se puede calificar todavía' : pendiente ? 'Entregada, sin calificar' : undefined}
                            clase={cn(sin ? 'bg-neutro-fondo/70 text-texto-2' : pendiente ? 'bg-advertencia-fondo/60 text-pequeno text-advertencia' : v != null && v < 6 ? 'bg-peligro-fondo text-peligro' : 'text-texto')}
                            onGuardar={async (n) => {
                              await calificar.mutateAsync({
                                id: e!._id,
                                datos: {
                                  puntos: Math.round(((n * a.valor_puntos) / 10) * 100) / 100,
                                },
                              });
                            }}
                          />
                        );
                      })}
                      <Celda
                        valor={prom}
                        editable={!publicado}
                        titulo={editadaSinPublicar ? 'Ajustada a mano (sin publicar)' : 'Clic para ajustar el promedio del parcial'}
                        clase={cn('font-semibold', editadaSinPublicar ? 'bg-advertencia-fondo' : '', prom != null && prom < 6 ? 'text-peligro' : 'text-texto')}
                        onGuardar={async (n) => {
                          await ajustar.mutateAsync({
                            inscripcionId: f._id,
                            corte: actual,
                            calificacion: n,
                          });
                        }}
                      />
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
            {!columnas.length && (
              <p className="border-t border-borde px-4 py-3 text-pequeno text-texto-2">No hay actividades publicadas en {nombreCorte(actual).toLowerCase()}. El promedio se puede capturar a mano.</p>
            )}
          </Card>
          <div className="flex items-center justify-between text-pequeno text-texto-2">
            <span>✎ Haz clic en cualquier celda para editarla. Los cambios se guardan como borrador hasta que publiques.</span>
            <span>Mostrando {filas.length} alumnos</span>
          </div>
        </>
      )}
    </>
  );
}
