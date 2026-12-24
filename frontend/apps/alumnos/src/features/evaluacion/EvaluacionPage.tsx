import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import type { Pregunta } from '@kairos/api';
import { ApiError } from '@kairos/api';
import { Alerta, Button, CargandoPantalla, EstadoError, Logo, Modal, ProgressBar, Textarea, ZonaArchivo, avisar, cn, ease } from '@kairos/ui';
import { api } from '@/shared/api';
import { useSubida, useUrlArchivo } from '@/shared/archivos';

interface Intento {
  entrega_id: string;
  fecha_inicio: string;
  duracion_min: number;
  permitir_regresar: boolean;
  fecha_limite: string;
  titulo: string;
  materia?: string;
  curso_id: string;
  preguntas: Pregunta[];
}

const LETRAS = 'ABCDEFGHIJ';
const clave = (id: string) => `kairos-examen-${id}`;
const leer = (id: string): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(clave(id)) || '{}');
  } catch {
    return {};
  }
};
const guardar = (id: string, r: Record<string, string>) => {
  try {
    localStorage.setItem(clave(id), JSON.stringify(r));
  } catch {
    /* almacenamiento no disponible: las respuestas siguen en memoria */
  }
};

const dosDigitos = (n: number) => String(Math.max(0, Math.floor(n))).padStart(2, '0');
const reloj = (seg: number) => `${dosDigitos(seg / 3600)}:${dosDigitos((seg % 3600) / 60)}:${dosDigitos(seg % 60)}`;

