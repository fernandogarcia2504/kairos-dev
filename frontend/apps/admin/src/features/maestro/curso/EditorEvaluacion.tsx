import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { AnimatePresence, Reorder, motion } from 'motion/react';
import type { Corte, Pregunta } from '@kairos/api';
import { Alerta, Button, Card, Campo, Chip, EncabezadoPagina, EstadoError, Input, Interruptor, Pagina, Select, Skeleton, Textarea, avisar, cn } from '@kairos/ui';
import { Migas } from '@/shared/Migas';
import { useTablero } from '@/features/cursos/api';
import { migasCurso, useCursoActual } from '../CursoMaestroPage';
import { CORTES, useActividad, useAvisoCurso, useGuardarActividad } from '../api';
import { aLocal } from '../util';

type TipoP = Pregunta['tipo'];
interface PreguntaForm {
  clave: string;
  _id?: string;
  tipo: TipoP;
  vf?: boolean;
  enunciado: string;
  opciones: string[];
  correcta: number;
  puntos: string;
}

const nuevaClave = () => Math.random().toString(36).slice(2, 9);
const TIPOS: { tipo: TipoP; vf?: boolean; texto: string }[] = [
  { tipo: 'opcion_multiple', texto: 'Opción múltiple' },
  { tipo: 'opcion_multiple', vf: true, texto: 'Verdadero / falso' },
  { tipo: 'abierta', texto: 'Respuesta abierta' },
  { tipo: 'archivo', texto: 'Subir archivo' },
];
const etiquetaTipo = (p: PreguntaForm) => (p.vf ? 'Verdadero / falso' : TIPOS.find((t) => t.tipo === p.tipo && !t.vf)!.texto);
const crear = (tipo: TipoP, vf?: boolean): PreguntaForm => ({
  clave: nuevaClave(),
  tipo,
  vf,
  enunciado: '',
  opciones: tipo === 'opcion_multiple' ? (vf ? ['Verdadero', 'Falso'] : ['', '']) : [],
  correcta: 0,
  puntos: tipo === 'opcion_multiple' ? '2' : '4',
});

