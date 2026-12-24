import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { formato, subirArchivo, nombreDeRef, type Actividad, type Pregunta } from '@kairos/api';
import { Avatar, Button, Card, Chip, EncabezadoPagina, EstadoError, EstadoVacio, Input, Pagina, Segmentado, Skeleton, Textarea, avisar, cn } from '@kairos/ui';
import { api } from '@/shared/api';
import { abrir, useUrlArchivo } from '@/shared/archivos';
import { Migas } from '@/shared/Migas';
import { useEstudiantesCurso } from '@/features/cursos/api';
import { migasCurso, useCursoActual } from '../CursoMaestroPage';
import { useActividad, useCalificarEntrega, useEntrega, useEntregas, type EntregaDetalle } from '../api';
import { IconoArchivo, extension } from './Adjuntos';

type Fila = {
  alumnoId: string;
  nombre: string;
  matricula: string;
  entregaId?: string;
  estado: 'entregada' | 'calificada' | 'sin_entregar' | 'en_curso' | 'pendiente';
  fecha?: string;
  a_tiempo?: boolean;
  puntos?: number | null;
  archivo?: string;
};

const cuando = (d?: string) => (d ? `${formato.diaCorto(d)} ${formato.hora(d)}` : '—');

function Visor({ entrega, actividad }: { entrega: EntregaDetalle; actividad: Actividad }) {
  const [i, setI] = useState(0);
  useEffect(() => setI(0), [entrega._id]);
  const archivo = entrega.archivos[i];
  const ext = archivo ? extension(archivo.nombre) : '';
  // Solo se incrusta lo que vive en la plataforma (s3:); una URL externa nunca se muestra dentro del portal (R6)
  const embebible = !!archivo?.url.startsWith('s3:') && ['pdf', 'jpg', 'jpeg', 'png'].includes(ext);
  const url = useUrlArchivo(archivo && embebible ? archivo.url : undefined);

  if (actividad.tipo === 'examen') return <RespuestasExamen entrega={entrega} actividad={actividad} />;
  if (!archivo) return <EstadoVacio className="py-16" titulo="Sin archivos" descripcion="Esta entrega no tiene archivos adjuntos." />;
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-borde px-4 py-3">
        <IconoArchivo nombre={archivo.nombre} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-cuerpo-fuerte text-texto">{archivo.nombre}</p>
          <p className="truncate text-etiqueta text-texto-2">
            Entregado {cuando(entrega.fecha_entrega).toLowerCase()} {archivo.tamano ? `· ${formato.tamanoArchivo(archivo.tamano)} ` : ''}· {entrega.a_tiempo ? 'a tiempo' : 'tarde'}
          </p>
        </div>
        {entrega.archivos.length > 1 && (
          <div className="flex items-center gap-1 text-pequeno text-texto-2">
            <button
              type="button"
              aria-label="Archivo anterior"
              disabled={i === 0}
              onClick={() => setI(i - 1)}
              className="flex size-7 items-center justify-center rounded-[6px] border border-borde disabled:opacity-40"
            >
              ‹
            </button>
            {i + 1} / {entrega.archivos.length}
            <button
              type="button"
              aria-label="Archivo siguiente"
              disabled={i === entrega.archivos.length - 1}
              onClick={() => setI(i + 1)}
              className="flex size-7 items-center justify-center rounded-[6px] border border-borde disabled:opacity-40"
            >
              ›
            </button>
          </div>
        )}
        <button
          type="button"
          aria-label="Abrir en otra pestaña"
          onClick={() => abrir(archivo.url)}
          className="flex size-8 items-center justify-center rounded-[8px] border border-borde text-texto-2 hover:text-texto"
        >
          ↗
        </button>
        <button
          type="button"
          aria-label="Descargar"
          onClick={() => abrir(archivo.url, { descargar: true, nombre: archivo.nombre })}
          className="flex size-8 items-center justify-center rounded-[8px] border border-borde text-texto-2 hover:text-texto"
        >
          ↓
        </button>
      </div>
      <div className="flex min-h-[460px] flex-1 items-center justify-center bg-pista/60 p-4">
        {!embebible ? (
          <div className="flex flex-col items-center gap-3 text-center">
            <IconoArchivo nombre={archivo.nombre} className="size-14 text-[12px]" />
            <p className="text-cuerpo text-texto-2">Este formato no se puede ver aquí.</p>
            <Button variante="secundario" onClick={() => abrir(archivo.url, { descargar: true, nombre: archivo.nombre })}>
              Descargar archivo
            </Button>
          </div>
        ) : url.isPending ? (
          <Skeleton className="h-[440px] w-full" />
        ) : url.isError ? (
          <EstadoError onReintentar={() => url.refetch()} />
        ) : ext === 'pdf' ? (
          <iframe title={archivo.nombre} src={url.data} className="h-[560px] w-full rounded-[6px] bg-white shadow-tarjeta" />
        ) : (
          <img src={url.data} alt={archivo.nombre} className="max-h-[560px] rounded-[6px] object-contain shadow-tarjeta" />
        )}
      </div>
      <p className="border-t border-borde px-4 py-2.5 text-etiqueta text-texto-2">ⓘ PDF e imágenes se ven aquí; otros formatos se descargan.</p>
    </div>
  );
}

