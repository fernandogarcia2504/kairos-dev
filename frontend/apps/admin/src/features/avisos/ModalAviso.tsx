import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ApiError, nombreDeRef, subirArchivo } from '@kairos/api';
import { Alerta, Button, Input, Modal, Radio, Segmentado, Select, Textarea, ZonaArchivo, avisar, cn, type EstadoSubida } from '@kairos/ui';
import { api } from '@/shared/api';
import { useSesion } from '@/features/auth/hooks';
import { useGrupos, usePeriodos } from '@/shared/catalogos';
import { nombreNivel } from '@/shared/escolar';
import { useTablero } from '@/features/cursos/api';
import { useGuardarAviso, type AvisoAdmin, type DatosAviso } from './api';

type Alcance = DatosAviso['destinatarios']['alcance'];
const OPCIONES: { valor: Alcance; texto: string }[] = [
  { valor: 'comunidad', texto: 'Toda la comunidad' },
  { valor: 'alumnos', texto: 'Alumnos' },
  { valor: 'docentes', texto: 'Docentes' },
  { valor: 'aspirantes', texto: 'Aspirantes' },
  { valor: 'tutores', texto: 'Padres y tutores' },
  { valor: 'grupo', texto: 'Un grupo' },
  { valor: 'curso', texto: 'Un curso' },
  // RF16: segmentos escolares
  { valor: 'periodo', texto: 'Por periodo' },
  { valor: 'semestre', texto: 'Por semestre' },
  { valor: 'situacion', texto: 'Por situación escolar' },
  { valor: 'nuevo_ingreso', texto: 'Nuevo ingreso' },
  { valor: 'egresados', texto: 'Egresados' },
];
const SITUACIONES = [
  { valor: 'estudiante', texto: 'Activos' },
  { valor: 'baja_temporal', texto: 'Baja temporal' },
  { valor: 'egresado', texto: 'Egresados' },
];
const NIVELES = [1, 2, 3, 4, 5, 6];
const CON_IDS = ['grupo', 'curso', 'periodo'];
const alternar = <T,>(lista: T[], v: T) => (lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v]);
const CLAVE_BORRADOR = 'kairos-aviso-borrador';
const esImagen = (n: string) => /\.(jpe?g|png|webp)$/i.test(n);

interface Form {
  titulo: string;
  mensaje: string;
  alcance: Alcance;
  ids: string[];
  niveles: number[];
  situaciones: string[];
  prioridad: 'informativo' | 'media' | 'alta';
  programar: boolean;
  fecha_publicacion: string;
  fecha_limite: string;
  archivos: { nombre: string; url: string }[];
}
const vacio = (docente: boolean): Form => ({ titulo: '', mensaje: '', alcance: docente ? 'curso' : 'alumnos', ids: [], niveles: [], situaciones: [], prioridad: 'informativo', programar: false, fecha_publicacion: '', fecha_limite: '', archivos: [] });