function Icono({ d, etiqueta, onClick }: { d: string; etiqueta: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      title={etiqueta}
      onClick={onClick}
      className="flex size-8 items-center justify-center rounded-[8px] border border-borde text-texto-2 transition-colors hover:bg-sutil hover:text-texto"
    >
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
        <path d={d} stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

function TarjetaPregunta({
  p,
  n,
  onCambio,
  onDuplicar,
  onBorrar,
  previa,
}: {
  p: PreguntaForm;
  n: number;
  onCambio: (p: PreguntaForm) => void;
  onDuplicar: () => void;
  onBorrar: () => void;
  previa: boolean;
}) {
  const set = (d: Partial<PreguntaForm>) => onCambio({ ...p, ...d });
  return (
    <Reorder.Item value={p} dragListener={!previa} className="list-none" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }}>
      <Card padding="p-0" initial={false} animate="visible" className="overflow-hidden">
        <div className="flex items-center gap-3 border-b border-borde bg-sutil px-4 py-3">
          {!previa && (
            <span className="cursor-grab text-texto-2 active:cursor-grabbing" aria-hidden title="Arrastra para reordenar">
              ⠿
            </span>
          )}
          <span className="text-cuerpo-fuerte text-texto">Pregunta {n}</span>
          <Chip>{etiquetaTipo(p)}</Chip>
          <div className="flex-1" />
          {previa ? (
            <span className="text-pequeno text-texto-2">{p.puntos || 0} pts</span>
          ) : (
            <>
              <div className="relative">
                <Input aria-label="Puntos" type="number" min={0} step={0.5} value={p.puntos} onChange={(e) => set({ puntos: e.target.value })} className="h-8 w-[72px] pr-8" />
                <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-etiqueta text-texto-2">pts</span>
              </div>
              <Icono etiqueta="Duplicar" d="M5.5 5.5h7v7h-7z M3.5 10.5v-7h7" onClick={onDuplicar} />
              <Icono etiqueta="Eliminar" d="M3 4.5h10 M6.5 4.5V3h3v1.5 M4.5 4.5l.6 8.5h5.8l.6-8.5" onClick={onBorrar} />
            </>
          )}
        </div>
        <div className="flex flex-col gap-2.5 p-4">
          {previa ? (
            <p className="text-cuerpo-fuerte text-texto">{p.enunciado || <span className="text-texto-2">Sin enunciado</span>}</p>
          ) : (
            <Textarea aria-label="Enunciado" rows={2} value={p.enunciado} onChange={(e) => set({ enunciado: e.target.value })} placeholder="Escribe la pregunta" className="font-semibold" />
          )}
          {p.tipo === 'opcion_multiple' && (
            <div className="flex flex-col gap-2">
              {p.opciones.map((o, i) => {
                const correcta = p.correcta === i;
                return (
                  <motion.div
                    key={i}
                    layout
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className={cn('flex h-11 items-center gap-3 rounded-control border px-3 transition-colors', correcta && !previa ? 'border-marca bg-exito-fondo' : 'border-borde bg-superficie')}
                  >
                    <button
                      type="button"
                      aria-label="Marcar como correcta"
                      disabled={previa}
                      onClick={() => set({ correcta: i })}
                      className={cn('flex size-[18px] shrink-0 items-center justify-center rounded-full border-2', correcta && !previa ? 'border-marca' : 'border-borde-fuerte')}
                    >
                      {correcta && !previa && <motion.span layoutId={`correcta-${p.clave}`} className="size-2 rounded-full bg-marca" />}
                    </button>
                    {previa || p.vf ? (
                      <span className="flex-1 text-cuerpo text-texto">{o || '—'}</span>
                    ) : (
                      <input
                        aria-label={`Opción ${i + 1}`}
                        value={o}
                        onChange={(e) =>
                          set({
                            opciones: p.opciones.map((x, j) => (j === i ? e.target.value : x)),
                          })
                        }
                        placeholder={`Opción ${i + 1}`}
                        className="min-w-0 flex-1 bg-transparent text-cuerpo text-texto outline-none"
                      />
                    )}
                    {correcta && !previa && <span className="text-etiqueta font-semibold text-exito">Respuesta correcta</span>}
                    {!previa && !p.vf && p.opciones.length > 2 && (
                      <button
                        type="button"
                        aria-label="Quitar opción"
                        onClick={() =>
                          set({
                            opciones: p.opciones.filter((_, j) => j !== i),
                            correcta: p.correcta === i ? 0 : p.correcta > i ? p.correcta - 1 : p.correcta,
                          })
                        }
                        className="text-etiqueta text-texto-2 hover:text-peligro"
                      >
                        ✕
                      </button>
                    )}
                  </motion.div>
                );
              })}
              {!previa && !p.vf && p.opciones.length < 8 && (
                <button type="button" onClick={() => set({ opciones: [...p.opciones, ''] })} className="self-start text-cuerpo-fuerte text-marca-fuerte hover:underline">
                  + Agregar opción
                </button>
              )}
            </div>
          )}
          {p.tipo === 'abierta' && <p className="rounded-control border border-borde bg-sutil px-3 py-3 text-cuerpo text-texto-2">El alumno escribe su respuesta aquí (se califica manualmente)</p>}
          {p.tipo === 'archivo' && (
            <div className="flex items-center gap-2">
              {['PDF', 'DOCX', 'Imagen'].map((x) => (
                <Chip key={x} estado="contorno">
                  {x}
                </Chip>
              ))}
              <span className="text-etiqueta text-texto-2">Máx. 50 MB · se califica manualmente</span>
            </div>
          )}
        </div>
      </Card>
    </Reorder.Item>
  );
}