/** Figma "Estudiante · Evaluación en curso": panel oscuro con tiempo y mapa de preguntas + pregunta actual. */
export default function EvaluacionPage() {
  const { entregaId: actividadId = '' } = useParams();
  const navegar = useNavigate();
  const qc = useQueryClient();

  const iniciar = useMutation({ mutationFn: () => api.post<Intento>(`/actividades/${actividadId}/intentos`) });
  const enviar = useMutation({
    mutationFn: ({ entregaId, respuestas }: { entregaId: string; respuestas: { pregunta_id: string; respuesta: string | null }[] }) =>
      api.post<{ estado: string; a_tiempo: boolean }>(`/entregas/${entregaId}/enviar`, { respuestas }),
  });

  const [intento, setIntento] = useState<Intento | null>(null);
  const [respuestas, setRespuestas] = useState<Record<string, string>>({});
  const [actual, setActual] = useState(0);
  const [direccion, setDireccion] = useState(1);
  const [confirmar, setConfirmar] = useState(false);
  const [restante, setRestante] = useState<number | null>(null);
  const [enviado, setEnviado] = useState<{ estado: string; a_tiempo: boolean } | null>(null);
  const enviando = useRef(false);

  // Inicia (o retoma) el intento una sola vez (StrictMode monta dos veces en desarrollo)
  const iniciado = useRef(false);
  useEffect(() => {
    if (iniciado.current) return;
    iniciado.current = true;
    iniciar.mutate(undefined, {
      onSuccess: (r) => {
        setIntento(r);
        setRespuestas(leer(r.entrega_id));
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actividadId]);

  const finTiempo = useMemo(() => {
    if (!intento) return 0;
    return Math.min(+new Date(intento.fecha_inicio) + intento.duracion_min * 60_000, +new Date(intento.fecha_limite));
  }, [intento]);

  const mandar = useCallback(
    async (automatico = false) => {
      if (!intento || enviando.current) return;
      enviando.current = true;
      setConfirmar(false);
      try {
        const r = await enviar.mutateAsync({
          entregaId: intento.entrega_id,
          respuestas: intento.preguntas.map((p) => ({ pregunta_id: p._id, respuesta: respuestas[p._id] ?? null })),
        });
        try {
          localStorage.removeItem(clave(intento.entrega_id));
        } catch {
          /* nada */
        }
        qc.invalidateQueries({ queryKey: ['curso', intento.curso_id] });
        qc.invalidateQueries({ queryKey: ['mis-actividades'] });
        setEnviado(r);
        if (!r.a_tiempo) avisar.error('Examen fuera de tiempo', 'Se recibió después del límite y se calificó con 0. Si hubo un problema, habla con tu docente.');
        else if (automatico) avisar.info('Se acabó el tiempo', 'Tu examen se envió automáticamente.');
      } catch (e) {
        enviando.current = false;
        avisar.error('No se pudo enviar el examen', (e as Error).message);
      }
    },
    [intento, respuestas, enviar, qc]
  );

  // Cronómetro; al llegar a cero se envía solo
  useEffect(() => {
    if (!intento || enviado) return;
    const tic = () => {
      const s = Math.round((finTiempo - Date.now()) / 1000);
      setRestante(s);
      if (s <= 0) mandar(true);
    };
    tic();
    const t = setInterval(tic, 1000);
    return () => clearInterval(t);
  }, [intento, finTiempo, enviado, mandar]);

  // Aviso si intenta salir con el examen abierto
  useEffect(() => {
    if (!intento || enviado) return;
    const antes = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', antes);
    return () => window.removeEventListener('beforeunload', antes);
  }, [intento, enviado]);

  const responder = (id: string, valor: string) =>
    setRespuestas((r) => {
      const n = { ...r, [id]: valor };
      if (intento) guardar(intento.entrega_id, n);
      return n;
    });

  if (iniciar.isError) {
    const e = iniciar.error as ApiError;
    return (
      <div className="flex min-h-screen items-center justify-center bg-pagina p-6">
        <div className="flex max-w-md flex-col items-center gap-4">
          <EstadoError mensaje={e.message} />
          <Button variante="secundario" onClick={() => navegar(-1)}>
            Volver
          </Button>
        </div>
      </div>
    );
  }
  if (!intento) return <CargandoPantalla />;
  if (enviado) return <ExamenEnviado intento={intento} estado={enviado.estado} />;

  const total = intento.preguntas.length;
  const p = intento.preguntas[actual];
  const respondidas = intento.preguntas.filter((x) => (respuestas[x._id] ?? '').trim()).length;
  const sinResponder = total - respondidas;
  const duracionSeg = intento.duracion_min * 60;
  const ir = (i: number) => {
    if (i < actual && !intento.permitir_regresar) return;
    setDireccion(i > actual ? 1 : -1);
    setActual(i);
  };
  const poco = restante !== null && restante <= 300;

  return (
    <div className="flex min-h-screen bg-pagina" style={{ ['--ancho-sidebar' as string]: '374px' }}>
      {/* Panel del examen */}
      <aside className="sticky top-0 flex h-screen w-[374px] shrink-0 flex-col gap-8 overflow-y-auto bg-sidebar px-5 pt-10 pb-8">
        <div className="flex items-center gap-4">
          <Logo tamano={52} />
          <div className="flex flex-col gap-0.5">
            <p className="text-pequeno text-sobre-oscuro-tenue">{intento.materia}</p>
            <p className="text-subtitulo text-sobre-oscuro">{intento.titulo}</p>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 rounded-tarjeta bg-sidebar-activo p-[18px]">
          <p className="text-pequeno text-sobre-oscuro-tenue">Tiempo restante</p>
          <motion.p
            animate={poco ? { color: ['#F3F4F2', '#F7B4A7', '#F3F4F2'] } : { color: '#F3F4F2' }}
            transition={poco ? { duration: 1.2, repeat: Infinity } : undefined}
            className="text-[36px] leading-[1.2] font-bold tabular-nums"
          >
            {reloj(restante ?? duracionSeg)}
          </motion.p>
          <ProgressBar valor={((restante ?? duracionSeg) / duracionSeg) * 100} alto={6} className="!bg-sidebar" color={poco ? 'bg-peligro' : 'bg-marca'} />
          <p className="text-etiqueta text-sobre-oscuro-tenue">Se enviará solo al acabar el tiempo</p>
        </div>

        <div className="flex flex-col gap-3.5">
          <p className="text-subtitulo text-sobre-oscuro">Preguntas</p>
          <div className="grid grid-cols-5 gap-2">
            {intento.preguntas.map((x, i) => {
              const hecha = !!(respuestas[x._id] ?? '').trim();
              const esActual = i === actual;
              return (
                <motion.button
                  key={x._id}
                  type="button"
                  layout
                  whileTap={{ scale: 0.95 }}
                  disabled={i < actual && !intento.permitir_regresar}
                  onClick={() => ir(i)}
                  aria-label={`Pregunta ${i + 1}${hecha ? ', respondida' : ''}`}
                  aria-current={esActual}
                  className={cn(
                    'flex h-11 items-center justify-center rounded-control text-subtitulo transition-colors disabled:opacity-40',
                    esActual ? 'border-[3px] border-marca bg-superficie text-texto' : hecha ? 'bg-marca-fuerte text-white' : 'border border-sobre-oscuro-tenue text-sobre-oscuro hover:border-sobre-oscuro'
                  )}
                >
                  {i + 1}
                </motion.button>
              );
            })}
          </div>
          <div className="flex flex-col gap-2">
            <span className="flex items-center gap-2 text-pequeno text-sobre-oscuro">
              <span className="size-3.5 rounded-[4px] bg-marca-fuerte" />
              Respondida
            </span>
            <span className="flex items-center gap-2 text-pequeno text-sobre-oscuro">
              <span className="size-3.5 rounded-[4px] border border-sobre-oscuro-tenue" />
              Sin responder
            </span>
          </div>
        </div>
      </aside>

      {/* Contenido */}
      <main className="flex min-w-0 flex-1 flex-col gap-6 px-4 pt-10 pb-12">
        <h1 className="text-titulo-pagina text-texto">Evaluación en curso</h1>
        <ProgressBar valor={(respondidas / total) * 100} alto={6} />

        <div className="relative">
          <AnimatePresence mode="wait" custom={direccion} initial={false}>
            <motion.section
              key={p._id}
              custom={direccion}
              initial={{ opacity: 0, x: direccion * 40 }}
              animate={{ opacity: 1, x: 0, transition: { duration: 0.28, ease } }}
              exit={{ opacity: 0, x: direccion * -40, transition: { duration: 0.16 } }}
              className="flex w-full flex-col gap-6 rounded-tarjeta border border-borde bg-superficie px-10 py-8 shadow-tarjeta"
            >
              <div className="flex w-full items-start gap-8">
                <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                  <p className="text-chip text-marca-fuerte">
                    PREGUNTA {actual + 1} DE {total}
                  </p>
                  <p className="text-[22px] leading-[1.3] font-semibold text-texto">{p.enunciado}</p>
                  <p className="text-pequeno text-texto-2">
                    {p.tipo === 'opcion_multiple' ? 'Selecciona la respuesta correcta' : p.tipo === 'abierta' ? 'Escribe tu respuesta' : 'Sube una foto o PDF con tu procedimiento'}
                    {` · ${p.puntos} ${p.puntos === 1 ? 'punto' : 'puntos'}`}
                  </p>
                </div>
                {p.imagen_url && <ImagenPregunta refImagen={p.imagen_url} />}
              </div>

              {p.tipo === 'opcion_multiple' && (
                <div className="flex w-full flex-col gap-3" role="radiogroup">
                  {(p.opciones ?? []).map((o, i) => {
                    const elegida = respuestas[p._id] === o;
                    return (
                      <motion.button
                        key={o}
                        type="button"
                        role="radio"
                        aria-checked={elegida}
                        whileTap={{ scale: 0.995 }}
                        onClick={() => responder(p._id, o)}
                        className={cn(
                          'flex w-full items-center gap-4 rounded-[12px] px-[18px] py-3.5 text-left transition-colors duration-150',
                          elegida ? 'border-2 border-marca bg-exito-fondo' : 'border border-borde bg-superficie hover:border-borde-fuerte hover:bg-sutil'
                        )}
                      >
                        <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-control text-subtitulo transition-colors', elegida ? 'bg-marca-fuerte text-white' : 'bg-neutro-fondo text-texto')}>
                          {LETRAS[i]}
                        </span>
                        <span className="min-w-0 flex-1 text-subtitulo text-texto">{o}</span>
                        <AnimatePresence>
                          {elegida && (
                            <motion.span initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="text-cuerpo-fuerte text-exito">
                              Tu respuesta
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </motion.button>
                    );
                  })}
                </div>
              )}

              {p.tipo === 'abierta' && (
                <Textarea className="min-h-48" placeholder="El alumno escribe su respuesta aquí" value={respuestas[p._id] ?? ''} onChange={(e) => responder(p._id, e.target.value)} />
              )}

              {p.tipo === 'archivo' && <RespuestaArchivo actividadId={actividadId} valor={respuestas[p._id]} onListo={(ref) => responder(p._id, ref)} />}
            </motion.section>
          </AnimatePresence>
        </div>

        <div className="flex w-full items-center justify-between">
          <Button variante="secundario" className="h-12" disabled={actual === 0 || !intento.permitir_regresar} onClick={() => ir(actual - 1)}>
            Anterior
          </Button>
          <p className="text-pequeno text-texto-2">
            {intento.permitir_regresar ? 'Puedes cambiar tus respuestas hasta enviar el examen' : 'En este examen no puedes regresar a preguntas anteriores'}
          </p>
          {actual < total - 1 ? (
            <Button className="h-12" onClick={() => ir(actual + 1)}>
              Siguiente pregunta
            </Button>
          ) : (
            <Button className="h-12" onClick={() => setConfirmar(true)} cargando={enviar.isPending}>
              Enviar examen
            </Button>
          )}
        </div>
      </main>

      <Modal
        abierto={confirmar}
        onCerrar={() => setConfirmar(false)}
        titulo="¿Enviar examen?"
        descripcion="Después de enviarlo ya no podrás cambiar tus respuestas."
        ancho={480}
        pie={
          <>
            <Button variante="secundario" onClick={() => setConfirmar(false)}>
              Seguir revisando
            </Button>
            <Button onClick={() => mandar()} cargando={enviar.isPending}>
              Enviar ahora
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-[12px] bg-exito-fondo p-4">
              <p className="text-etiqueta text-exito">Respondidas</p>
              <p className="text-kpi text-texto">{respondidas}</p>
            </div>
            <div className={cn('rounded-[12px] p-4', sinResponder ? 'bg-advertencia-fondo' : 'bg-neutro-fondo')}>
              <p className={cn('text-etiqueta', sinResponder ? 'text-advertencia' : 'text-neutro')}>Sin responder</p>
              <p className="text-kpi text-texto">{sinResponder}</p>
            </div>
          </div>
          {sinResponder > 0 && <Alerta tipo="advertencia">Las preguntas sin responder cuentan como 0.</Alerta>}
        </div>
      </Modal>
    </div>
  );
}

function ImagenPregunta({ refImagen }: { refImagen: string }) {
  const url = useUrlArchivo(refImagen);
  const [grande, setGrande] = useState(false);
  const [rota, setRota] = useState(false);
  return (
    <div className="flex shrink-0 flex-col gap-1.5">
      <button type="button" onClick={() => setGrande(true)} className="flex h-[170px] w-[300px] items-center justify-center overflow-hidden rounded-[12px] border border-borde bg-sutil">
        {url.data && !rota ? (
          <img src={url.data} alt="Imagen de la pregunta" className="size-full object-cover" onError={() => setRota(true)} />
        ) : (
          <span className="text-chip text-texto-2">{rota ? 'No se pudo cargar la imagen' : 'IMAGEN'}</span>
        )}
      </button>
      <button type="button" onClick={() => setGrande(true)} className="self-end text-chip text-marca-fuerte hover:underline">
        Ampliar
      </button>
      <Modal abierto={grande} onCerrar={() => setGrande(false)} titulo="Imagen de la pregunta" ancho={1000}>
        {url.data && <img src={url.data} alt="" className="w-full rounded-[12px]" />}
      </Modal>
    </div>
  );
}

function RespuestaArchivo({ actividadId, valor, onListo }: { actividadId: string; valor?: string; onListo: (ref: string) => void }) {
  const { estado, subir } = useSubida('entrega', actividadId);
  return (
    <ZonaArchivo
      onArchivo={async (f) => {
        const r = await subir(f);
        if (r) onListo(r.ref);
      }}
      estado={valor && !estado.nombre ? { nombre: 'Archivo subido', listo: true } : estado}
      accept="image/*,.pdf"
      maxMb={20}
      ayuda="Foto o PDF · Máx. 20 MB"
    />
  );
}

function ExamenEnviado({ intento, estado }: { intento: Intento; estado: string }) {
  const navegar = useNavigate();
  return (
    <div className="flex min-h-screen items-center justify-center bg-pagina p-6">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 24 }}
        className="flex w-full max-w-[460px] flex-col items-center gap-4 rounded-[20px] border border-borde bg-superficie px-10 py-10 text-center shadow-tarjeta"
      >
        <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.15, type: 'spring', stiffness: 300, damping: 18 }} className="flex size-16 items-center justify-center rounded-full bg-exito-fondo">
          <svg width="30" height="30" viewBox="0 0 30 30" fill="none" aria-hidden>
            <motion.path d="M7 15.5l5.5 5.5L23 9" stroke="#159A72" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.35, duration: 0.45 }} />
          </svg>
        </motion.div>
        <h1 className="text-titulo-pagina text-texto">¡Examen enviado!</h1>
        <p className="text-cuerpo text-texto-2">
          {estado === 'calificada'
            ? 'Tu examen se calificó automáticamente. Verás tu resultado cuando cierre el examen.'
            : 'Tu docente revisará las preguntas abiertas. Verás tu calificación cuando la publique.'}
        </p>
        <Button className="mt-2" onClick={() => navegar(`/materias/${intento.curso_id}`, { replace: true })}>
          Volver a la materia
        </Button>
      </motion.div>
    </div>
  );
}
