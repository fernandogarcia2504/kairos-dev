import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import type { Actividad, Pregunta } from '@kairos/api';
import { formato } from '@kairos/api';
import { Card, Chip, EncabezadoPagina, EstadoError, Modal, NumeroAnimado, Pagina, ProgressBar, Skeleton, SkeletonCard, Spinner } from '@kairos/ui';
import { api } from '@/shared/api';
import { Portada } from '@/shared/Portada';
import { useMisAvisos } from '@/features/avisos/api';
import { useDetalleCurso, useMisEntregas } from './api';
import { SeccionVideos } from './components/SeccionVideos';
import { AvisosDelMaestro, SalonEnLinea } from './components/SalonEnLinea';
import { SeccionMaterial } from './components/Material';
import { TablaEvaluaciones } from './components/Evaluaciones';
import { ModalEntregarTarea, ModalIniciarExamen, ModalVerEntrega } from './components/Modales';
import { estadoActividad } from './util';

export default function MateriaPage() {
  const { cursoId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const navegar = useNavigate();
  const detalle = useDetalleCurso(cursoId);
  const entregas = useMisEntregas(cursoId);
  const avisos = useMisAvisos();

  const [entregar, setEntregar] = useState<Actividad | null>(null);
  const [examen, setExamen] = useState<Actividad | null>(null);
  const [verEntrega, setVerEntrega] = useState<Actividad | null>(null);
  const [resultado, setResultado] = useState<string | null>(null);

  const actividades = useMemo(() => [...(detalle.data?.actividades ?? [])].sort((a, b) => +new Date(a.fecha_limite) - +new Date(b.fecha_limite)), [detalle.data]);
  const resaltar = params.get('actividad');

  // Desde el dashboard: ?actividad=… abre directamente la acción pendiente
  useEffect(() => {
    if (!resaltar || !detalle.data || !entregas.data) return;
    const a = actividades.find((x) => x._id === resaltar);
    if (!a) return;
    const e = estadoActividad(a, entregas.data);
    if (e.accion === 'entregar') setEntregar(a);
    if (e.accion === 'presentar' || e.accion === 'continuar') setExamen(a);
    params.delete('actividad');
    setParams(params, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resaltar, detalle.data, entregas.data]);

  if (detalle.isPending)
    return (
      <Pagina>
        <Skeleton className="h-7 w-80" />
        <div className="flex overflow-hidden rounded-tarjeta border border-borde bg-superficie shadow-tarjeta">
          <Skeleton className="h-[218px] w-[358px] shrink-0 rounded-none" />
          <div className="flex flex-1 flex-col gap-4 px-7 py-6">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-7 w-72" />
            <Skeleton className="h-5 w-56" />
            <div className="mt-2 grid grid-cols-4 gap-6">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14" />
              ))}
            </div>
          </div>
        </div>
        <div className="flex gap-4">
          <SkeletonCard className="w-[732px] shrink-0" lineas={6} />
          <SkeletonCard className="flex-1" lineas={4} />
        </div>
      </Pagina>
    );
  if (detalle.isError)
    return (
      <Pagina>
        <EncabezadoPagina titulo="Materias" />
        <EstadoError mensaje={(detalle.error as Error).message} onReintentar={detalle.refetch} />
      </Pagina>
    );

  const { curso, material, inscripcion } = detalle.data;
  const r = inscripcion.resumen;
  const videos = material.filter((m) => m.tipo === 'video' && m.cuenta_para_avance);
  const vistos = videos.filter((v) => (inscripcion.avance_material ?? []).some((a) => a.material_id === v._id && a.porcentaje_visto >= 90)).length;
  const asist = inscripcion.asistencias ?? [];
  const presentes = asist.filter((a) => a.estado !== 'falta').length;
  const periodo = typeof curso.periodo_id === 'object' ? curso.periodo_id : undefined;
  const semanas = periodo ? Math.max(0, Math.ceil(formato.diasHasta(periodo.fecha_fin) / 7)) : null;
  const avisosCurso = (avisos.data ?? []).filter((a) => a.destinatarios.alcance === 'curso' && a.destinatarios.ids.includes(cursoId));
  const docente = curso.docente_id;

  const stats = [
    { etiqueta: 'Tareas', valor: `${r.entregas_hechas}/${r.entregas_total}`, barra: r.entregas_total ? (r.entregas_hechas / r.entregas_total) * 100 : 0 },
    { etiqueta: 'Videos vistos', valor: `${vistos}/${videos.length}`, barra: videos.length ? (vistos / videos.length) * 100 : 0 },
    { etiqueta: 'Promedio actual', valor: r.promedio_actual, nota: semanas == null ? '' : semanas === 0 ? 'Cierre esta semana' : `${semanas} ${semanas === 1 ? 'semana' : 'semanas'} para cierre` },
    { etiqueta: 'Asistencia en vivo', valor: r.porcentaje_asistencia != null ? `${r.porcentaje_asistencia}%` : '—', nota: asist.length ? `${presentes} de ${asist.length} sesiones` : 'Sin sesiones registradas' },
  ];

  return (
    <Pagina>
      <h1 className="text-titulo-pagina text-texto">
        <Link to="/materias" className="text-texto-2 transition-colors hover:text-texto">
          Materias /
        </Link>{' '}
        {curso.materia_id.nombre}
      </h1>

      <Card padding="" className="flex w-full overflow-hidden" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <Portada imagen={curso.materia_id.imagen_url} nombre={curso.materia_id.nombre} className="h-[218px] w-[358px] shrink-0" />
        <div className="flex min-w-0 flex-1 flex-col gap-4 px-7 py-6">
          <div className="flex flex-col gap-1.5">
            <p className="text-pequeno text-texto-2">{periodo ? periodo.nombre.split('·')[0].trim() : ''}</p>
            <p className="text-titulo-pagina text-texto">{curso.materia_id.nombre}</p>
            {docente && (
              <div className="flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-full bg-exito-fondo text-chip text-exito">{formato.iniciales(docente.nombre_completo.replace(/^(Mtro|Mtra|Dr|Dra|Lic)\.?\s+/i, ''))}</span>
                <span className="text-cuerpo text-texto">{docente.nombre_completo} ·</span>
                {docente.email ? (
                  <a href={`mailto:${docente.email}?subject=${encodeURIComponent(curso.materia_id.nombre)}`} className="text-cuerpo-fuerte text-marca-fuerte underline">
                    Enviar mensaje
                  </a>
                ) : (
                  <span className="text-cuerpo-fuerte text-texto-2">Sin correo</span>
                )}
              </div>
            )}
          </div>
          <div className="flex w-full gap-6">
            {stats.map((s) => (
              <div key={s.etiqueta} className="flex min-w-0 flex-1 flex-col gap-1.5">
                <p className="text-pequeno text-texto-2">{s.etiqueta}</p>
                <p className="text-kpi text-texto">{typeof s.valor === 'number' ? <NumeroAnimado valor={s.valor} decimales={1} /> : s.valor ?? '—'}</p>
                {s.barra !== undefined ? <ProgressBar valor={s.barra} alto={6} /> : <p className="text-etiqueta text-texto-2">{s.nota}</p>}
              </div>
            ))}
          </div>
        </div>
      </Card>

      <SeccionVideos
        curso={curso}
        material={material}
        inscripcion={inscripcion}
        lado={
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <SalonEnLinea horario={curso.horario} aula={curso.aula_virtual_url} />
            <AvisosDelMaestro avisos={avisosCurso} cargando={avisos.isPending} />
          </div>
        }
      />

      <SeccionMaterial material={material} />

      {entregas.isPending ? (
        <SkeletonCard className="w-[732px]" lineas={5} />
      ) : (
        <TablaEvaluaciones
          curso={curso}
          actividades={actividades}
          entregas={entregas.data ?? []}
          resaltar={resaltar}
          onAccion={(a, accion) => {
            if (accion === 'entregar' || accion === 'reemplazar') setEntregar(a);
            else if (accion === 'presentar') setExamen(a);
            else if (accion === 'continuar') navegar(`/evaluacion/${a._id}`);
            else if (accion === 'ver') setVerEntrega(a);
            else if (accion === 'resultado') setResultado(entregas.data?.find((e) => e.actividad_id._id === a._id)?._id ?? null);
          }}
        />
      )}

      <ModalEntregarTarea cursoId={cursoId} actividad={entregar} onCerrar={() => setEntregar(null)} />
      <ModalIniciarExamen actividad={examen} onCerrar={() => setExamen(null)} />
      <ModalVerEntrega actividad={verEntrega} entrega={entregas.data?.find((e) => e.actividad_id._id === verEntrega?._id)} onCerrar={() => setVerEntrega(null)} />
      <ModalResultado entregaId={resultado} onCerrar={() => setResultado(null)} />
    </Pagina>
  );
}

