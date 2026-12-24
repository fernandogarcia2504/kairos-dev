import { useNavigate } from 'react-router';
import { abrirEnlace } from '@kairos/api';
import { motion } from 'motion/react';
import { Chip, cn } from '@kairos/ui';
import { ESTILO_TIPO, mismoDia, lunesDe, type Evento } from '../eventos';

const ENCABEZADOS = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];

/** Figma "Calendario · Mes": cuadrícula de 7 columnas, celdas de 108 px, fines de semana y días de otro mes en gris. */
export function VistaMes({ mes, eventos }: { mes: Date; eventos: Evento[] }) {
  const navegar = useNavigate();
  const inicio = lunesDe(new Date(mes.getFullYear(), mes.getMonth(), 1));
  const ultimo = new Date(mes.getFullYear(), mes.getMonth() + 1, 0);
  const semanas = Math.ceil(((ultimo.getTime() - inicio.getTime()) / 86400000 + 1) / 7);
  const hoy = new Date();

  return (
    <div>
      <div className="flex border-b border-borde">
        {ENCABEZADOS.map((d) => (
          <div key={d} className="min-w-0 flex-1 py-2.5 pl-3 text-encabezado-tabla text-texto-2">
            {d}
          </div>
        ))}
      </div>
      {Array.from({ length: semanas }).map((_, s) => (
        <div key={s} className="flex">
          {Array.from({ length: 7 }).map((__, d) => {
            const dia = new Date(inicio);
            dia.setDate(inicio.getDate() + s * 7 + d);
            const delMes = dia.getMonth() === mes.getMonth();
            const esHoy = mismoDia(dia, hoy);
            const finDeSemana = d >= 5;
            const anterior = dia < new Date(mes.getFullYear(), mes.getMonth(), 1);
            const delDia = delMes ? eventos.filter((e) => mismoDia(e.esLimite ? e.fin : e.inicio, dia)) : [];
            return (
              <motion.div
                key={d}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: (s * 7 + d) * 0.006 }}
                className={cn(
                  'relative flex h-[108px] min-w-0 flex-1 flex-col gap-1 overflow-hidden px-2.5 pt-2.5',
                  esHoy ? 'z-10 border-2 border-marca' : cn('border-borde', d < 6 && 'border-r', s < semanas - 1 && 'border-b'),
                  esHoy || (delMes && !finDeSemana) ? 'bg-superficie' : 'bg-sutil'
                )}
              >
                {!anterior && (
                  <div className="mb-0.5 flex items-center justify-between">
                    {esHoy ? (
                      <span className="flex size-[26px] shrink-0 items-center justify-center rounded-full bg-marca-fuerte text-chip text-white">{dia.getDate()}</span>
                    ) : (
                      <span className={cn('text-cuerpo-fuerte', delMes ? 'text-texto' : 'font-normal text-texto-2')}>{dia.getDate()}</span>
                    )}
                    {delDia.length > 2 && <span className="text-etiqueta text-texto-2">+{delDia.length - 2}</span>}
                  </div>
                )}
                {delDia.slice(0, 2).map((e) => (
                  <button key={e.id} type="button" title={`${e.titulo}${e.materia ? ` · ${e.materia}` : ''}`} onClick={() => (e.accion ? navegar(e.accion.ruta) : abrirEnlace(e.enlace))} className="max-w-full text-left transition-transform hover:scale-[1.03]">
                    <Chip estado={ESTILO_TIPO[e.tipo].chip} className="max-w-full truncate">
                      {e.tipo === 'clase' ? e.materia : e.tipo === 'examen' ? `Examen ${e.materia?.split(' ')[0] ?? ''}` : e.titulo}
                    </Chip>
                  </button>
                ))}
              </motion.div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