/** Figma "Crear evaluación": configuración a la izquierda y preguntas a la derecha. */
export function EditorEvaluacion() {
  const curso = useCursoActual();
  const navegar = useNavigate();
  const { actividadId } = useParams();
  const existente = useActividad(actividadId);
  const tablero = useTablero();
  const guardar = useGuardarActividad();
  const aviso = useAvisoCurso();

  const manana = new Date();
  manana.setDate(manana.getDate() + 7);
  manana.setHours(10, 0, 0, 0);
  const [titulo, setTitulo] = useState('');
  const [corte, setCorte] = useState<Corte>('parcial_1');
  const [abre, setAbre] = useState(aLocal(manana));
  const [cierra, setCierra] = useState(aLocal(new Date(+manana + 3600_000)));
  const [duracion, setDuracion] = useState('60');
  const [intentos, setIntentos] = useState('1');
  const [grupos, setGrupos] = useState<string[]>([curso._id]);
  const [mezclar, setMezclar] = useState(true);
  const [mostrar, setMostrar] = useState(true);
  const [regresar, setRegresar] = useState(true);
  const [preguntas, setPreguntas] = useState<PreguntaForm[]>([crear('opcion_multiple')]);
  const [previa, setPrevia] = useState(false);
  const [errores, setErrores] = useState<string[]>([]);
  const [cargado, setCargado] = useState(!actividadId);

  useEffect(() => {
    const a = existente.data;
    if (!actividadId || !a || cargado) return;
    setTitulo(a.titulo);
    setCorte(a.corte);
    setAbre(aLocal(a.fecha_apertura));
    setCierra(aLocal(a.fecha_limite));
    setDuracion(String(a.config_examen?.duracion_min ?? 60));
    setIntentos(String(a.config_examen?.intentos ?? 1));
    setMezclar(!!a.config_examen?.mezclar_preguntas);
    setMostrar(a.config_examen?.mostrar_resultados_al_cerrar ?? true);
    setRegresar(a.config_examen?.permitir_regresar ?? true);
    setPreguntas(
      (a.preguntas ?? []).map((p) => {
        const vf = p.tipo === 'opcion_multiple' && p.opciones?.length === 2 && p.opciones[0] === 'Verdadero' && p.opciones[1] === 'Falso';
        return {
          clave: p._id,
          _id: p._id,
          tipo: p.tipo,
          vf,
          enunciado: p.enunciado,
          opciones: p.opciones ?? [],
          correcta: Math.max(0, (p.opciones ?? []).indexOf(p.respuesta_correcta ?? '')),
          puntos: String(p.puntos),
        };
      })
    );
    setCargado(true);
  }, [actividadId, existente.data, cargado]);

  const otrosGrupos = (tablero.data?.cursos ?? []).filter((c) => c.materia_id._id === curso.materia_id._id);
  const total = preguntas.reduce((s, p) => s + (Number(p.puntos) || 0), 0);
  const estimado = Math.round(preguntas.reduce((s, p) => s + (p.tipo === 'opcion_multiple' ? 1.5 : p.tipo === 'abierta' ? 5 : 8), 0));
  const publicada = existente.data?.estado === 'publicada';

  const problemas = useMemo(() => {
    const e: string[] = [];
    if (titulo.trim().length < 3) e.push('Escribe el título de la evaluación');
    if (!abre || !cierra || new Date(cierra) <= new Date(abre)) e.push('La fecha de cierre debe ser posterior a la de apertura');
    if (!Number(duracion) || Number(duracion) < 1) e.push('La duración debe ser de al menos 1 minuto');
    if (!preguntas.length) e.push('Agrega al menos una pregunta');
    preguntas.forEach((p, i) => {
      if (!p.enunciado.trim()) e.push(`Pregunta ${i + 1}: escribe el enunciado`);
      if (!(Number(p.puntos) > 0)) e.push(`Pregunta ${i + 1}: asigna puntos`);
      if (p.tipo === 'opcion_multiple' && p.opciones.some((o) => !o.trim())) e.push(`Pregunta ${i + 1}: completa todas las opciones`);
      if (p.tipo === 'opcion_multiple' && new Set(p.opciones.map((o) => o.trim())).size !== p.opciones.length) e.push(`Pregunta ${i + 1}: hay opciones repetidas`);
    });
    return e;
  }, [titulo, abre, cierra, duracion, preguntas]);

  async function enviar(estado: 'borrador' | 'publicada') {
    if (estado === 'publicada' && problemas.length) return setErrores(problemas);
    if (estado === 'borrador' && titulo.trim().length < 3) return setErrores(['Escribe el título para guardar el borrador']);
    setErrores([]);
    const completas = preguntas.filter((p) => p.enunciado.trim() && Number(p.puntos) > 0 && (p.tipo !== 'opcion_multiple' || p.opciones.every((o) => o.trim())));
    const ini = new Date(abre);
    const fin = new Date(cierra) > ini ? new Date(cierra) : new Date(+ini + 3600_000);
    try {
      await guardar.mutateAsync({
        id: actividadId,
        datos: {
          ...(actividadId
            ? {}
            : {
                tipo: 'examen' as const,
                curso_ids: grupos.length ? grupos : [curso._id],
              }),
          titulo: titulo.trim(),
          corte,
          categoria_ponderacion: 'examenes',
          valor_puntos: total,
          fecha_apertura: ini.toISOString(),
          fecha_limite: fin.toISOString(),
          estado,
          config_examen: {
            duracion_min: Number(duracion) || 60,
            intentos: Number(intentos) || 1,
            mezclar_preguntas: mezclar,
            mostrar_resultados_al_cerrar: mostrar,
            permitir_regresar: regresar,
          },
          preguntas: completas.map((p) => ({
            ...(p._id && { _id: p._id }),
            tipo: p.tipo,
            enunciado: p.enunciado.trim(),
            puntos: Number(p.puntos),
            ...(p.tipo === 'opcion_multiple' && {
              opciones: p.opciones.map((o) => o.trim()),
              respuesta_correcta: p.opciones[p.correcta].trim(),
            }),
          })),
        },
      });
      if (estado === 'publicada' && !publicada) {
        await aviso
          .mutateAsync({
            cursoIds: actividadId ? [curso._id] : grupos,
            titulo: `Evaluación programada: ${titulo.trim()}`,
            mensaje: `Se abre el ${ini.toLocaleString('es-MX', { dateStyle: 'long', timeStyle: 'short' })} y dura ${duracion} minutos.`,
          })
          .catch(() => undefined);
      }
      avisar.exito(estado === 'publicada' ? 'Evaluación publicada' : 'Borrador guardado');
      navegar(`/cursos/${curso._id}/evaluaciones`);
    } catch (e) {
      setErrores([(e as Error).message]);
    }
  }

  const actualizar = (clave: string, p: PreguntaForm) => setPreguntas((xs) => xs.map((x) => (x.clave === clave ? p : x)));

  return (
    <Pagina className="gap-5">
      <EncabezadoPagina
        migas={
          <Migas
            items={migasCurso(curso, [
              {
                texto: 'Evaluaciones',
                to: `/cursos/${curso._id}/evaluaciones`,
              },
            ])}
          />
        }
        titulo={actividadId ? 'Editar evaluación' : 'Nueva evaluación'}
        acciones={
          <>
            <Button variante="secundario" onClick={() => setPrevia((v) => !v)} aria-pressed={previa}>
              {previa ? 'Seguir editando' : 'Vista previa'}
            </Button>
            {!publicada && (
              <Button variante="secundario" onClick={() => enviar('borrador')} cargando={guardar.isPending && guardar.variables?.datos.estado === 'borrador'} disabled={guardar.isPending}>
                Guardar borrador
              </Button>
            )}
            <Button onClick={() => enviar('publicada')} cargando={guardar.isPending && guardar.variables?.datos.estado === 'publicada'} disabled={guardar.isPending}>
              {publicada ? 'Guardar cambios' : 'Publicar evaluación'}
            </Button>
          </>
        }
      />
      {actividadId && existente.isPending ? (
        <div className="grid grid-cols-[340px_minmax(0,1fr)] gap-4">
          <Skeleton className="h-[520px] rounded-tarjeta" />
          <Skeleton className="h-[420px] rounded-tarjeta" />
        </div>
      ) : actividadId && (existente.isError || existente.data?.tipo !== 'examen') ? (
        <EstadoError mensaje="No encontramos esta evaluación." onReintentar={() => existente.refetch()} />
      ) : (
        <div className="grid grid-cols-[340px_minmax(0,1fr)] items-start gap-4">
          <Card className="sticky top-6 flex flex-col gap-4">
            <h2 className="text-titulo-tarjeta text-texto">Configuración</h2>
            <Campo etiqueta="Título">{(id) => <Input id={id} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Parcial 3 · Funciones racionales" maxLength={140} />}</Campo>
            <Campo etiqueta="Tipo">
              {(id) => (
                <Select id={id} value={corte} onChange={(e) => setCorte(e.target.value as Corte)}>
                  {CORTES.map((c) => (
                    <option key={c.valor} value={c.valor}>
                      {c.valor === 'final' ? 'Examen final' : `Examen · ${c.texto}`}
                    </option>
                  ))}
                </Select>
              )}
            </Campo>
            <div className="grid grid-cols-1 gap-3">
              <Campo etiqueta="Abre">{(id) => <Input id={id} type="datetime-local" value={abre} onChange={(e) => setAbre(e.target.value)}  />}</Campo>
              <Campo etiqueta="Cierra">{(id) => <Input id={id} type="datetime-local" value={cierra} onChange={(e) => setCierra(e.target.value)}  />}</Campo>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Campo etiqueta="Duración">
                {(id) => (
                  <div className="relative">
                    <Input id={id} type="number" min={1} value={duracion} onChange={(e) => setDuracion(e.target.value)} className="pr-10" />
                    <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-etiqueta text-texto-2">min</span>
                  </div>
                )}
              </Campo>
              <Campo etiqueta="Intentos">{(id) => <Input id={id} type="number" min={1} max={5} value={intentos} onChange={(e) => setIntentos(e.target.value)} />}</Campo>
              <Campo etiqueta="Valor">{(id) => <Input id={id} readOnly value={`${total} pts`} title="Suma de los puntos de las preguntas" className="bg-sutil" />}</Campo>
            </div>
            {!actividadId && otrosGrupos.length > 1 && (
              <div className="flex flex-col gap-2">
                <p className="text-cuerpo-fuerte text-texto">Grupos</p>
                <div className="flex flex-wrap gap-2">
                  {otrosGrupos.map((c) => {
                    const activo = grupos.includes(c._id);
                    return (
                      <button
                        key={c._id}
                        type="button"
                        aria-pressed={activo}
                        onClick={() => setGrupos((g) => (activo ? (g.length > 1 ? g.filter((x) => x !== c._id) : g) : [...g, c._id]))}
                        className={cn(
                          'flex h-8 items-center gap-1.5 rounded-full border px-3 text-pequeno transition-colors',
                          activo ? 'border-marca bg-exito-fondo font-semibold text-exito' : 'border-borde-fuerte text-texto hover:border-marca'
                        )}
                      >
                        {activo && '✓ '}
                        {c.grupo_id.nombre}
                      </button>
                    );
                  })}
                </div>
                <p className="text-etiqueta text-texto-2">Se crea una copia de la evaluación en cada grupo.</p>
              </div>
            )}
            <div className="flex flex-col gap-2.5">
              <Interruptor activo={mezclar} onCambio={setMezclar} etiqueta="Mezclar orden de preguntas" />
              <Interruptor activo={mostrar} onCambio={setMostrar} etiqueta="Mostrar resultados al cerrar" />
              <Interruptor activo={regresar} onCambio={setRegresar} etiqueta="Permitir regresar a preguntas" />
            </div>
          </Card>

          <div className="flex flex-col gap-3">
            <Card padding="px-4 py-3" className="flex items-center justify-between">
              <p className="text-cuerpo-fuerte text-texto">
                {preguntas.length} {preguntas.length === 1 ? 'pregunta' : 'preguntas'} · {total} puntos en total · tiempo estimado {estimado} min
              </p>
              {previa && <Chip estado="info">Vista previa</Chip>}
            </Card>
            <AnimatePresence>
              {errores.length > 0 && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                  <Alerta tipo="peligro">
                    <ul className="list-disc pl-4">
                      {errores.slice(0, 5).map((e) => (
                        <li key={e}>{e}</li>
                      ))}
                    </ul>
                  </Alerta>
                </motion.div>
              )}
            </AnimatePresence>
            <Reorder.Group axis="y" values={preguntas} onReorder={setPreguntas} className="flex flex-col gap-3">
              <AnimatePresence initial={false}>
                {preguntas.map((p, i) => (
                  <TarjetaPregunta
                    key={p.clave}
                    p={p}
                    n={i + 1}
                    previa={previa}
                    onCambio={(x) => actualizar(p.clave, x)}
                    onDuplicar={() =>
                      setPreguntas((xs) => [
                        ...xs.slice(0, i + 1),
                        {
                          ...p,
                          _id: undefined,
                          clave: nuevaClave(),
                          opciones: [...p.opciones],
                        },
                        ...xs.slice(i + 1),
                      ])
                    }
                    onBorrar={() => setPreguntas((xs) => xs.filter((x) => x.clave !== p.clave))}
                  />
                ))}
              </AnimatePresence>
            </Reorder.Group>
            {!previa && (
              <div className="flex flex-wrap items-center justify-center gap-2 rounded-tarjeta border-[1.5px] border-dashed border-borde-fuerte px-4 py-4">
                <span className="text-cuerpo-fuerte text-texto">+ Agregar pregunta:</span>
                {TIPOS.map((t) => (
                  <button
                    key={t.texto}
                    type="button"
                    onClick={() => setPreguntas((xs) => [...xs, crear(t.tipo, t.vf)])}
                    className="h-8 rounded-full border border-borde-fuerte bg-superficie px-3 text-pequeno text-texto transition-colors hover:border-marca hover:text-marca-fuerte"
                  >
                    {t.texto}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Pagina>
  );
}