function ModalResultado({ entregaId, onCerrar }: { entregaId: string | null; onCerrar: () => void }) {
  const q = useQuery({
    queryKey: ['resultado', entregaId],
    enabled: !!entregaId,
    queryFn: () =>
      api.get<{ puntos: number; valor: number; preguntas: Pregunta[]; respuestas: { pregunta_id: string; respuesta: string | null; puntos_obtenidos?: number | null }[] }>(`/entregas/${entregaId}/resultado`),
  });
  return (
    <Modal abierto={!!entregaId} onCerrar={onCerrar} titulo="Resultado del examen" ancho={680}>
      {q.isPending ? (
        <div className="flex justify-center py-10">
          <Spinner size={24} />
        </div>
      ) : q.isError ? (
        <EstadoError mensaje={(q.error as Error).message} />
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-[36px] leading-none font-bold text-texto">
            {((q.data.puntos / q.data.valor) * 10).toFixed(1)}
            <span className="ml-2 text-pequeno font-normal text-texto-2">
              {q.data.puntos} / {q.data.valor} puntos
            </span>
          </p>
          {q.data.preguntas.map((p, i) => {
            const r = q.data.respuestas.find((x) => x.pregunta_id === p._id);
            const ok = p.tipo === 'opcion_multiple' ? r?.respuesta === p.respuesta_correcta : (r?.puntos_obtenidos ?? 0) >= p.puntos;
            return (
              <motion.div key={p._id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="flex flex-col gap-1.5 rounded-[12px] border border-borde p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-cuerpo-fuerte text-texto">
                    {i + 1}. {p.enunciado}
                  </p>
                  <Chip estado={ok ? 'exito' : 'peligro'}>
                    {r?.puntos_obtenidos ?? 0}/{p.puntos}
                  </Chip>
                </div>
                <p className="text-pequeno text-texto-2">Tu respuesta: {r?.respuesta || '—'}</p>
                {p.tipo === 'opcion_multiple' && !ok && <p className="text-pequeno text-exito">Correcta: {p.respuesta_correcta}</p>}
              </motion.div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