/** Figma "Nuevo aviso": título, mensaje, adjuntos, destinatarios, prioridad y publicación. */
export function ModalAviso({ abierto, onCerrar, aviso }: { abierto: boolean; onCerrar: () => void; aviso?: AvisoAdmin }) {
  const { data: perfil } = useSesion();
  const docente = perfil?.rol === 'docente';
  const grupos = useGrupos();
  const periodos = usePeriodos();
  const cursos = useTablero();
  const guardar = useGuardarAviso();
  const [f, setF] = useState<Form>(vacio(docente));
  const [subida, setSubida] = useState<EstadoSubida>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState<'borrador' | 'publicado' | null>(null);

  useEffect(() => {
    if (!abierto) return;
    setError(null);
    setSubida({});
    if (aviso) {
      setF({
        titulo: aviso.titulo,
        mensaje: aviso.mensaje,
        alcance: aviso.destinatarios.alcance as Alcance,
        ids: aviso.destinatarios.ids.map(String),
        niveles: aviso.destinatarios.niveles ?? [],
        situaciones: aviso.destinatarios.situaciones ?? [],
        prioridad: aviso.prioridad,
        programar: !!aviso.fecha_publicacion && +new Date(aviso.fecha_publicacion) > Date.now(),
        fecha_publicacion: aviso.fecha_publicacion ? new Date(aviso.fecha_publicacion).toISOString().slice(0, 16) : '',
        fecha_limite: aviso.fecha_limite?.slice(0, 10) ?? '',
        archivos: [...(aviso.imagen_url ? [{ nombre: nombreDeRef(aviso.imagen_url), url: aviso.imagen_url }] : []), ...aviso.adjuntos],
      });
    } else {
      // Recupera lo que se estaba escribiendo
      try {
        const b = localStorage.getItem(CLAVE_BORRADOR);
        setF(b ? { ...vacio(docente), ...JSON.parse(b) } : vacio(docente));
      } catch {
        setF(vacio(docente));
      }
    }
  }, [abierto, aviso, docente]);

  // "Se guarda como borrador mientras escribes" (en este navegador)
  useEffect(() => {
    if (!abierto || aviso) return;
    const t = setTimeout(() => {
      try {
        if (f.titulo || f.mensaje) localStorage.setItem(CLAVE_BORRADOR, JSON.stringify(f));
      } catch {
        /* sin almacenamiento */
      }
    }, 400);
    return () => clearTimeout(t);
  }, [f, abierto, aviso]);

  const opciones = docente ? OPCIONES.filter((o) => o.valor === 'curso') : OPCIONES;
  const listaIds = useMemo(() => {
    if (f.alcance === 'grupo') return (grupos.data ?? []).map((g) => ({ id: g._id, texto: `Grupo ${g.nombre}` }));
    if (f.alcance === 'curso') return (cursos.data?.cursos ?? []).map((c) => ({ id: c._id, texto: `${c.materia_id.nombre} · ${c.grupo_id.nombre}` }));
    return [];
  }, [f.alcance, grupos.data, cursos.data]);

  async function adjuntar(file: File) {
    setSubida({ nombre: file.name, tamano: file.size, progreso: 0 });
    try {
      const ref = await subirArchivo(api, file, { proposito: 'aviso', onProgreso: (p) => setSubida((s) => ({ ...s, progreso: p })) });
      setF((x) => ({ ...x, archivos: [...x.archivos, { nombre: file.name, url: ref }] }));
      setSubida({});
    } catch (e) {
      setSubida({ nombre: file.name, error: (e as Error).message });
    }
  }

  async function enviar(estado: 'borrador' | 'publicado') {
    setError(null);
    if (f.titulo.trim().length < 3) return setError('Escribe un título.');
    if (estado === 'publicado' && f.mensaje.trim().length < 3) return setError('Escribe el mensaje.');
    if (['grupo', 'curso'].includes(f.alcance) && !f.ids.length) return setError(`Elige ${f.alcance === 'grupo' ? 'el grupo' : 'el curso'}.`);
    if (f.alcance === 'periodo' && !f.ids.length) return setError('Elige al menos un periodo.');
    if (f.alcance === 'semestre' && !f.niveles.length) return setError('Elige al menos un semestre.');
    if (f.alcance === 'situacion' && !f.situaciones.length) return setError('Elige al menos una situación escolar.');
    if (f.programar && !f.fecha_publicacion) return setError('Elige la fecha y hora de publicación.');
    if (f.fecha_limite && f.programar && f.fecha_publicacion && f.fecha_limite < f.fecha_publicacion.slice(0, 10)) return setError('La fecha límite no puede ser antes de la publicación.');
    const imagen = f.archivos.find((a) => esImagen(a.nombre));
    const datos: DatosAviso = {
      titulo: f.titulo.trim(),
      mensaje: f.mensaje.trim() || f.titulo.trim(),
      prioridad: f.prioridad,
      destinatarios: {
        alcance: f.alcance,
        ids: CON_IDS.includes(f.alcance) ? f.ids : [],
        niveles: f.alcance === 'semestre' ? f.niveles : [],
        situaciones: f.alcance === 'situacion' ? f.situaciones : [],
      },
      adjuntos: f.archivos.filter((a) => a !== imagen),
      imagen_url: imagen?.url,
      estado,
      fecha_publicacion: f.programar && f.fecha_publicacion ? new Date(f.fecha_publicacion).toISOString() : undefined,
      fecha_limite: f.fecha_limite ? new Date(`${f.fecha_limite}T23:59:59`).toISOString() : null,
    };
    setEnviando(estado);
    try {
      await guardar.mutateAsync({ id: aviso?._id, datos });
      try {
        localStorage.removeItem(CLAVE_BORRADOR);
      } catch {
        /* nada */
      }
      avisar.exito(estado === 'borrador' ? 'Borrador guardado' : f.programar ? 'Aviso programado' : 'Aviso enviado', estado === 'publicado' && !f.programar ? 'Ya lo pueden ver los destinatarios.' : undefined);
      onCerrar();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'No se pudo guardar el aviso.');
    } finally {
      setEnviando(null);
    }
  }

  const chip = (activo: boolean) =>
    cn('rounded-full border px-3.5 py-1.5 text-pequeno transition-colors', activo ? 'border-marca bg-exito-fondo font-semibold text-exito' : 'border-borde bg-superficie text-texto hover:border-borde-fuerte');

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={aviso ? 'Editar aviso' : 'Nuevo aviso'}
      descripcion={aviso ? 'Los cambios se ven de inmediato si el aviso ya está publicado.' : 'Se guarda como borrador mientras escribes'}
      ancho={720}
      separado
      pieClassName="bg-sutil px-7 py-5"
      pie={
        <>
          <Button variante="secundario" tamano="lg" cargando={enviando === 'borrador'} onClick={() => enviar('borrador')}>
            Guardar borrador
          </Button>
          <Button tamano="lg" cargando={enviando === 'publicado'} onClick={() => enviar('publicado')}>
            {f.programar ? 'Programar aviso' : 'Enviar mensaje'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <AnimatePresence>{error && <Alerta tipo="peligro">{error}</Alerta>}</AnimatePresence>
        <div className="grid grid-cols-2 gap-6">
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <label htmlFor="av-titulo" className="text-cuerpo-fuerte text-texto">
                Título
              </label>
              <Input id="av-titulo" maxLength={140} placeholder="Ej. Entrega de boletas primer semestre" value={f.titulo} onChange={(e) => setF((x) => ({ ...x, titulo: e.target.value }))} />
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="av-msg" className="text-cuerpo-fuerte text-texto">
                Mensaje
              </label>
              <Textarea id="av-msg" rows={5} placeholder="Escribe el mensaje del aviso…" value={f.mensaje} onChange={(e) => setF((x) => ({ ...x, mensaje: e.target.value }))} />
            </div>
            <div className="flex flex-col gap-2">
              <p className="text-cuerpo-fuerte text-texto">Adjuntar</p>
              <ZonaArchivo centrada accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png" maxMb={20} estado={subida} onArchivo={adjuntar} texto="Arrastra o elige archivos" ayuda="La primera imagen se muestra grande en el aviso." />
              <AnimatePresence initial={false}>
                {f.archivos.map((a) => (
                  <motion.div key={a.url} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="flex items-center gap-2 rounded-control border border-borde px-3 py-2 text-pequeno">
                    <span className="rounded-[5px] bg-pista px-1.5 py-0.5 text-[10px] font-semibold text-texto-2 uppercase">{a.nombre.split('.').pop()}</span>
                    <span className="min-w-0 flex-1 truncate text-texto">{a.nombre}</span>
                    {esImagen(a.nombre) && a === f.archivos.find((x) => esImagen(x.nombre)) && <span className="text-etiqueta text-exito">Portada</span>}
                    <button type="button" aria-label="Quitar archivo" className="text-texto-2 hover:text-peligro" onClick={() => setF((x) => ({ ...x, archivos: x.archivos.filter((y) => y !== a) }))}>
                      ×
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <p className="text-cuerpo-fuerte text-texto">Dirigido a</p>
              <div className="flex flex-wrap gap-2">
                {opciones.map((o) => (
                  <motion.button key={o.valor} type="button" whileTap={{ scale: 0.95 }} aria-pressed={f.alcance === o.valor} className={chip(f.alcance === o.valor)} onClick={() => setF((x) => ({ ...x, alcance: o.valor, ids: [], niveles: [], situaciones: [] }))}>
                    {o.texto}
                  </motion.button>
                ))}
              </div>
              <AnimatePresence initial={false}>
                {['grupo', 'curso'].includes(f.alcance) && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden pt-1">
                    <Select aria-label={f.alcance === 'grupo' ? 'Grupo' : 'Curso'} value={f.ids[0] ?? ''} onChange={(e) => setF((x) => ({ ...x, ids: e.target.value ? [e.target.value] : [] }))}>
                      <option value="">{f.alcance === 'grupo' ? 'Elige el grupo…' : 'Elige el curso…'}</option>
                      {listaIds.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.texto}
                        </option>
                      ))}
                    </Select>
                  </motion.div>
                )}
                {['periodo', 'semestre', 'situacion'].includes(f.alcance) && (
                  <motion.div key={f.alcance} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="flex flex-wrap gap-2 overflow-hidden pt-1">
                    {f.alcance === 'periodo' &&
                      (periodos.data ?? []).map((p) => (
                        <button key={p._id} type="button" aria-pressed={f.ids.includes(p._id)} className={chip(f.ids.includes(p._id))} onClick={() => setF((x) => ({ ...x, ids: alternar(x.ids, p._id) }))}>
                          {p.nombre}
                        </button>
                      ))}
                    {f.alcance === 'semestre' &&
                      NIVELES.map((n) => (
                        <button key={n} type="button" aria-pressed={f.niveles.includes(n)} className={chip(f.niveles.includes(n))} onClick={() => setF((x) => ({ ...x, niveles: alternar(x.niveles, n) }))}>
                          {nombreNivel(n)}
                        </button>
                      ))}
                    {f.alcance === 'situacion' &&
                      SITUACIONES.map((s) => (
                        <button key={s.valor} type="button" aria-pressed={f.situaciones.includes(s.valor)} className={chip(f.situaciones.includes(s.valor))} onClick={() => setF((x) => ({ ...x, situaciones: alternar(x.situaciones, s.valor) }))}>
                          {s.texto}
                        </button>
                      ))}
                  </motion.div>
                )}
              </AnimatePresence>
              {f.alcance === 'nuevo_ingreso' && <p className="text-etiqueta text-texto-2">Estudiantes cuyo periodo de ingreso es el periodo activo.</p>}
            </div>
            <div className="flex flex-col gap-2">
              <p className="text-cuerpo-fuerte text-texto">Prioridad</p>
              <Segmentado
                id="prioridad"
                tamano="sm"
                valor={f.prioridad}
                onCambio={(v) => setF((x) => ({ ...x, prioridad: v }))}
                opciones={[
                  { valor: 'informativo', texto: 'Informativo' },
                  { valor: 'media', texto: 'Importante' },
                  { valor: 'alta', texto: 'Urgente' },
                ]}
                className="self-start"
              />
            </div>
            <div className="flex flex-col gap-2">
              <p className="text-cuerpo-fuerte text-texto">Publicación</p>
              <div className="grid grid-cols-[auto_1fr] items-start gap-4">
                <div className="flex flex-col gap-3 pt-5">
                  <Radio marcado={!f.programar} onElegir={() => setF((x) => ({ ...x, programar: false }))}>
                    Publicar ahora
                  </Radio>
                  <Radio marcado={f.programar} onElegir={() => setF((x) => ({ ...x, programar: true }))}>
                    Programar fecha
                  </Radio>
                </div>
                <div className="flex flex-col gap-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-etiqueta text-texto-2">Fecha límite (opcional)</span>
                    <Input type="date" value={f.fecha_limite} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setF((x) => ({ ...x, fecha_limite: e.target.value }))} />
                  </label>
                  <AnimatePresence initial={false}>
                    {f.programar && (
                      <motion.label initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="flex flex-col gap-1.5 overflow-hidden">
                        <span className="text-etiqueta text-texto-2">Se publica el</span>
                        <Input type="datetime-local" value={f.fecha_publicacion} min={new Date().toISOString().slice(0, 16)} onChange={(e) => setF((x) => ({ ...x, fecha_publicacion: e.target.value }))} />
                      </motion.label>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
