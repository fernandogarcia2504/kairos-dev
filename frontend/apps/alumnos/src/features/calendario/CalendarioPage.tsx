import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { formato } from '@kairos/api';
import { Card, Chip, EncabezadoPagina, Escalonado, EstadoError, Pagina, Segmentado, Select, Skeleton, SkeletonCard, TarjetaResumen, cn } from '@kairos/ui';
import { useMisCursos } from '@/features/materias/api';
import { useMisCargos } from '@/features/pagos/api';
import { useMisActividades } from './api';
import { ESTILO_TIPO, construirEventos, lunesDe, type TipoEvento } from './eventos';
import { VistaMes } from './vistas/VistaMes';
import { VistaSemana } from './vistas/VistaSemana';
import { VistaLista } from './vistas/VistaLista';

type Vista = 'mes' | 'semana' | 'lista';
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
/** "08 dic" (formato del diseño, sin el guion que pone Intl en es-MX). */
const diaMes = (f: string | Date, cero = true) => {
  const d = new Date(f);
  return `${cero ? String(d.getDate()).padStart(2, '0') : d.getDate()} ${MESES[d.getMonth()]}`;
};
const TIPOS: TipoEvento[] = ['examen', 'tarea', 'limite', 'clase'];

function Flecha({ izquierda, onClick, etiqueta }: { izquierda?: boolean; onClick: () => void; etiqueta: string }) {
  return (
    <motion.button type="button" whileTap={{ scale: 0.92 }} onClick={onClick} aria-label={etiqueta} className="flex size-9 items-center justify-center rounded-[9px] border border-borde bg-superficie transition-colors hover:bg-sutil">
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden className={izquierda ? 'rotate-180' : ''}>
        <path d="M6 3.5L10.5 8L6 12.5" stroke="#1F2421" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </motion.button>
  );
}

