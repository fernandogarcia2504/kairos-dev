import { useNavigate } from 'react-router';
import { abrirEnlace } from '@kairos/api';
import { motion } from 'motion/react';
import { Button, Chip, EstadoVacio, Escalonado, aparecer } from '@kairos/ui';
import { ESTILO_TIPO, hhmm, mismoDia, type Evento } from '../eventos';

const titulo = (d: Date) => d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric' });
const tituloLargo = (d: Date) => d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Figma "Calendario · Lista": "Próximos eventos" agrupados por día (Hoy, Mañana, Jueves 15…, Próxima semana). */
export function VistaLista({ eventos }: { eventos: Evento[] }) {
  const navegar = useNavigate();
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const manana = new Date(hoy);
  manana.setDate(hoy.getDate() + 1);
  const finSemana = new Date(hoy);
  finSemana.setDate(hoy.getDate() + 7);

  const proximos = eventos.filter((e) => e.fin >= new Date());
  const grupos: { clave: string; titulo: string; nota?: string; resaltado?: boolean; items: Evento[] }[] = [];
  for (const e of proximos) {
    const dia = e.esLimite ? e.fin : e.inicio;
    let g;
    if (mismoDia(dia, hoy)) g = { clave: 'hoy', titulo: 'Hoy', nota: tituloLargo(dia), resaltado: true };
    else if (mismoDia(dia, manana)) g = { clave: 'manana', titulo: 'Mañana', nota: titulo(dia) };
    else if (dia < finSemana) g = { clave: dia.toDateString(), titulo: capital(titulo(dia)) };
    else g = { clave: 'despues', titulo: 'Próxima semana y después' };
    let grupo = grupos.find((x) => x.clave === g.clave);
    if (!grupo) grupos.push((grupo = { ...g, items: [] }));
    grupo.items.push(e);
  }

  if (!grupos.length) return <EstadoVacio titulo="No tienes eventos próximos" descripcion="Aquí verás tus entregas, exámenes, clases y fechas de pago." />;

  return (
    <Escalonado>
      {grupos.map((g) => (
        <div key={g.clave}>
          <motion.div variants={aparecer} className="flex items-baseline gap-2.5 border-t border-borde bg-sutil px-5 pt-3 pb-2.5">
            <span className={g.resaltado ? 'text-subtitulo text-marca-fuerte' : 'text-subtitulo text-texto'}>{g.titulo}</span>
            {g.nota && <span className="text-pequeno text-texto-2">{g.nota}</span>}
          </motion.div>
          {g.items.map((e) => (
            <motion.div key={e.id} variants={aparecer} className="flex h-16 items-center gap-4 border-t border-borde bg-superficie px-5 py-3.5">
              <span className="w-[104px] shrink-0 text-pequeno text-texto-2">{e.esLimite ? `Hasta ${hhmm(e.fin)}` : `${hhmm(e.inicio)} – ${hhmm(e.fin)}`}</span>
              <span className="size-2 shrink-0 rounded-full" style={{ background: ESTILO_TIPO[e.tipo].punto }} />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <p className="flex gap-1.5 text-cuerpo">
                  <span className="truncate font-semibold text-texto">{e.titulo}</span>
                  {e.materia && <span className="truncate text-texto-2">{e.materia}</span>}
                </p>
                <p className="truncate text-pequeno text-texto-2">{e.detalle}</p>
              </div>
              {e.estado && <Chip estado={e.estado.chip}>{e.estado.texto}</Chip>}
              <div className="flex h-10 w-[120px] shrink-0 justify-end">
                {e.accion ? (
                  <Button variante={e.accion.primaria ? 'primario' : 'secundario'} onClick={() => navegar(e.accion!.ruta)}>
                    {e.accion.texto}
                  </Button>
                ) : e.enlace && e.tipo === 'clase' && mismoDia(e.inicio, new Date()) ? (
                  <Button variante="secundario" onClick={() => abrirEnlace(e.enlace)}>
                    Entrar
                  </Button>
                ) : null}
              </div>
            </motion.div>
          ))}
        </div>
      ))}
    </Escalonado>
  );
}