function RespuestasExamen({ entrega, actividad }: { entrega: EntregaDetalle; actividad: Actividad }) {
  const preguntas = actividad.preguntas ?? [];
  return (
    <div className="flex max-h-[640px] flex-col gap-3 overflow-y-auto p-4">
      {preguntas.map((p, n) => {
        const r = entrega.respuestas.find((x) => x.pregunta_id === p._id);
        const correcta = p.tipo === 'opcion_multiple' && r?.respuesta === p.respuesta_correcta;
        return (
          <div key={p._id} className="rounded-control border border-borde p-3.5">
            <div className="mb-1.5 flex items-center gap-2">
              <span className="text-cuerpo-fuerte text-texto">Pregunta {n + 1}</span>
              <Chip>{p.tipo === 'opcion_multiple' ? 'Opción múltiple' : p.tipo === 'abierta' ? 'Respuesta abierta' : 'Archivo'}</Chip>
              <span className="ml-auto text-etiqueta text-texto-2">
                {r?.puntos_obtenidos ?? '—'} / {p.puntos} pts
              </span>
            </div>
            <p className="mb-2 text-cuerpo text-texto">{p.enunciado}</p>
            {!r?.respuesta ? (
              <p className="text-pequeno text-peligro">Sin respuesta</p>
            ) : p.tipo === 'archivo' ? (
              <Button variante="secundario" tamano="sm" onClick={() => abrir(r.respuesta!)}>
                Abrir {nombreDeRef(r.respuesta)}
              </Button>
            ) : (
              <p
                className={cn(
                  'rounded-[8px] px-3 py-2 text-cuerpo whitespace-pre-wrap',
                  p.tipo === 'opcion_multiple' ? (correcta ? 'bg-exito-fondo text-exito' : 'bg-peligro-fondo text-peligro') : 'bg-sutil text-texto'
                )}
              >
                {r.respuesta}
              </p>
            )}
            {p.tipo === 'opcion_multiple' && !correcta && <p className="mt-1.5 text-etiqueta text-texto-2">Correcta: {p.respuesta_correcta}</p>}
          </div>
        );
      })}
    </div>
  );
}