export default function CalendarioPage() {
  const { vista: v = 'mes' } = useParams();
  const vista = (['mes', 'semana', 'lista'].includes(v) ? v : 'mes') as Vista;
  const navegar = useNavigate();
  const [ancla, setAncla] = useState(() => new Date());
  const [direccion, setDireccion] = useState(0);
  const [tipos, setTipos] = useState<Set<TipoEvento>>(new Set(TIPOS));
  const [materia, setMateria] = useState('');

  const actividades = useMisActividades();
  const cursos = useMisCursos();
  const cargos = useMisCargos();

  const rango = useMemo(() => {
    if (vista === 'semana') {
      const d = lunesDe(ancla);
      const h = new Date(d);
      h.setDate(d.getDate() + 6);
      h.setHours(23, 59, 59);
      return { desde: d, hasta: h };
    }
    if (vista === 'lista') {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      const h = new Date(d);
      h.setDate(d.getDate() + 30);
      return { desde: d, hasta: h };
    }
    const d = lunesDe(new Date(ancla.getFullYear(), ancla.getMonth(), 1));
    const h = new Date(d);
    h.setDate(d.getDate() + 41);
    return { desde: d, hasta: h };
  }, [vista, ancla]);

  const eventos = useMemo(() => {
    if (!actividades.data || !cursos.data || !cargos.data) return [];
    return construirEventos({ actividades: actividades.data, cursos: cursos.data, cargos: cargos.data, ...rango }).filter(
      (e) => tipos.has(e.tipo) && (!materia || e.cursoId === materia)
    );
  }, [actividades.data, cursos.data, cargos.data, rango, tipos, materia]);

  const resumen = useMemo(() => {
    const acts = actividades.data ?? [];
    const ahora = new Date();
    const tareas = acts.filter((a) => a.tipo === 'tarea');
    const pendientes = tareas.filter((a) => a.mi_estado === 'pendiente' && new Date(a.fecha_limite) >= ahora);
    const hoy = pendientes.filter((a) => formato.diasHasta(a.fecha_limite) === 0).length;
    const lunes = lunesDe(ahora);
    const domingo = new Date(lunes);
    domingo.setDate(lunes.getDate() + 7);
    const examenes = acts.filter((a) => a.tipo === 'examen' && new Date(a.fecha_limite) >= lunes && new Date(a.fecha_limite) < domingo);
    const proxEx = examenes.filter((a) => new Date(a.fecha_limite) >= ahora).sort((a, b) => +new Date(a.fecha_limite) - +new Date(b.fecha_limite))[0];
    const entregadas = tareas.filter((a) => ['entregada', 'calificada'].includes(a.mi_estado)).length;
    const periodo = cursos.data?.find((i) => i.periodo_id.estado === 'activo')?.periodo_id ?? cursos.data?.[0]?.periodo_id;
    return { pendientes: pendientes.length, hoy, examenes: examenes.length, proxEx, entregadas, total: tareas.length, periodo };
  }, [actividades.data, cursos.data]);

  const mover = (n: number) => {
    setDireccion(n);
    setAncla((a) => {
      const d = new Date(a);
      if (vista === 'semana') d.setDate(d.getDate() + n * 7);
      else d.setMonth(d.getMonth() + n, 1);
      return d;
    });
  };

  const tituloRango =
    vista === 'semana'
      ? `${diaMes(rango.desde, false)} – ${diaMes(rango.hasta, false)} ${rango.hasta.getFullYear()}`
      : vista === 'mes'
        ? (() => {
            const s = ancla.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' }).replace(' de ', ' ');
            return s.charAt(0).toUpperCase() + s.slice(1);
          })()
        : 'Próximos eventos';

  const cargando = actividades.isPending || cursos.isPending || cargos.isPending;
  const error = actividades.isError || cursos.isError || cargos.isError;

  return (
    <Pagina>
      <EncabezadoPagina titulo="Calendario" />
      {cargando ? (
        <div className="flex gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex flex-1 flex-col gap-2.5 rounded-tarjeta border border-borde bg-superficie px-5 py-[18px] shadow-tarjeta">
              <Skeleton className="h-3.5 w-32" />
              <Skeleton className="h-7 w-14" />
              <Skeleton className="h-3.5 w-24" />
            </div>
          ))}
        </div>
      ) : (
        <Escalonado className="flex gap-4">
          <TarjetaResumen etiqueta="Tareas pendientes" valor={resumen.pendientes} nota={resumen.hoy ? `${resumen.hoy} vence${resumen.hoy > 1 ? 'n' : ''} hoy` : 'Ninguna vence hoy'} color="#159A72" />
          <TarjetaResumen etiqueta="Exámenes esta semana" valor={resumen.examenes} nota={resumen.proxEx ? `El próximo es ${formato.diaCorto(resumen.proxEx.fecha_limite).toLowerCase()}` : 'Sin exámenes próximos'} color="#9A2F1C" />
          <TarjetaResumen etiqueta="Fecha límite" valor={resumen.periodo ? diaMes(resumen.periodo.fecha_fin) : '—'} nota="Cierre de calificaciones" color="#C98A15" />
          <TarjetaResumen
            etiqueta="Tareas entregadas"
            valor={`${resumen.entregadas}/${resumen.total}`}
            nota={`${resumen.total ? Math.round((resumen.entregadas / resumen.total) * 100) : 0}% de avance`}
            color="#264C8F"
          />
        </Escalonado>
      )}

      {error ? (
        <EstadoError onReintentar={() => (actividades.refetch(), cursos.refetch(), cargos.refetch())} />
      ) : (
        <Card padding="" className="w-full overflow-hidden" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <div className="flex items-center justify-between px-5 py-4">
            {vista === 'lista' ? (
              <h2 className="text-titulo-tarjeta text-texto">Próximos eventos</h2>
            ) : (
              <div className="flex items-center gap-2.5">
                <Flecha izquierda etiqueta="Anterior" onClick={() => mover(-1)} />
                <AnimatePresence mode="wait" initial={false}>
                  <motion.p key={tituloRango} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="text-center text-titulo-tarjeta text-texto">
                    {tituloRango}
                  </motion.p>
                </AnimatePresence>
                <Flecha etiqueta="Siguiente" onClick={() => mover(1)} />
              </div>
            )}
            <Segmentado
              id="vista-cal"
              valor={vista}
              onCambio={(x) => navegar(`/calendario/${x}`, { replace: true })}
              opciones={[
                { valor: 'mes', texto: 'Mes' },
                { valor: 'semana', texto: 'Semana' },
                { valor: 'lista', texto: 'Lista' },
              ]}
            />
          </div>
          {vista !== 'lista' && (
            <div className="flex items-center justify-between border-t border-b border-borde bg-sutil px-5 py-3">
              <div className="flex items-center gap-2">
                <span className="text-pequeno text-texto-2">Mostrar:</span>
                {TIPOS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={tipos.has(t)}
                    onClick={() =>
                      setTipos((s) => {
                        const n = new Set(s);
                        if (n.has(t)) n.delete(t);
                        else n.add(t);
                        return n;
                      })
                    }
                    className={cn('transition-opacity', !tipos.has(t) && 'opacity-35')}
                  >
                    <Chip estado={ESTILO_TIPO[t].chip}>{ESTILO_TIPO[t].texto}</Chip>
                  </button>
                ))}
              </div>
              <div className="w-56">
                <Select value={materia} onChange={(e) => setMateria(e.target.value)} className="h-10 rounded-[9px] px-3">
                  <option value="">Todas las materias</option>
                  {(cursos.data ?? []).map((i) => (
                    <option key={i.curso_id._id} value={i.curso_id._id}>
                      {i.curso_id.materia_id.nombre}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          )}
          {cargando ? (
            <SkeletonCard className="m-5 border-0 shadow-none" lineas={6} />
          ) : (
            <AnimatePresence mode="wait" initial={false} custom={direccion}>
              <motion.div
                key={`${vista}-${tituloRango}`}
                initial={{ opacity: 0, x: direccion * 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direccion * -24 }}
                transition={{ duration: 0.22 }}
              >
                {vista === 'mes' && <VistaMes mes={ancla} eventos={eventos} />}
                {vista === 'semana' && <VistaSemana lunes={rango.desde} eventos={eventos} />}
                {vista === 'lista' && <VistaLista eventos={eventos} />}
              </motion.div>
            </AnimatePresence>
          )}
        </Card>
      )}
    </Pagina>
  );
}
