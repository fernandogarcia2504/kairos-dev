import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { motion } from 'motion/react';
import { formato } from '@kairos/api';
import { Alerta, Avatar, Button, Card, Chip, EncabezadoTabla, EstadoError, Pagina, ProgressBar, Skeleton, Textarea, avisar, cn } from '@kairos/ui';
import { nombreNivel } from '@/shared/escolar';
import { useCursoActual } from '../CursoMaestroPage';
import { a10, nombreCorte, useFichaAlumno, useGuardarObservaciones, type FichaDocente } from '../api';
import { diasClase, tonoCalificacion } from '../util';

function Dato({ etiqueta, valor, nota, clase }: { etiqueta: string; valor: ReactNode; nota?: ReactNode; clase?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-etiqueta text-texto-2">{etiqueta}</span>
      <span className={cn('text-[20px] leading-tight font-semibold text-texto', clase)}>{valor}</span>
      {nota && <span className="text-etiqueta text-texto-2">{nota}</span>}
    </div>
  );
}

function Seccion({ titulo, nota, children }: { titulo: string; nota?: ReactNode; children: ReactNode }) {
  return (
    <Card padding="p-0" className="overflow-hidden">
      <div className="flex items-center justify-between px-5 py-4">
        <h2 className="text-titulo-tarjeta text-texto">{titulo}</h2>
        {nota && <span className="text-pequeno text-texto-2">{nota}</span>}
      </div>
      {children}
    </Card>
  );
}

const ultimaConexion = (d?: string) => {
  if (!d) return { valor: '—', nota: 'Sin registro' };
  const n = formato.diasHasta(d);
  return {
    valor: n === 0 ? `Hoy ${formato.hora(d)}` : n === -1 ? `Ayer ${formato.hora(d)}` : formato.fecha(d),
    nota: formato.relativo(d),
  };
};

function Notas({ ficha }: { ficha: FichaDocente }) {
  const guardar = useGuardarObservaciones();
  const [texto, setTexto] = useState(ficha.inscripcion.observaciones);
  useEffect(() => setTexto(ficha.inscripcion.observaciones), [ficha.inscripcion.observaciones]);
  const cambiado = texto !== ficha.inscripcion.observaciones;
  return (
    <Card id="notas" className="flex flex-col gap-3">
      <div>
        <h2 className="text-titulo-tarjeta text-texto">Notas de seguimiento</h2>
        <p className="text-etiqueta text-texto-2">Solo docentes y Control Escolar; el alumno nunca las ve</p>
      </div>
      <Textarea rows={6} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escribe una nota… (acuerdos, contexto, seguimiento)" maxLength={2000} />
      <div className="flex items-center justify-between">
        <span className="text-etiqueta text-texto-2">{texto.length} / 2000</span>
        <Button
          variante="secundario"
          disabled={!cambiado}
          cargando={guardar.isPending}
          onClick={async () => {
            try {
              await guardar.mutateAsync({ id: ficha.inscripcion._id, texto });
              avisar.exito('Nota guardada');
            } catch (e) {
              avisar.error('No se guardó', (e as Error).message);
            }
          }}
        >
          Guardar nota
        </Button>
      </div>
    </Card>
  );
}

