import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { Curso, Inscripcion, Material } from '@kairos/api';
import { Chip, EstadoVacio, Modal, Segmentado, Spinner, iconoPlay, ease } from '@kairos/ui';
import { useUrlArchivo, abrir } from '@/shared/archivos';
import { useMarcarVisto } from '../api';
import { duracionTotal } from '../util';

type Pestana = 'videos' | 'clases';

/** Figma: "Videos" + selector (Videos / Clases en línea) y la tarjeta de unidades con sus videos. */
export function SeccionVideos({ curso, material, inscripcion, lado }: { curso: Pick<Curso, '_id' | 'unidades'>; material: Material[]; inscripcion: Inscripcion; lado: React.ReactNode }) {
  const [pestana, setPestana] = useState<Pestana>('videos');
  const [reproduciendo, setReproduciendo] = useState<Material | null>(null);

  const visto = useMemo(() => new Map((inscripcion.avance_material ?? []).map((a) => [a.material_id, a.porcentaje_visto])), [inscripcion.avance_material]);

  const unidades = useMemo(() => {
    const tipo = pestana === 'videos' ? 'video' : 'enlace';
    const lista = material.filter((m) => m.tipo === tipo);
    const nums = [...new Set(lista.map((m) => m.unidad ?? 0))].sort((a, b) => a - b);
    return nums.map((n) => {
      const items = lista.filter((m) => (m.unidad ?? 0) === n);
      const titulo = curso.unidades.find((u) => u.numero === n)?.titulo;
      return { numero: n, titulo: n ? `Unidad ${n}${titulo ? ` · ${titulo}` : ''}` : 'Sin unidad', items, vistos: items.filter((m) => (visto.get(m._id) ?? 0) >= 90).length };
    });
  }, [material, pestana, curso.unidades, visto]);

  const primeraIncompleta = unidades.find((u) => u.vistos < u.items.length)?.numero ?? unidades[0]?.numero;
  const [abiertas, setAbiertas] = useState<Set<number> | null>(null);
  const estaAbierta = (n: number) => (abiertas ? abiertas.has(n) : n === primeraIncompleta);
  const alternar = (n: number) =>
    setAbiertas((prev) => {
      const s = new Set(prev ?? (primeraIncompleta !== undefined ? [primeraIncompleta] : []));
      if (s.has(n)) s.delete(n);
      else s.add(n);
      return s;
    });

  return (
    <>
      <div className="flex w-full items-end justify-between">
        <h2 className="text-titulo-tarjeta text-texto">{pestana === 'videos' ? 'Videos' : 'Clases en línea'}</h2>
        <Segmentado
          id="videos"
          valor={pestana}
          onCambio={(v) => {
            setPestana(v);
            setAbiertas(null);
          }}
          opciones={[
            { valor: 'videos', texto: 'Videos' },
            { valor: 'clases', texto: 'Clases en línea' },
          ]}
        />
      </div>
      <div className="flex w-full items-start gap-4">
        <motion.div layout className="flex w-[732px] shrink-0 flex-col overflow-hidden rounded-tarjeta border border-borde bg-superficie shadow-tarjeta">
          {unidades.length === 0 && (
            <EstadoVacio
              titulo={pestana === 'videos' ? 'Aún no hay videos' : 'Aún no hay clases grabadas'}
              descripcion={pestana === 'videos' ? 'Tu docente publicará aquí los videos de cada unidad.' : 'Aquí aparecerán las grabaciones y enlaces de las clases en línea.'}
            />
          )}
          {unidades.map((u, iu) => {
            const abierta = estaAbierta(u.numero);
            const completa = u.items.length > 0 && u.vistos === u.items.length;
            return (
              <div key={u.numero} className={iu > 0 || abierta ? '' : ''}>
                <button
                  type="button"
                  onClick={() => alternar(u.numero)}
                  aria-expanded={abierta}
                  className={`flex w-full items-center justify-between border-b border-borde px-5 py-3.5 text-left transition-colors ${abierta ? 'bg-sutil' : 'bg-superficie hover:bg-sutil'}`}
                >
                  <span className="flex flex-col gap-0.5">
                    <span className="text-subtitulo text-texto">{u.titulo}</span>
                    <span className="text-pequeno text-texto-2">
                      {u.items.length} {pestana === 'videos' ? (u.items.length === 1 ? 'video' : 'videos') : u.items.length === 1 ? 'clase' : 'clases'}
                      {pestana === 'videos' && duracionTotal(u.items) && ` · ${duracionTotal(u.items)}`}
                    </span>
                  </span>
                  {completa ? <Chip estado="exito">Completo</Chip> : <span className="text-cuerpo-fuerte text-texto-2">{u.vistos} de {u.items.length}</span>}
                </button>
                <AnimatePresence initial={false}>
                  {abierta && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.28, ease }} className="overflow-hidden">
                      {u.items.map((m, i) => {
                        const p = visto.get(m._id) ?? 0;
                        return (
                          <button
                            type="button"
                            key={m._id}
                            onClick={() => (m.tipo === 'video' ? setReproduciendo(m) : abrir(m.url))}
                            className="group flex w-full items-center gap-4 border-b border-borde px-5 py-3 text-left transition-colors hover:bg-sutil"
                          >
                            <span className="flex h-[54px] w-24 shrink-0 items-center justify-center rounded-[8px] bg-sidebar-activo transition-transform group-hover:scale-[1.03]">
                              <img src={iconoPlay} width={22} height={22} alt="" />
                            </span>
                            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                              <span className="text-pequeno text-texto-2">
                                {pestana === 'videos' ? `Video ${i + 1}` : `Clase ${i + 1}`}
                                {m.duracion && ` · ${m.duracion}`}
                              </span>
                              <span className="truncate text-cuerpo-fuerte text-texto">{m.titulo}</span>
                            </span>
                            {p >= 90 ? <Chip estado="exito">Visto</Chip> : p > 0 ? <Chip estado="info">{Math.round(p)} %</Chip> : <Chip estado="contorno">{pestana === 'videos' ? 'Sin ver' : 'Abrir'}</Chip>}
                          </button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </motion.div>
        {lado}
      </div>
      <ReproductorVideo cursoId={curso._id} video={reproduciendo} onCerrar={() => setReproduciendo(null)} />
    </>
  );
}

// Solo se incrustan reproductores de estos dominios (se revisa el dominio real, no el texto de la URL)
const DOMINIOS_VIDEO = ['youtube.com', 'www.youtube.com', 'youtu.be', 'vimeo.com', 'player.vimeo.com', 'drive.google.com'];
const esIframe = (url: string) => {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && DOMINIOS_VIDEO.includes(u.hostname);
  } catch {
    return false;
  }
};
const aEmbed = (url: string) =>
  url
    .replace(/youtu\.be\/([\w-]+)/, 'youtube.com/embed/$1')
    .replace(/youtube\.com\/watch\?v=([\w-]+)/, 'youtube.com/embed/$1')
    .replace(/vimeo\.com\/(\d+)/, 'player.vimeo.com/video/$1');

/** Reproduce el video y registra el avance (25 / 50 / 75 / 90 %). */
function ReproductorVideo({ cursoId, video, onCerrar }: { cursoId: string; video: Material | null; onCerrar: () => void }) {
  const url = useUrlArchivo(video?.url);
  const marcar = useMarcarVisto(cursoId);
  const reportado = useRef(0);

  const progreso = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const v = e.currentTarget;
    if (!video || !v.duration) return;
    const p = (v.currentTime / v.duration) * 100;
    const hito = [25, 50, 75, 90].filter((h) => p >= h).pop() ?? 0;
    if (hito > reportado.current) {
      reportado.current = hito;
      marcar.mutate({ materialId: video._id, porcentaje: hito === 90 ? 100 : hito });
    }
  };

  return (
    <Modal abierto={!!video} onCerrar={() => ((reportado.current = 0), onCerrar())} titulo={video?.titulo ?? ''} descripcion={video?.descripcion} ancho={960}>
      <div className="relative aspect-video w-full overflow-hidden rounded-[12px] bg-sidebar">
        {!url.data ? (
          <div className="flex size-full items-center justify-center text-sobre-oscuro">
            <Spinner size={24} />
          </div>
        ) : esIframe(url.data) ? (
          <iframe
            src={aEmbed(url.data)}
            className="size-full"
            allow="autoplay; fullscreen; picture-in-picture"
            allowFullScreen
            title={video?.titulo}
            onLoad={() => video && marcar.mutate({ materialId: video._id, porcentaje: 100 })}
          />
        ) : (
          <video
            src={url.data}
            controls
            autoPlay
            className="size-full"
            controlsList={video?.permitir_descarga ? undefined : 'nodownload'}
            onTimeUpdate={progreso}
            onEnded={() => video && marcar.mutate({ materialId: video._id, porcentaje: 100 })}
          />
        )}
      </div>
    </Modal>
  );
}
