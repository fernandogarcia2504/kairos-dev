import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { formato } from '@kairos/api';
import { Button, Card, Chip, EncabezadoPagina, EstadoError, Pagina, Skeleton, cn, type EstadoChip } from '@kairos/ui';
import { useTablero } from '@/features/cursos/api';
import { aulaUrl, useMisActividades } from './api';

const DIAS_JS = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'];
const ENCABEZADOS = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];

interface Evento {
  id: string;
  tipo: 'clase' | 'tarea' | 'examen';
  titulo: string;
  detalle: string;
  hora: string;
  fecha: Date;
  ir: () => void;
  aula?: string;
  corto?: string;
}
const CHIP: Record<Evento['tipo'], EstadoChip> = {
  clase: 'info',
  tarea: 'advertencia',
  examen: 'peligro',
};
const mismoDia = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const lunesDe = (d: Date) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};

/** Calendario del maestro: clases según horario + cierres de tareas y evaluaciones. */
export default function CalendarioPage() {
  const navegar = useNavigate();
  const tablero = useTablero();
  const actividades = useMisActividades();
  const [mes, setMes] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [dia, setDia] = useState(() => new Date());

  const inicio = lunesDe(mes);
  const ultimo = new Date(mes.getFullYear(), mes.getMonth() + 1, 0);
  const semanas = Math.ceil(((ultimo.getTime() - inicio.getTime()) / 864e5 + 1) / 7);
  const hoy = new Date();

  const eventosDe = useMemo(() => {
    const cursos = tablero.data?.cursos ?? [];
    const nombre = new Map(cursos.map((c) => [c._id, `${c.materia_id.nombre} · ${c.grupo_id.nombre}`]));
    const periodo = tablero.data?.periodo;
    return (d: Date): Evento[] => {
      const enPeriodo = !periodo || (d >= new Date(periodo.fecha_inicio) && d <= new Date(periodo.fecha_fin));
      const clases: Evento[] = enPeriodo
        ? cursos.flatMap((c) =>
            (c.horario ?? [])
              .filter((h) => h.dia === DIAS_JS[d.getDay()])
              .map((h) => ({
                id: `${c._id}-${h.hora_inicio}`,
                tipo: 'clase' as const,
                titulo: c.materia_id.nombre,
                corto: `${c.materia_id.clave} ${c.grupo_id.nombre}`,
                detalle: `Grupo ${c.grupo_id.nombre} · ${h.hora_inicio}–${h.hora_fin}`,
                hora: h.hora_inicio,
                fecha: d,
                aula: c.aula_virtual_url,
                ir: () => navegar(`/cursos/${c._id}`),
              }))
          )
        : [];
      const acts: Evento[] = (actividades.data ?? [])
        .filter((a) => a.estado === 'publicada' && mismoDia(new Date(a.tipo === 'examen' ? a.fecha_apertura : a.fecha_limite), d))
        .map((a) => {
          const cid = typeof a.curso_id === 'string' ? a.curso_id : a.curso_id._id;
          const f = a.tipo === 'examen' ? a.fecha_apertura : a.fecha_limite;
          return {
            id: a._id,
            tipo: a.tipo,
            titulo: a.titulo,
            detalle: `${nombre.get(cid) ?? ''} · ${a.tipo === 'examen' ? 'abre' : 'cierra'} ${formato.hora(f)}`,
            hora: formato.hora(f),
            fecha: d,
            ir: () => navegar(a.tipo === 'examen' ? `/cursos/${cid}/evaluaciones/${a._id}` : `/cursos/${cid}/calificar/${a._id}?ver=todas`),
          };
        });
      return [...clases, ...acts].sort((a, b) => a.hora.localeCompare(b.hora));
    };
  }, [tablero.data, actividades.data, navegar]);

  const delDia = eventosDe(dia);
  const titulo = mes.toLocaleDateString('es-MX', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <Pagina>
      <EncabezadoPagina
        titulo="Calendario"
        subtitulo="Tus clases en vivo, cierres de tareas y evaluaciones"
        acciones={
          <div className="flex items-center gap-2">
            <Button variante="secundario" onClick={() => (setMes(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), setDia(hoy))}>
              Hoy
            </Button>
            <Button variante="secundario" aria-label="Mes anterior" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))}>
              ‹
            </Button>
            <span className="w-[150px] text-center text-subtitulo text-texto">{titulo}</span>
            <Button variante="secundario" aria-label="Mes siguiente" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))}>
              ›
            </Button>
          </div>
        }
      />
      {tablero.isPending || actividades.isPending ? (
        <Skeleton className="h-[600px] rounded-tarjeta" />
      ) : tablero.isError || actividades.isError ? (
        <EstadoError onReintentar={() => (tablero.refetch(), actividades.refetch())} />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)_300px] items-start gap-4">
          <Card padding="p-0" className="overflow-hidden">
            <div className="flex border-b border-borde">
              {ENCABEZADOS.map((d) => (
                <div key={d} className="flex-1 py-2.5 pl-3 text-encabezado-tabla text-texto-2">
                  {d}
                </div>
              ))}
            </div>
            <AnimatePresence mode="wait">
              <motion.div key={mes.toISOString()} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.18 }}>
                {Array.from({ length: semanas }).map((_, s) => (
                  <div key={s} className="flex">
                    {Array.from({ length: 7 }).map((__, d) => {
                      const fecha = new Date(inicio);
                      fecha.setDate(inicio.getDate() + s * 7 + d);
                      const delMes = fecha.getMonth() === mes.getMonth();
                      const evs = delMes ? eventosDe(fecha) : [];
                      const elegido = mismoDia(fecha, dia);
                      const esHoy = mismoDia(fecha, hoy);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setDia(fecha)}
                          className={cn(
                            'relative flex h-[104px] min-w-0 flex-1 flex-col gap-1 overflow-hidden border-borde px-2 pt-2 text-left transition-colors',
                            d < 6 && 'border-r',
                            s < semanas - 1 && 'border-b',
                            delMes && d < 5 ? 'bg-superficie hover:bg-sutil' : 'bg-sutil',
                            elegido && 'ring-2 ring-marca ring-inset'
                          )}
                        >
                          <span className={cn('flex size-6 items-center justify-center rounded-full text-chip', esHoy ? 'bg-marca-fuerte text-white' : delMes ? 'text-texto' : 'text-texto-2')}>
                            {fecha.getDate()}
                          </span>
                          {evs.slice(0, 2).map((e) => (
                            <Chip key={e.id} estado={CHIP[e.tipo]} className="max-w-full truncate">
                              {e.tipo === 'clase' ? `${e.hora} ${e.corto}` : e.titulo}
                            </Chip>
                          ))}
                          {evs.length > 2 && <span className="text-etiqueta text-texto-2">+{evs.length - 2} más</span>}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </motion.div>
            </AnimatePresence>
          </Card>
          <Card className="sticky top-6 flex flex-col gap-3">
            <h2 className="text-titulo-tarjeta text-texto first-letter:uppercase">
              {dia.toLocaleDateString('es-MX', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              })}
            </h2>
            {!delDia.length && <p className="rounded-control bg-sutil px-4 py-6 text-center text-pequeno text-texto-2">Sin clases ni entregas este día.</p>}
            <AnimatePresence mode="popLayout">
              {delDia.map((e) => (
                <motion.div
                  key={e.id + dia.toDateString()}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col gap-1.5 rounded-control border border-borde p-3"
                >
                  <div className="flex items-center gap-2">
                    <Chip estado={CHIP[e.tipo]}>{e.tipo === 'clase' ? 'Clase' : e.tipo === 'tarea' ? 'Cierre de tarea' : 'Evaluación'}</Chip>
                    <span className="text-etiqueta text-texto-2">{e.hora}</span>
                  </div>
                  <button type="button" onClick={e.ir} className="text-left text-cuerpo-fuerte text-texto hover:underline">
                    {e.titulo}
                  </button>
                  <p className="text-etiqueta text-texto-2">{e.detalle}</p>
                  {e.tipo === 'clase' && e.aula && mismoDia(dia, hoy) && (
                    <a href={aulaUrl(e.aula)} target="_blank" rel="noreferrer" className="text-pequeno font-semibold text-marca-fuerte hover:underline">
                      Entrar a clase en línea ↗
                    </a>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
          </Card>
        </div>
      )}
    </Pagina>
  );
}