/** Figma "Ficha del estudiante" (vista del maestro): solo lo académico de sus cursos. */
export function FichaAlumno() {
  const curso = useCursoActual();
  const navegar = useNavigate();
  const { alumnoId = '' } = useParams();
  const q = useFichaAlumno(curso._id, alumnoId);
  const f = q.data;

  const datos = useMemo(() => {
    if (!f) return null;
    const tareas = f.actividades.filter((a) => a.tipo === 'tarea');
    const examenes = f.actividades.filter((a) => a.tipo === 'examen');
    const vencidas = tareas.filter((a) => new Date(a.fecha_limite) < new Date());
    const entregadas = tareas.filter((a) => a.entrega && ['entregada', 'calificada'].includes(a.entrega.estado));
    const tarde = entregadas.filter((a) => a.entrega?.a_tiempo === false).length;
    const sinEntregar = vencidas.filter((a) => !a.entrega || a.entrega.estado === 'sin_entregar').length;
    const videos = f.material.filter((m) => m.tipo === 'video');
    const completos = videos.filter((m) => m.porcentaje >= 90).length;
    const parcial = [...f.inscripcion.calificaciones].reverse().find((c) => c.calificacion != null);
    const porUnidad = new Map<number, typeof videos>();
    videos.forEach((v) => porUnidad.set(v.unidad ?? 0, [...(porUnidad.get(v.unidad ?? 0) ?? []), v]));
    return {
      tareas,
      examenes,
      entregadas: entregadas.length,
      tarde,
      sinEntregar,
      totalTareas: tareas.length,
      videos,
      completos,
      parcial,
      porUnidad: [...porUnidad.entries()].sort((a, b) => a[0] - b[0]),
    };
  }, [f]);

  if (q.isPending)
    return (
      <Pagina>
        <Skeleton className="h-9 w-[320px]" />
        <Skeleton className="h-[150px] rounded-tarjeta" />
        <div className="grid grid-cols-[minmax(0,1fr)_330px] gap-4">
          <Skeleton className="h-[420px] rounded-tarjeta" />
          <Skeleton className="h-[300px] rounded-tarjeta" />
        </div>
      </Pagina>
    );
  if (q.isError || !f || !datos)
    return (
      <Pagina>
        <EstadoError mensaje="No pudimos cargar la ficha del alumno." onReintentar={() => q.refetch()} />
      </Pagina>
    );

  const r = f.inscripcion.resumen;
  const riesgo = r.riesgo === 'en_riesgo';
  const con = ultimaConexion(f.alumno.acceso?.ultimo_acceso);
  const promMisMaterias = (() => {
    const v = f.cursos.map((c) => c.resumen?.promedio_actual).filter((x): x is number => x != null);
    return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
  })();

  return (
    <Pagina className="gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-titulo-pagina text-marca">{f.alumno.nombre_completo}</h1>
        <Link to={`/cursos/${curso._id}`} className="text-pequeno text-texto-2 hover:text-texto">
          ‹ Grupo {curso.grupo_id.nombre} · {curso.materia_id.nombre}
        </Link>
      </div>

      <Card className="flex items-center gap-6">
        <Avatar nombre={f.alumno.nombre_completo} tamano={88} tono={riesgo ? 2 : 0} />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <Chip estado="exito">{f.alumno.estado === 'estudiante' ? 'Inscrito' : f.alumno.estado}</Chip>
            {f.alumno.academico?.nivel_actual && <Chip>{nombreNivel(f.alumno.academico.nivel_actual)}</Chip>}
            <Chip>Grupo {f.alumno.academico?.grupo_actual_id?.nombre ?? curso.grupo_id.nombre} · en línea</Chip>
            {riesgo && <Chip estado="advertencia">Seguimiento en {curso.materia_id.nombre}</Chip>}
          </div>
          <div className="grid grid-cols-5 gap-5">
            <Dato etiqueta="Matrícula" valor={f.alumno.matricula} nota={`Grupo ${curso.grupo_id.nombre}`} />
            <Dato
              etiqueta="Promedio en tus materias"
              valor={promMisMaterias?.toFixed(1) ?? '—'}
              nota={`${f.cursos.length} ${f.cursos.length === 1 ? 'materia' : 'materias'} contigo`}
              clase={tonoCalificacion(promMisMaterias)}
            />
            <Dato etiqueta="Entregas" valor={`${r.entregas_hechas} de ${r.entregas_total}`} nota="actividades abiertas" />
            <div className="flex flex-col gap-1">
              <Dato etiqueta="Asistencia en vivo" valor={r.porcentaje_asistencia != null ? `${r.porcentaje_asistencia}%` : '—'} />
              {r.porcentaje_asistencia != null && <ProgressBar valor={r.porcentaje_asistencia} alto={5} className="w-[100px]" />}
              <span className="text-etiqueta text-texto-2">
                {f.asistencia.presentes} de {f.asistencia.total} sesiones
              </span>
            </div>
            <Dato etiqueta="Última conexión" valor={con.valor} nota={con.nota} />
          </div>
        </div>
        <div className="flex w-[170px] shrink-0 flex-col gap-2">
          <Button onClick={() => navegar(`/cursos/${curso._id}/calificaciones`)}>Ver calificaciones</Button>
          <Button variante="secundario" onClick={() => document.getElementById('notas')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>
            Nota de seguimiento
          </Button>
        </div>
      </Card>

      {f.cursos.length > 1 && (
        <div className="grid grid-cols-2 gap-4">
          {f.cursos.map((c) => {
            const activo = c.curso_id === curso._id;
            const p = c.resumen?.promedio_actual;
            const rr = c.resumen?.riesgo === 'en_riesgo';
            return (
              <Link
                key={c.curso_id}
                to={`/cursos/${c.curso_id}/alumno/${alumnoId}`}
                className={cn(
                  'flex items-center gap-4 rounded-tarjeta border bg-superficie px-5 py-4 shadow-tarjeta transition-colors',
                  activo ? 'border-marca border-[1.5px]' : 'border-transparent hover:border-borde-fuerte'
                )}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-cuerpo-fuerte text-texto">{c.materia}</p>
                  <p className="text-etiqueta text-texto-2">
                    Grupo {c.grupo} · {diasClase(c.horario as never)}
                  </p>
                </div>
                <span className={cn('text-[20px] font-semibold', tonoCalificacion(p))}>{p?.toFixed(1) ?? '—'}</span>
                <Chip estado={rr ? 'peligro' : 'exito'}>{rr ? 'En riesgo' : 'Regular'}</Chip>
              </Link>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_330px] items-start gap-4">
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-titulo-tarjeta text-texto">Avance en {curso.materia_id.nombre}</h2>
              <span className="text-pequeno text-texto-2">{datos.parcial ? nombreCorte(datos.parcial.corte) : 'Sin calificaciones aún'}</span>
            </div>
            <div className="grid grid-cols-4 gap-5">
              <Dato
                etiqueta="Calificación parcial"
                valor={datos.parcial?.calificacion?.toFixed(1) ?? r.promedio_actual?.toFixed(1) ?? '—'}
                clase={tonoCalificacion(datos.parcial?.calificacion ?? r.promedio_actual)}
                nota="Mínimo aprobatorio 6.0"
              />
              <div className="flex flex-col gap-1">
                <Dato etiqueta="Tareas entregadas" valor={`${datos.entregadas} de ${datos.totalTareas}`} />
                <ProgressBar valor={datos.totalTareas ? (datos.entregadas / datos.totalTareas) * 100 : 0} alto={5} />
                <span className="text-etiqueta text-texto-2">
                  {datos.tarde} tarde · {datos.sinEntregar} sin entregar
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <Dato etiqueta="Videos completados" valor={`${datos.completos} de ${datos.videos.length}`} />
                <ProgressBar valor={datos.videos.length ? (datos.completos / datos.videos.length) * 100 : 0} alto={5} color="bg-[#D29A2E]" />
              </div>
              <div className="flex flex-col gap-1">
                <Dato etiqueta="Asistencia en vivo" valor={`${f.asistencia.presentes} de ${f.asistencia.total}`} />
                <ProgressBar valor={f.asistencia.total ? (f.asistencia.presentes / f.asistencia.total) * 100 : 0} alto={5} />
                {f.asistencia.ultimas.filter((x) => x === 'falta').length > 0 && (
                  <span className="text-etiqueta text-texto-2">
                    Faltó a {f.asistencia.ultimas.filter((x) => x === 'falta').length} de las últimas {f.asistencia.ultimas.length}
                  </span>
                )}
              </div>
            </div>
            {riesgo && (
              <Alerta tipo="advertencia">
                <b>Alerta temprana.</b> Su promedio actual es {r.promedio_actual?.toFixed(1) ?? '—'}
                {r.porcentaje_asistencia != null ? ` con ${r.porcentaje_asistencia}% de asistencia` : ''}
                {datos.sinEntregar ? ` y tiene ${datos.sinEntregar} ${datos.sinEntregar === 1 ? 'tarea' : 'tareas'} sin entregar` : ''}. Registra un plan de apoyo en las notas de seguimiento.
              </Alerta>
            )}
          </Card>

          {datos.videos.length > 0 && (
            <Seccion titulo="Videos" nota="Completado = visto al 90 % o más">
              <EncabezadoTabla>
                <span className="flex-1">Video</span>
                <span className="w-[150px]">Tiempo visto</span>
                <span className="w-[80px]">Visto el</span>
                <span className="w-[100px]">Estado</span>
              </EncabezadoTabla>
              {datos.porUnidad.map(([u, vs]) => (
                <div key={u}>
                  <p className="border-b border-borde bg-sutil/60 px-5 py-1.5 text-encabezado-tabla text-texto-2">
                    {u ? `UNIDAD ${u}${f.unidades.find((x) => x.numero === u)?.titulo ? ` · ${f.unidades.find((x) => x.numero === u)!.titulo.toUpperCase()}` : ''}` : 'SIN UNIDAD'} ·{' '}
                    {vs.filter((v) => v.porcentaje >= 90).length} DE {vs.length}
                  </p>
                  {vs.map((v) => (
                    <div key={v._id} className="flex items-center gap-4 border-b border-borde px-5 py-2.5 last:border-0">
                      <span className="min-w-0 flex-1 truncate text-cuerpo-fuerte text-texto">{v.titulo}</span>
                      <div className="flex w-[150px] flex-col gap-1">
                        <ProgressBar valor={v.porcentaje} alto={5} color={v.porcentaje >= 90 ? 'bg-marca' : 'bg-[#D29A2E]'} />
                        <span className="text-etiqueta text-texto-2">
                          {Math.round(v.porcentaje)} %{v.duracion ? ` de ${v.duracion}` : ''}
                        </span>
                      </div>
                      <span className="w-[80px] text-pequeno text-texto">{v.fecha ? formato.fecha(v.fecha) : '—'}</span>
                      <span className="w-[100px]">
                        <Chip estado={v.porcentaje >= 90 ? 'exito' : v.porcentaje > 0 ? 'advertencia' : 'contorno'}>
                          {v.porcentaje >= 90 ? 'Completado' : v.porcentaje > 0 ? `Visto ${Math.round(v.porcentaje)}%` : 'Sin abrir'}
                        </Chip>
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </Seccion>
          )}

          <Seccion titulo="Tareas" nota={`Ponderación ${curso.ponderacion?.tareas ?? 40} %`}>
            <EncabezadoTabla>
              <span className="flex-1">Tarea</span>
              <span className="w-[70px]">Límite</span>
              <span className="w-[130px]">Entregada</span>
              <span className="w-[60px]">Calif.</span>
              <span className="w-[100px]" />
            </EncabezadoTabla>
            {!datos.tareas.length && <p className="px-5 py-4 text-pequeno text-texto-2">Aún no hay tareas publicadas.</p>}
            {datos.tareas.map((a) => {
              const e = a.entrega;
              const vencida = new Date(a.fecha_limite) < new Date();
              const cal = e?.estado === 'calificada' || e?.estado === 'sin_entregar' ? a10(e.puntos, a.valor_puntos) : null;
              return (
                <div key={a._id} className="flex items-center gap-4 border-b border-borde px-5 py-2.5 last:border-0">
                  <span className="min-w-0 flex-1 truncate text-cuerpo-fuerte text-texto">{a.titulo}</span>
                  <span className="w-[70px] text-pequeno text-texto-2">{formato.fecha(a.fecha_limite)}</span>
                  <span
                    className={cn('w-[130px] text-pequeno', !e || e.estado === 'sin_entregar' ? (vencida ? 'text-peligro' : 'text-texto-2') : e.a_tiempo === false ? 'text-advertencia' : 'text-texto')}
                  >
                    {!e || e.estado === 'sin_entregar'
                      ? vencida
                        ? 'Sin entregar'
                        : 'Abierta'
                      : `${formato.fecha(e.fecha_entrega)} · ${formato.hora(e.fecha_entrega)}${e.a_tiempo === false ? ' · tarde' : ''}`}
                  </span>
                  <span className={cn('w-[60px] text-cuerpo-fuerte', tonoCalificacion(cal))}>{cal?.toFixed(1) ?? '—'}</span>
                  <span className="flex w-[100px] justify-end">
                    {e && e.estado === 'entregada' ? (
                      <Button onClick={() => navegar(`/cursos/${curso._id}/calificar/${a._id}`)}>Calificar</Button>
                    ) : e && e.estado === 'calificada' ? (
                      <Button variante="secundario" onClick={() => navegar(`/cursos/${curso._id}/calificar/${a._id}?ver=todas`)}>
                        Ver entrega
                      </Button>
                    ) : null}
                  </span>
                </div>
              );
            })}
          </Seccion>

          <Seccion titulo="Exámenes" nota={`Ponderación ${curso.ponderacion?.examenes ?? 50} % · plataforma de exámenes`}>
            <EncabezadoTabla>
              <span className="flex-1">Examen</span>
              <span className="w-[120px]">Presentado</span>
              <span className="w-[80px]">Intentos</span>
              <span className="w-[60px]">Calif.</span>
            </EncabezadoTabla>
            {!datos.examenes.length && <p className="px-5 py-4 text-pequeno text-texto-2">Aún no hay exámenes publicados.</p>}
            {datos.examenes.map((a) => {
              const e = a.entrega;
              const cal = e?.puntos != null && e.estado !== 'en_curso' ? a10(e.puntos, a.valor_puntos) : null;
              return (
                <div key={a._id} className="flex items-center gap-4 border-b border-borde px-5 py-2.5 last:border-0">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-cuerpo-fuerte text-texto">{a.titulo}</p>
                    <p className="text-etiqueta text-texto-2">
                      {a.num_preguntas} reactivos
                      {a.duracion_min ? ` · ${a.duracion_min} min` : ''}
                    </p>
                  </div>
                  <span className="w-[120px] text-pequeno text-texto">
                    {e?.fecha_entrega ? `${formato.fecha(e.fecha_entrega)} · ${formato.hora(e.fecha_entrega)}` : e?.estado === 'en_curso' ? 'En curso' : '—'}
                  </span>
                  <span className="w-[80px] text-pequeno text-texto">{e ? `${e.intentos} de ${a.intentos_permitidos ?? 1}` : '—'}</span>
                  <span className={cn('w-[60px] text-cuerpo-fuerte', tonoCalificacion(cal))}>{e?.estado === 'entregada' ? <Chip estado="advertencia">Revisar</Chip> : (cal?.toFixed(1) ?? '—')}</span>
                </div>
              );
            })}
          </Seccion>
        </div>

        <motion.div initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} className="sticky top-6 flex flex-col gap-4">
          <Notas ficha={f} />
          <Card className="flex flex-col gap-2">
            <h2 className="text-titulo-tarjeta text-texto">Calificaciones por parcial</h2>
            {!f.inscripcion.calificaciones.length && <p className="text-pequeno text-texto-2">Aún no hay calificaciones.</p>}
            {f.inscripcion.calificaciones.map((c) => (
              <div key={c.corte} className="flex items-center justify-between border-t border-borde py-2 text-cuerpo">
                <span className="text-texto">{nombreCorte(c.corte)}</span>
                <span className="flex items-center gap-2">
                  <Chip estado={c.estado === 'publicada' ? 'exito' : 'contorno'}>{c.estado === 'publicada' ? 'Publicada' : 'Borrador'}</Chip>
                  <b className={tonoCalificacion(c.calificacion)}>{c.calificacion?.toFixed(1) ?? '—'}</b>
                </span>
              </div>
            ))}
            <p className="text-etiqueta text-texto-2">El historial académico completo lo consulta Control Escolar.</p>
          </Card>
        </motion.div>
      </div>
    </Pagina>
  );
}
