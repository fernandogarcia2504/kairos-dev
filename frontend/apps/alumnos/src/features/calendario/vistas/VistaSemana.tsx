import { useEffect, useRef } from 'react';
import { abrirEnlace } from '@kairos/api';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { cn } from '@kairos/ui';
import { ESTILO_TIPO, hhmm, mismoDia, type Evento } from '../eventos';

const ENCABEZADOS = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];
const HORA_INICIO = 7;
const HORA_FIN = 24;
const ALTO_HORA = 64;

const inicioDe = (e: Evento) => (e.esLimite ? new Date(+e.fin - 45 * 60000) : e.inicio);

/** Reparte los eventos que se enciman en columnas (como Google Calendar). */
function columnas(evs: Evento[]) {
  const orden = [...evs].sort((a, b) => +inicioDe(a) - +inicioDe(b));
  const res = new Map<string, { col: number; total: number }>();
  let grupo: Evento[] = [];
  let finGrupo = 0;
  let fines: number[] = [];
  const cerrar = () => {
    for (const e of grupo) res.get(e.id)!.total = fines.length;
    grupo = [];
    fines = [];
  };
  for (const e of orden) {
    const ini = +inicioDe(e);
    const fin = Math.max(+e.fin, ini + 40 * 60000);
    if (grupo.length && ini >= finGrupo) cerrar();
    let col = fines.findIndex((f) => f <= ini);
    if (col === -1) col = fines.push(fin) - 1;
    else fines[col] = fin;
    res.set(e.id, { col, total: 1 });
    grupo.push(e);
    finGrupo = Math.max(finGrupo, fin);
  }
  cerrar();
  return res;
}

/** Figma "Calendario · Semana": columnas por día, filas por hora y eventos como bloques con borde de color. */
export function VistaSemana({ lunes, eventos }: { lunes: Date; eventos: Evento[] }) {
  const navegar = useNavigate();
  const cuerpo = useRef<HTMLDivElement>(null);
  const hoy = new Date();

  // Al abrir, desplaza al primer evento de la semana (o a las 7:00, como en el diseño)
  const primera = eventos.length ? Math.min(...eventos.map((e) => inicioDe(e).getHours())) : HORA_INICIO;
  useEffect(() => {
    const h = Math.max(HORA_INICIO, Math.min(primera - 1, HORA_FIN - 8));
    cuerpo.current?.scrollTo({ top: (h - HORA_INICIO) * ALTO_HORA, behavior: 'smooth' });
  }, [lunes, primera]);

  const dias = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(lunes);
    d.setDate(lunes.getDate() + i);
    return d;
  });
  const horas = Array.from({ length: HORA_FIN - HORA_INICIO }, (_, i) => HORA_INICIO + i);

  return (
    <div>
      <div className="flex border-b border-borde">
        <div className="w-16 shrink-0" />
        {dias.map((d, i) => {
          const esHoy = mismoDia(d, hoy);
          return (
            <div key={i} className="flex min-w-0 flex-1 items-baseline gap-1.5 py-3 pl-3">
              <span className="text-encabezado-tabla text-texto-2">{ENCABEZADOS[i]}</span>
              <span className={cn('text-subtitulo', esHoy ? 'text-marca' : 'text-texto')}>{d.getDate()}</span>
            </div>
          );
        })}
      </div>
      <div ref={cuerpo} className="relative max-h-[560px] overflow-y-auto">
        <div className="relative flex" style={{ height: horas.length * ALTO_HORA }}>
          <div className="w-16 shrink-0">
            {horas.map((h) => (
              <div key={h} className="px-3 pt-2 text-pequeno text-texto-2" style={{ height: ALTO_HORA }}>
                {String(h).padStart(2, '0')}:00
              </div>
            ))}
          </div>
          {dias.map((d, i) => {
            const delDia = eventos.filter((e) => mismoDia(e.esLimite ? e.fin : e.inicio, d));
            const pos = columnas(delDia);
            return (
              <div key={i} className={cn('relative min-w-0 flex-1 border-l border-borde', i >= 5 && 'bg-sutil')}>
                {horas.map((h) => (
                  <div key={h} className="border-b border-borde" style={{ height: ALTO_HORA }} />
                ))}
                {mismoDia(d, hoy) && (
                  <div className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-peligro" style={{ top: ((hoy.getHours() + hoy.getMinutes() / 60 - HORA_INICIO) * ALTO_HORA) }}>
                    <span className="absolute -top-[3px] -left-[4px] size-2 rounded-full bg-peligro" />
                  </div>
                )}
                {delDia.map((e, k) => {
                  const ini = inicioDe(e);
                  const { col, total } = pos.get(e.id)!;
                  const top = Math.max(0, (ini.getHours() + ini.getMinutes() / 60 - HORA_INICIO) * ALTO_HORA);
                  const alto = Math.max(e.esLimite ? 34 : 44, ((+e.fin - +ini) / 3600000) * ALTO_HORA - 4);
                  const est = ESTILO_TIPO[e.tipo];
                  return (
                    <motion.button
                      key={e.id}
                      type="button"
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: k * 0.03 }}
                      whileHover={{ scale: 1.02, zIndex: 20 }}
                      onClick={() => (e.accion ? navegar(e.accion.ruta) : abrirEnlace(e.enlace))}
                      title={`${e.titulo}${e.materia ? ` · ${e.materia}` : ''}`}
                      className={cn('absolute flex flex-col overflow-hidden rounded-[6px] border-l-[3px] px-3 py-1.5 text-left', est.bloque, est.borde)}
                      style={{ top: top + 2, height: alto, left: `calc(${(col / total) * 100}% + 4px)`, width: `calc(${100 / total}% - 8px)` }}
                    >
                      <span className={cn('truncate text-chip', est.letra)}>{e.esLimite ? `Entrega: ${e.titulo}` : e.titulo}</span>
                      {alto > 40 && (
                        <span className={cn('line-clamp-2 text-etiqueta', est.letra)}>
                          {e.esLimite ? `Hasta ${hhmm(e.fin)}` : `${hhmm(e.inicio)}–${hhmm(e.fin)}`}
                          {e.materia && ` · ${e.materia}`}
                        </span>
                      )}
                    </motion.button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