function PanelCalificar({ entrega, actividad, onGuardado }: { entrega: EntregaDetalle; actividad: Actividad; onGuardado: (siguiente: boolean) => void }) {
  const calificar = useCalificarEntrega();
  const esExamen = actividad.tipo === 'examen';
  const [puntos, setPuntos] = useState('');
  const [rubrica, setRubrica] = useState<{ criterio: string; puntos: string; maximo: string }[]>([]);
  const [porPregunta, setPorPregunta] = useState<Record<string, string>>({});
  const [comentarios, setComentarios] = useState('');
  const [corregido, setCorregido] = useState<{
    nombre: string;
    url?: string;
    progreso?: number;
  } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setPuntos(entrega.puntos != null ? String(entrega.puntos) : '');
    setRubrica(
      (entrega.rubrica ?? []).map((r) => ({
        criterio: r.criterio,
        puntos: String(r.puntos),
        maximo: String(r.maximo),
      }))
    );
    setPorPregunta(Object.fromEntries(entrega.respuestas.map((r) => [r.pregunta_id, r.puntos_obtenidos != null ? String(r.puntos_obtenidos) : ''])));
    setComentarios(entrega.comentarios ?? '');
    setCorregido(
      entrega.archivo_corregido_url
        ? {
            nombre: nombreDeRef(entrega.archivo_corregido_url),
            url: entrega.archivo_corregido_url,
          }
        : null
    );
    setError('');
  }, [entrega]);

  // Con rúbrica, la calificación es la suma de los criterios
  useEffect(() => {
    if (rubrica.length && rubrica.every((r) => r.puntos !== '')) setPuntos(String(rubrica.reduce((s, r) => s + Number(r.puntos || 0), 0)));
  }, [rubrica]);

  const abiertas: Pregunta[] = (actividad.preguntas ?? []).filter((p) => p.tipo !== 'opcion_multiple');
  const totalExamen = (actividad.preguntas ?? []).reduce((s, p) => s + (Number(porPregunta[p._id]) || 0), 0);

  async function adjuntar(f?: File) {
    if (!f) return;
    setCorregido({ nombre: f.name, progreso: 0 });
    try {
      const url = await subirArchivo(api, f, {
        proposito: 'corregido',
        ref: entrega._id,
        onProgreso: (p) => setCorregido({ nombre: f.name, progreso: p }),
      });
      setCorregido({ nombre: f.name, url });
    } catch (e) {
      setCorregido(null);
      avisar.error('No se pudo subir el archivo', (e as Error).message);
    }
  }

  async function guardar(siguiente: boolean) {
    setError('');
    const datos: Parameters<typeof calificar.mutateAsync>[0]['datos'] = {
      comentarios,
    };
    if (esExamen) {
      const faltan = abiertas.filter((p) => porPregunta[p._id] === '' || porPregunta[p._id] == null);
      if (faltan.length) return setError(`Califica ${faltan.length === 1 ? 'la pregunta abierta' : `las ${faltan.length} preguntas abiertas`}`);
      for (const p of abiertas) if (Number(porPregunta[p._id]) > p.puntos) return setError(`Máximo ${p.puntos} pts en "${p.enunciado.slice(0, 30)}…"`);
      datos.respuestas = abiertas.map((p) => ({
        pregunta_id: p._id,
        puntos_obtenidos: Number(porPregunta[p._id]),
      }));
    } else {
      const n = Number(puntos);
      if (puntos === '' || isNaN(n) || n < 0) return setError('Escribe la calificación');
      if (n > actividad.valor_puntos) return setError(`El máximo es ${actividad.valor_puntos} puntos`);
      datos.puntos = n;
      if (rubrica.length)
        datos.rubrica = rubrica
          .filter((r) => r.criterio.trim())
          .map((r) => ({
            criterio: r.criterio.trim(),
            puntos: Number(r.puntos) || 0,
            maximo: Number(r.maximo) || 0,
          }));
    }
    if (corregido?.url && corregido.url !== entrega.archivo_corregido_url) datos.archivo_corregido_url = corregido.url;
    try {
      await calificar.mutateAsync({ id: entrega._id, datos });
      avisar.exito(`Calificación guardada · ${entrega.alumno_id.nombre_completo.split(' ')[0]}`);
      onGuardado(siguiente);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="flex flex-col gap-4 p-5">
      <div className="flex items-center gap-3 border-b border-borde pb-4">
        <Avatar nombre={entrega.alumno_id.nombre_completo} tamano={34} />
        <div className="min-w-0">
          <p className="truncate text-cuerpo-fuerte text-texto">{entrega.alumno_id.nombre_completo}</p>
          <p className="text-etiqueta text-texto-2">
            {entrega.alumno_id.matricula} · {entrega.a_tiempo === false ? 'Entregó tarde' : 'Entregó a tiempo'}
          </p>
        </div>
      </div>

      {esExamen ? (
        <div className="flex flex-col gap-2.5">
          <p className="text-cuerpo-fuerte text-texto">Preguntas por calificar</p>
          {!abiertas.length && <p className="text-pequeno text-texto-2">Todas las preguntas se califican solas.</p>}
          {abiertas.map((p) => (
            <label key={p._id} className="flex items-center gap-3 rounded-[8px] bg-sutil px-3 py-2">
              <span className="min-w-0 flex-1 truncate text-pequeno text-texto">{p.enunciado}</span>
              <Input
                type="number"
                min={0}
                max={p.puntos}
                step={0.5}
                value={porPregunta[p._id] ?? ''}
                onChange={(e) => setPorPregunta((x) => ({ ...x, [p._id]: e.target.value }))}
                className="h-8 w-16 px-2 text-center"
              />
              <span className="text-etiqueta text-texto-2">/ {p.puntos}</span>
            </label>
          ))}
          <p className="text-pequeno text-texto-2">
            Total: <b className="text-texto">{totalExamen}</b> / {actividad.valor_puntos} puntos
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <p className="text-cuerpo-fuerte text-texto">Calificación</p>
            <div className="flex items-center gap-3">
              <Input
                aria-label="Puntos"
                type="number"
                min={0}
                max={actividad.valor_puntos}
                step={0.5}
                value={puntos}
                onChange={(e) => setPuntos(e.target.value)}
                className="h-12 w-[96px] text-[20px] font-semibold"
                disabled={rubrica.length > 0}
              />
              <span className="text-cuerpo text-texto-2">/ {actividad.valor_puntos} puntos</span>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <p className="text-cuerpo-fuerte text-texto">Rúbrica</p>
              <button type="button" onClick={() => setRubrica((r) => [...r, { criterio: '', puntos: '', maximo: '' }])} className="text-pequeno font-semibold text-marca-fuerte hover:underline">
                + Criterio
              </button>
            </div>
            {!rubrica.length && <p className="text-etiqueta text-texto-2">Opcional. Si agregas criterios, la calificación es su suma.</p>}
            <AnimatePresence initial={false}>
              {rubrica.map((r, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="flex items-center gap-2 rounded-[8px] bg-sutil px-2.5 py-1.5"
                >
                  <input
                    aria-label="Criterio"
                    value={r.criterio}
                    placeholder="Procedimiento"
                    onChange={(e) => setRubrica((x) => x.map((y, j) => (j === i ? { ...y, criterio: e.target.value } : y)))}
                    className="min-w-0 flex-1 bg-transparent text-pequeno text-texto outline-none"
                  />
                  <input
                    aria-label="Puntos"
                    type="number"
                    min={0}
                    value={r.puntos}
                    onChange={(e) => setRubrica((x) => x.map((y, j) => (j === i ? { ...y, puntos: e.target.value } : y)))}
                    className="w-9 rounded-[6px] bg-superficie px-1 text-center text-pequeno font-semibold text-exito outline-none"
                  />
                  <span className="text-etiqueta text-texto-2">/</span>
                  <input
                    aria-label="Máximo"
                    type="number"
                    min={0}
                    value={r.maximo}
                    onChange={(e) => setRubrica((x) => x.map((y, j) => (j === i ? { ...y, maximo: e.target.value } : y)))}
                    className="w-9 rounded-[6px] bg-superficie px-1 text-center text-pequeno outline-none"
                  />
                  <button type="button" aria-label="Quitar criterio" onClick={() => setRubrica((x) => x.filter((_, j) => j !== i))} className="text-etiqueta text-texto-2 hover:text-peligro">
                    ✕
                  </button>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </>
      )}

      <div className="flex flex-col gap-2">
        <p className="text-cuerpo-fuerte text-texto">Comentarios para el alumno</p>
        <Textarea rows={3} value={comentarios} onChange={(e) => setComentarios(e.target.value)} placeholder="Qué hizo bien y qué puede mejorar" />
      </div>
      {!esExamen && (
        <label className="flex cursor-pointer items-center gap-2 text-cuerpo-fuerte text-marca-fuerte">
          <span aria-hidden>⤒</span>
          {corregido ? (
            <span className="truncate">{corregido.progreso !== undefined ? `Subiendo ${corregido.nombre} · ${corregido.progreso}%` : `Corregido: ${corregido.nombre}`}</span>
          ) : (
            'Adjuntar archivo corregido'
          )}
          <input type="file" hidden accept=".pdf,.docx,.jpg,.jpeg,.png" onChange={(e) => (adjuntar(e.target.files?.[0]), (e.target.value = ''))} />
        </label>
      )}
      <AnimatePresence>
        {error && (
          <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-pequeno text-peligro">
            {error}
          </motion.p>
        )}
      </AnimatePresence>
      <div className="flex flex-col gap-2">
        <Button ancho onClick={() => guardar(true)} cargando={calificar.isPending} disabled={corregido?.progreso !== undefined}>
          Guardar y siguiente →
        </Button>
        <Button ancho variante="secundario" onClick={() => guardar(false)} disabled={calificar.isPending || corregido?.progreso !== undefined}>
          Guardar
        </Button>
      </div>
    </div>
  );
}

/** Figma "Calificar entrega": lista de entregas · documento · calificación. */
export function CalificarPage() {
  const curso = useCursoActual();
  const { actividadId = '' } = useParams();
  const [params] = useSearchParams();
  const actividad = useActividad(actividadId);
  const entregas = useEntregas(actividadId);
  const estudiantes = useEstudiantesCurso(curso._id);
  const [vista, setVista] = useState<'por_calificar' | 'todas'>(params.get('ver') === 'todas' ? 'todas' : 'por_calificar');
  const [sel, setSel] = useState<string>();

  const filas = useMemo<Fila[]>(() => {
    const porAlumno = new Map<string, NonNullable<typeof entregas.data>[number]>();
    for (const e of entregas.data ?? []) {
      const prev = porAlumno.get(e.alumno_id._id);
      if (!prev || e.intento > prev.intento) porAlumno.set(e.alumno_id._id, e);
    }
    const lista: Fila[] = (estudiantes.data ?? []).map((s) => {
      const e = porAlumno.get(s.alumno_id._id);
      return {
        alumnoId: s.alumno_id._id,
        nombre: s.alumno_id.nombre_completo,
        matricula: s.alumno_id.matricula ?? '',
        entregaId: e?._id,
        estado: e?.estado ?? 'pendiente',
        fecha: e?.fecha_entrega,
        a_tiempo: e?.a_tiempo,
        puntos: e?.puntos,
        archivo: e?.archivos?.[0]?.nombre,
      };
    });
    const orden = {
      entregada: 0,
      calificada: 1,
      en_curso: 2,
      sin_entregar: 3,
      pendiente: 4,
    };
    return lista.sort((a, b) => orden[a.estado] - orden[b.estado] || +new Date(a.fecha ?? 0) - +new Date(b.fecha ?? 0));
  }, [entregas.data, estudiantes.data]);

  const visibles = vista === 'por_calificar' ? filas.filter((f) => f.estado === 'entregada') : filas;
  const entregadas = filas.filter((f) => f.estado === 'entregada' || f.estado === 'calificada').length;

  useEffect(() => {
    if (!sel && visibles.length) setSel(visibles.find((f) => f.entregaId)?.entregaId);
  }, [visibles, sel]);

  const detalle = useEntrega(sel);
  const cargando = actividad.isPending || entregas.isPending || estudiantes.isPending;

  function siguiente() {
    const pendientes = filas.filter((f) => f.estado === 'entregada' && f.entregaId !== sel);
    if (pendientes.length) setSel(pendientes[0].entregaId);
    else {
      avisar.exito('¡Listo! No quedan entregas por calificar');
      setVista('todas');
    }
  }

  const a = actividad.data;
  return (
    <Pagina className="gap-5">
      <EncabezadoPagina
        migas={
          <Migas
            items={migasCurso(curso, [
              {
                texto: a?.tipo === 'examen' ? 'Evaluaciones' : 'Tareas',
                to: `/cursos/${curso._id}/${a?.tipo === 'examen' ? 'evaluaciones' : 'tareas'}`,
              },
            ])}
          />
        }
        titulo={a?.titulo ?? 'Calificar'}
      />
      {cargando ? (
        <div className="grid grid-cols-[272px_minmax(0,1fr)_300px] gap-4">
          <Skeleton className="h-[480px] rounded-tarjeta" />
          <Skeleton className="h-[560px] rounded-tarjeta" />
          <Skeleton className="h-[480px] rounded-tarjeta" />
        </div>
      ) : actividad.isError || entregas.isError || !a ? (
        <EstadoError onReintentar={() => (actividad.refetch(), entregas.refetch())} />
      ) : (
        <div className="grid grid-cols-[272px_minmax(0,1fr)_300px] items-start gap-4">
          <Card padding="p-0" className="overflow-hidden">
            <div className="flex flex-col gap-3 px-4 pt-4 pb-3">
              <div className="flex items-center justify-between">
                <h2 className="text-titulo-tarjeta text-texto">Entregas</h2>
                <span className="text-pequeno font-semibold text-texto-2">
                  {entregadas} / {filas.length}
                </span>
              </div>
              <Segmentado
                id="vista-entregas"
                tamano="sm"
                opciones={[
                  { valor: 'por_calificar', texto: 'Por calificar' },
                  { valor: 'todas', texto: 'Todas' },
                ]}
                valor={vista}
                onCambio={setVista}
              />
            </div>
            <div className="max-h-[620px] overflow-y-auto">
              {!visibles.length && <p className="px-4 py-8 text-center text-pequeno text-texto-2">No hay entregas pendientes.</p>}
              {visibles.map((f) => {
                const activo = f.entregaId && f.entregaId === sel;
                return (
                  <button
                    key={f.alumnoId}
                    type="button"
                    disabled={!f.entregaId || f.estado === 'en_curso'}
                    onClick={() => setSel(f.entregaId)}
                    className={cn(
                      'relative flex w-full items-center gap-3 border-t border-borde px-4 py-2.5 text-left transition-colors disabled:cursor-default',
                      activo ? 'bg-exito-fondo' : 'enabled:hover:bg-sutil'
                    )}
                  >
                    {activo && <motion.span layoutId="entrega-activa" className="absolute inset-y-0 left-0 w-[3px] bg-marca" />}
                    <Avatar nombre={f.nombre} tamano={28} tono={f.estado === 'pendiente' || f.estado === 'sin_entregar' ? 2 : 0} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-pequeno font-semibold text-texto">{f.nombre}</p>
                      <p className="truncate text-etiqueta text-texto-2">{f.fecha ? `${cuando(f.fecha)}${f.archivo ? ` · ${extension(f.archivo).toUpperCase()}` : ''}` : '—'}</p>
                    </div>
                    {f.estado === 'calificada' ? (
                      <Chip estado="exito">{f.puntos ?? '—'}</Chip>
                    ) : f.estado === 'sin_entregar' || f.estado === 'pendiente' ? (
                      <Chip estado="peligro">Sin entregar</Chip>
                    ) : f.estado === 'en_curso' ? (
                      <Chip estado="info">En curso</Chip>
                    ) : f.a_tiempo === false ? (
                      <Chip estado="advertencia">Tarde</Chip>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </Card>

          <Card padding="p-0" className="min-h-[520px] overflow-hidden">
            {!sel ? (
              <EstadoVacio
                className="py-24"
                titulo={entregadas ? 'Elige una entrega' : 'Aún no hay entregas'}
                descripcion={entregadas ? 'Selecciona un alumno de la lista.' : 'Cuando los alumnos entreguen aparecerán aquí.'}
              />
            ) : detalle.isPending ? (
              <Skeleton className="m-4 h-[480px]" />
            ) : detalle.isError || !detalle.data ? (
              <EstadoError onReintentar={() => detalle.refetch()} />
            ) : (
              <AnimatePresence mode="wait">
                <motion.div key={detalle.data._id} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.18 }} className="h-full">
                  <Visor entrega={detalle.data} actividad={a} />
                </motion.div>
              </AnimatePresence>
            )}
          </Card>

          <Card padding="p-0">
            {sel && detalle.data ? (
              <PanelCalificar entrega={detalle.data} actividad={a} onGuardado={(sig) => sig && siguiente()} />
            ) : (
              <p className="px-5 py-10 text-center text-pequeno text-texto-2">La calificación aparece al elegir una entrega.</p>
            )}
          </Card>
        </div>
      )}
    </Pagina>
  );
}
