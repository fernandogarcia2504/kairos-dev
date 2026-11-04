import { useState } from 'react';
import { useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import type { Actividad } from '@kairos/api';
import { formato, subirArchivo, nombreDeRef } from '@kairos/api';
import { Alerta, Button, Chip, Modal, ZonaArchivo, avisar, type EstadoSubida } from '@kairos/ui';
import { api } from '@/shared/api';
import { abrir } from '@/shared/archivos';
import { useEntregarTarea, type EntregaAlumno } from '../api';
import { fechaHora } from '../util';

const ACCEPT: Record<string, string> = { pdf: '.pdf', docx: '.docx', imagen: 'image/*', presentacion: '.pptx', cualquiera: '' };

/** Entregar (o reemplazar) una tarea: instrucciones, material de apoyo y subida de archivos a S3. */
export function ModalEntregarTarea({ cursoId, actividad, onCerrar }: { cursoId: string; actividad: Actividad | null; onCerrar: () => void }) {
  const entregar = useEntregarTarea(cursoId);
  const [archivos, setArchivos] = useState<{ nombre: string; url: string; tamano: number }[]>([]);
  const [subida, setSubida] = useState<EstadoSubida>({});
  const [error, setError] = useState<string>();

  const cerrar = () => {
    setArchivos([]);
    setSubida({});
    setError(undefined);
    onCerrar();
  };

  async function alElegir(f: File) {
    if (!actividad) return;
    setSubida({ nombre: f.name, tamano: f.size, progreso: 0 });
    try {
      const ref = await subirArchivo(api, f, { proposito: 'entrega', ref: actividad._id, onProgreso: (p) => setSubida((s) => ({ ...s, progreso: p })) });
      setArchivos((a) => [...a, { nombre: f.name, url: ref, tamano: f.size }]);
      setSubida({});
    } catch (e) {
      setSubida({ nombre: f.name, tamano: f.size, error: (e as Error).message });
    }
  }

  async function enviar() {
    if (!actividad) return;
    setError(undefined);
    try {
      await entregar.mutateAsync({ actividadId: actividad._id, archivos });
      avisar.exito('¡Tarea entregada!', actividad.titulo);
      cerrar();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const formatos = (actividad?.formatos_permitidos ?? []).filter((x) => x !== 'cualquiera');
  const tarde = actividad && new Date() > new Date(actividad.fecha_limite);

  return (
    <Modal
      abierto={!!actividad}
      onCerrar={cerrar}
      titulo={actividad?.titulo ?? ''}
      descripcion={actividad && `Fecha límite: ${fechaHora(actividad.fecha_limite)} · ${actividad.valor_puntos} puntos`}
      ancho={620}
      pie={
        <>
          <Button variante="secundario" onClick={cerrar}>
            Cancelar
          </Button>
          <Button onClick={enviar} cargando={entregar.isPending} disabled={!archivos.length || subida.progreso !== undefined}>
            Entregar tarea
          </Button>
        </>
      }
    >
      {actividad && (
        <div className="flex flex-col gap-5">
          {tarde && <Alerta tipo="advertencia">La fecha límite ya pasó. Tu entrega se marcará como tardía.</Alerta>}
          {actividad.instrucciones && (
            <div className="flex flex-col gap-1.5">
              <p className="text-cuerpo-fuerte text-texto">Instrucciones</p>
              <p className="text-cuerpo whitespace-pre-line text-texto-2">{actividad.instrucciones}</p>
            </div>
          )}
          {!!actividad.material_apoyo?.length && (
            <div className="flex flex-col gap-2">
              <p className="text-cuerpo-fuerte text-texto">Material de apoyo</p>
              <div className="flex flex-wrap gap-2">
                {actividad.material_apoyo.map((m) => (
                  <button key={m.url} type="button" onClick={() => abrir(m.url)} className="rounded-control border border-borde px-3 py-2 text-pequeno text-texto transition-colors hover:border-marca">
                    📎 {m.nombre}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="flex flex-col gap-2">
            <p className="text-cuerpo-fuerte text-texto">Tu entrega</p>
            <AnimatePresence initial={false}>
              {archivos.map((a, i) => (
                <motion.div key={a.url} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 20 }} className="flex items-center gap-3 rounded-control border border-borde bg-sutil px-4 py-2.5">
                  <Chip estado="exito">Listo</Chip>
                  <span className="min-w-0 flex-1 truncate text-pequeno text-texto">{a.nombre}</span>
                  <span className="text-etiqueta text-texto-2">{formato.tamanoArchivo(a.tamano)}</span>
                  <button type="button" onClick={() => setArchivos((x) => x.filter((_, j) => j !== i))} className="text-etiqueta font-semibold text-peligro hover:underline">
                    Quitar
                  </button>
                </motion.div>
              ))}
            </AnimatePresence>
            {archivos.length < 10 && (
              <ZonaArchivo
                onArchivo={alElegir}
                estado={subida}
                accept={formatos.map((f) => ACCEPT[f] ?? `.${f}`).filter(Boolean).join(',') || undefined}
                maxMb={50}
                texto={archivos.length ? 'Agregar otro archivo' : 'Arrastra o elige el archivo'}
                ayuda={`${formatos.length ? formatos.map((f) => f.toUpperCase()).join(', ') : 'Cualquier formato'} · hasta 50 MB`}
              />
            )}
          </div>
          {error && <Alerta tipo="peligro">{error}</Alerta>}
        </div>
      )}
    </Modal>
  );
}

/** Confirmación antes de empezar un examen (el tiempo empieza a correr). */
export function ModalIniciarExamen({ actividad, onCerrar }: { actividad: Actividad | null; onCerrar: () => void }) {
  const navegar = useNavigate();
  const c = actividad?.config_examen;
  return (
    <Modal
      abierto={!!actividad}
      onCerrar={onCerrar}
      titulo={actividad?.titulo ?? ''}
      descripcion="Lee esto antes de comenzar"
      ancho={520}
      pie={
        <>
          <Button variante="secundario" onClick={onCerrar}>
            Ahora no
          </Button>
          <Button onClick={() => actividad && navegar(`/evaluacion/${actividad._id}`)}>Comenzar examen</Button>
        </>
      }
    >
      {actividad && c && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-3">
            {[
              ['Duración', `${c.duracion_min} min`],
              ['Intentos', String(c.intentos)],
              ['Cierra', fechaHora(actividad.fecha_limite)],
            ].map(([k, v]) => (
              <div key={k} className="flex flex-col gap-1 rounded-[12px] bg-sutil p-3.5">
                <span className="text-etiqueta text-texto-2">{k}</span>
                <span className="text-cuerpo-fuerte text-texto">{v}</span>
              </div>
            ))}
          </div>
          {actividad.instrucciones && <p className="text-cuerpo whitespace-pre-line text-texto-2">{actividad.instrucciones}</p>}
          <Alerta tipo="advertencia">Al comenzar, el tiempo corre aunque cierres la página. El examen se enviará solo al acabar el tiempo.</Alerta>
        </div>
      )}
    </Modal>
  );
}

/** Detalle de una entrega calificada: puntos, rúbrica, comentarios y archivos. */
export function ModalVerEntrega({ actividad, entrega, onCerrar }: { actividad: Actividad | null; entrega?: EntregaAlumno; onCerrar: () => void }) {
  return (
    <Modal abierto={!!actividad} onCerrar={onCerrar} titulo={actividad?.titulo ?? ''} descripcion={entrega?.fecha_entrega && `Entregada el ${formato.fechaLarga(entrega.fecha_entrega)} · ${formato.hora(entrega.fecha_entrega)}`} ancho={560}>
      {actividad && entrega && (
        <div className="flex flex-col gap-5">
          {entrega.puntos != null && (
            <div className="flex items-end gap-2">
              <span className="text-[36px] leading-none font-bold text-texto">{((entrega.puntos / actividad.valor_puntos) * 10).toFixed(1)}</span>
              <span className="pb-1 text-pequeno text-texto-2">
                {entrega.puntos} / {actividad.valor_puntos} puntos
              </span>
            </div>
          )}
          {!!entrega.rubrica?.length && (
            <div className="flex flex-col gap-2">
              {entrega.rubrica.map((r) => (
                <div key={r.criterio} className="flex justify-between border-t border-borde pt-2 text-cuerpo">
                  <span className="text-texto">{r.criterio}</span>
                  <span className="font-semibold text-texto">
                    {r.puntos} / {r.maximo}
                  </span>
                </div>
              ))}
            </div>
          )}
          {entrega.comentarios && (
            <div className="rounded-[12px] bg-exito-fondo px-4 py-3">
              <p className="text-etiqueta text-exito">Comentarios del docente</p>
              <p className="text-cuerpo text-texto">{entrega.comentarios}</p>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {entrega.archivos.map((a) => (
              <Button key={a.url} variante="secundario" tamano="sm" onClick={() => abrir(a.url)}>
                {a.nombre || nombreDeRef(a.url)}
              </Button>
            ))}
            {entrega.archivo_corregido_url && (
              <Button variante="secundario" tamano="sm" onClick={() => abrir(entrega.archivo_corregido_url!)}>
                Ver archivo corregido
              </Button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
