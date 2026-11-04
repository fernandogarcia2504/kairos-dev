import { Link, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { formato } from '@kairos/api';
import { Avatar, Button, Card, CardHeader, Chip, EncabezadoPagina, Escalonado, EstadoError, EstadoVacio, KpiCard, Pagina, ProgressBar, Skeleton, cn } from '@kairos/ui';
import { useSesion } from '@/features/auth/hooks';
import { aulaUrl, useResumenDocente, type ResumenDocente } from './api';

const saludo = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
};
const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));

function Delta({ v, invertir }: { v: number; invertir?: boolean }) {
  const bueno = invertir ? v <= 0 : v >= 0;
  return (
    <span className={cn('inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-chip', bueno ? 'bg-exito-fondo text-exito' : 'bg-peligro-fondo text-peligro')}>
      {v >= 0 ? '▲' : '▼'} {Math.abs(v).toLocaleString('es-MX', { maximumFractionDigits: 1 })}
    </span>
  );
}

function TuDia({ dia }: { dia: ResumenDocente['dia'] }) {
  const ahora = new Date().getHours() * 60 + new Date().getMinutes();
  const proxima = dia.find((d) => d.tipo === 'clase' && minutos(d.hora_fin ?? d.hora) > ahora);
  const resto = dia.filter((d) => d !== proxima);
  const faltan = proxima ? minutos(proxima.hora) - ahora : 0;
  return (
    <Card padding="p-6" className="flex flex-col gap-4">
      <CardHeader
        titulo="Tu día"
        accion={
          <Link to="/calendario" className="text-cuerpo-fuerte text-marca-fuerte hover:underline">
            Ver calendario
          </Link>
        }
      />
      {proxima ? (
        <div className="flex flex-col gap-3 rounded-[12px] bg-exito-fondo p-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 text-exito">▶</span>
            <div>
              <p className="text-cuerpo-fuerte text-texto">{proxima.titulo}</p>
              <p className="text-pequeno text-exito">
                {proxima.hora} – {proxima.hora_fin} · {faltan > 0 ? `empieza en ${faltan >= 60 ? `${Math.floor(faltan / 60)} h ${faltan % 60} min` : `${faltan} min`}` : 'en curso'}
              </p>
            </div>
          </div>
          <a
            href={aulaUrl(proxima.aula)}
            target="_blank"
            rel="noreferrer"
            className={cn(
              'flex h-10 items-center justify-center rounded-control bg-marca-fuerte text-boton text-white transition-colors hover:bg-[#0f6a4e]',
              !proxima.aula && 'pointer-events-none opacity-50'
            )}
          >
            Entrar a clase
          </a>
        </div>
      ) : (
        <p className="rounded-[12px] bg-sutil px-4 py-5 text-center text-pequeno text-texto-2">No tienes más clases hoy.</p>
      )}
      <div className="flex flex-col">
        {resto.map((d, i) => (
          <div key={i} className="flex items-center gap-4 border-t border-borde py-3">
            <span className="w-11 text-cuerpo-fuerte text-texto">{d.hora}</span>
            <span className={cn('flex size-9 items-center justify-center rounded-control', d.tipo === 'clase' ? 'bg-info-fondo text-info' : 'bg-advertencia-fondo text-advertencia')}>
              {d.tipo === 'clase' ? '▶' : '◧'}
            </span>
            <div className="min-w-0">
              <p className="truncate text-cuerpo-fuerte text-texto">{d.titulo}</p>
              <p className="text-etiqueta text-texto-2">{d.detalle ?? 'Clase en línea'}</p>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

export default function DashboardMaestro() {
  const navegar = useNavigate();
  const { data: perfil } = useSesion();
  const q = useResumenDocente();
  const r = q.data;
  const partes = (perfil?.nombre_completo ?? '').split(/\s+/);
  const trato = /^(mtr[oa]|dr[a]?|lic|ing)\.?$/i.test(partes[0] ?? '') ? `${partes[0]} ${partes[1] ?? ''}` : partes[0];
  const clasesHoy = r?.dia.filter((d) => d.tipo === 'clase').length ?? 0;
  const hoy = new Date().toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <Pagina>
      <EncabezadoPagina
        titulo={`${saludo()}, `}
        resaltado={trato}
        subtitulo={`${hoy.charAt(0).toUpperCase()}${hoy.slice(1)} · ${clasesHoy ? `tienes ${clasesHoy} clase${clasesHoy > 1 ? 's' : ''} hoy` : 'hoy no tienes clases'}`}
      />
      {q.isPending ? (
        <>
          <div className="grid grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[122px] rounded-tarjeta" />
            ))}
          </div>
          <div className="grid grid-cols-[420px_minmax(0,1fr)] gap-4">
            <Skeleton className="h-[390px] rounded-tarjeta" />
            <Skeleton className="h-[270px] rounded-tarjeta" />
          </div>
        </>
      ) : q.isError || !r ? (
        <EstadoError onReintentar={() => q.refetch()} />
      ) : (
        <>
          <Escalonado className="grid grid-cols-4 gap-4">
            <KpiCard etiqueta="Entregas por calificar" valor={r.kpis.por_calificar} nota={`en ${r.kpis.por_calificar_cursos} curso${r.kpis.por_calificar_cursos !== 1 ? 's' : ''}`} />
            <KpiCard etiqueta="Alumnos en riesgo" valor={r.kpis.en_riesgo} nota={r.atencion.total ? `${r.atencion.total} necesitan atención` : 'Todos al corriente'} />
            <KpiCard
              etiqueta="Promedio de tus grupos"
              valor={r.kpis.promedio?.toFixed(1) ?? '—'}
              nota={
                r.kpis.promedio_variacion != null ? (
                  <>
                    <Delta v={r.kpis.promedio_variacion} /> vs. parcial 1
                  </>
                ) : (
                  'Sin parciales publicados'
                )
              }
            />
            <KpiCard etiqueta="Entregas a tiempo" valor={r.kpis.a_tiempo != null ? `${r.kpis.a_tiempo} %` : '—'} nota="últimas 3 semanas" />
          </Escalonado>

          <div className="grid grid-cols-[420px_minmax(0,1fr)] items-start gap-4">
            <TuDia dia={r.dia} />
            <Card padding="p-6" className="flex flex-col">
              <CardHeader
                titulo="Por calificar"
                accion={
                  <Link to="/evaluaciones" className="text-cuerpo-fuerte text-marca-fuerte hover:underline">
                    Ver todo
                  </Link>
                }
                className="pb-3"
              />
              {r.por_calificar.length === 0 ? (
                <EstadoVacio className="py-8" titulo="¡Nada pendiente!" descripcion="Cuando tus alumnos entreguen, aparecerá aquí." />
              ) : (
                r.por_calificar.map((p, i) => (
                  <motion.div
                    key={p.actividad_id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className="flex items-center gap-3 border-t border-borde py-3"
                  >
                    <span className={cn('flex size-9 items-center justify-center rounded-control', p.tipo === 'examen' ? 'bg-peligro-fondo text-peligro' : 'bg-advertencia-fondo text-advertencia')}>
                      ◧
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-cuerpo-fuerte text-texto">{p.titulo}</p>
                      <p className="truncate text-etiqueta text-texto-2">
                        {p.curso} · desde {formato.relativo(p.desde)}
                      </p>
                    </div>
                    <Chip estado={p.entregas > 10 ? 'advertencia' : p.tipo === 'examen' ? 'peligro' : 'neutro'}>{p.entregas} entregas</Chip>
                    <Button variante="secundario" onClick={() => navegar(`/cursos/${p.curso_id}/calificar/${p.actividad_id}`)}>
                      Calificar
                    </Button>
                  </motion.div>
                ))
              )}
            </Card>
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_358px] items-start gap-4">
            <Card padding="p-6" className="flex flex-col">
              <CardHeader
                titulo="Alumnos que necesitan atención"
                accion={
                  r.atencion.total > 0 && (
                    <Link to="/calificaciones?filtro=riesgo" className="text-cuerpo-fuerte text-marca-fuerte hover:underline">
                      Ver los {r.atencion.total}
                    </Link>
                  )
                }
                className="pb-3"
              />
              {r.atencion.lista.length === 0 ? (
                <p className="py-6 text-center text-pequeno text-texto-2">Ningún alumno requiere atención especial. 🎉</p>
              ) : (
                r.atencion.lista.map((a) => (
                  <div key={`${a.alumno_id}-${a.curso_id}`} className="flex items-center gap-3 border-t border-borde py-3">
                    <Avatar nombre={a.nombre_completo} tono={2} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-cuerpo-fuerte text-texto">{a.nombre_completo}</p>
                      <p className="text-etiqueta text-texto-2">{a.curso}</p>
                    </div>
                    <p className={cn('w-[230px] text-pequeno', a.gravedad === 'alta' ? 'text-peligro' : 'text-advertencia')}>{a.motivo}</p>
                    <Link to={`/cursos/${a.curso_id}/alumno/${a.alumno_id}`} className="text-cuerpo-fuerte text-marca-fuerte hover:underline">
                      Ver ficha
                    </Link>
                  </div>
                ))
              )}
            </Card>
            <Card padding="p-6" className="flex flex-col gap-3">
              <h2 className="text-titulo-tarjeta text-texto">Rendimiento por grupo</h2>
              <p className="-mt-1 text-pequeno text-texto-2">Promedio actual · escala 0–10</p>
              {r.rendimiento.map((g) => (
                <div key={g.curso_id} className="flex flex-col gap-2">
                  <div className="flex justify-between text-pequeno">
                    <span className="text-texto">{g.nombre}</span>
                    <span className="font-semibold text-texto">{g.promedio?.toFixed(1) ?? '—'}</span>
                  </div>
                  <ProgressBar valor={(g.promedio ?? 0) * 10} color={g.promedio != null && g.promedio < 6 ? 'bg-peligro' : 'bg-marca'} />
                </div>
              ))}
            </Card>
          </div>

          <Card padding="p-6" className="flex flex-col">
            <CardHeader
              titulo="Próximas evaluaciones"
              accion={
                <Link to="/evaluaciones" className="text-cuerpo-fuerte text-marca-fuerte hover:underline">
                  Ir a Evaluaciones
                </Link>
              }
              className="pb-3"
            />
            {r.proximas_evaluaciones.length === 0 ? (
              <p className="py-6 text-center text-pequeno text-texto-2">No tienes evaluaciones próximas.</p>
            ) : (
              r.proximas_evaluaciones.map((e) => {
                const est =
                  e.estado === 'publicada'
                    ? { t: 'Publicada', c: 'exito' as const }
                    : e.preguntas > 0
                      ? { t: 'Lista para publicar', c: 'exito' as const }
                      : { t: 'Sin preguntas', c: 'advertencia' as const };
                return (
                  <div key={e.actividad_id} className="flex items-center gap-4 border-t border-borde py-3">
                    <span className="w-14 text-cuerpo-fuerte text-texto">{formato.fecha(e.fecha)}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-cuerpo-fuerte text-texto">{e.titulo}</p>
                      <p className="text-etiqueta text-texto-2">
                        {e.curso}
                        {e.duracion_min ? ` · ${e.duracion_min} min` : ''}
                      </p>
                    </div>
                    <Chip estado={est.c}>{est.t}</Chip>
                    <Link to={`/evaluaciones/${e.actividad_id}`} className="text-cuerpo-fuerte text-marca-fuerte hover:underline">
                      Editar
                    </Link>
                  </div>
                );
              })
            )}
          </Card>
        </>
      )}
    </Pagina>
  );
}
