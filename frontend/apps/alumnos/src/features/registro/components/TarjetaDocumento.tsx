import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { formato, nombreDeRef, type TipoDocumento } from '@kairos/api';
import { Alerta, Card, Chip, ZonaArchivo, avisar, cn, type EstadoChip } from '@kairos/ui';
import { abrir, useSubida } from '@/shared/archivos';
import { useGuardarDocumento, type Solicitud } from '../api';
import { DOCUMENTO } from '../pasos';

type Doc = Solicitud['documentos'][number];

export function estadoDocumento(d: Doc, enviada: boolean): { texto: string; chip: EstadoChip } | null {
  if (d.estado === 'aceptado') return { texto: 'Aceptado', chip: 'exito' };
  if (d.estado === 'rechazado') return { texto: 'Rechazado', chip: 'peligro' };
  if (!d.url) return null;
  return enviada ? { texto: 'En revisión', chip: 'info' } : { texto: 'Subido', chip: 'contorno' };
}

export function TarjetaDocumento({ doc, enviada, className }: { doc: Doc; enviada: boolean; className?: string }) {
  const meta = DOCUMENTO[doc.tipo as TipoDocumento];
  const subida = useSubida('documento', doc.tipo);
  const guardar = useGuardarDocumento();
  const [cambiando, setCambiando] = useState(false);
  const est = estadoDocumento(doc, enviada);
  const bloqueado = doc.estado === 'aceptado';
  const mostrarZona = !doc.url || cambiando || doc.estado === 'rechazado' || subida.estado.progreso !== undefined;

  async function alElegir(f: File) {
    const r = await subida.subir(f);
    if (!r) return;
    try {
      await guardar.mutateAsync({ tipo: doc.tipo as TipoDocumento, url: r.ref });
      setCambiando(false);
      subida.reiniciar();
      avisar.exito(`${meta.titulo} subido`, enviada ? 'Control Escolar lo revisará de nuevo.' : undefined);
    } catch (e) {
      avisar.error('No se pudo guardar el documento', (e as Error).message);
    }
  }

  return (
    <Card padding="p-5" className={cn('flex flex-col gap-3.5', doc.estado === 'rechazado' && 'border-peligro/40', className)}>
      <div className="flex w-full items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="text-subtitulo text-texto">{meta.titulo}</h3>
          <p className="text-pequeno text-texto-2">{meta.ayuda}</p>
        </div>
        <AnimatePresence mode="wait">
          {est && (
            <motion.span key={est.texto} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
              <Chip estado={est.chip}>{est.texto}</Chip>
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      {doc.estado === 'rechazado' && (
        <Alerta tipo="peligro">
          <span className="font-semibold">{doc.motivo_rechazo ?? 'Documento rechazado'}.</span> {doc.mensaje_para_aspirante}
          {doc.fecha_limite_correccion && <span className="block pt-1">Corrígelo antes del {formato.fechaLarga(doc.fecha_limite_correccion)}.</span>}
        </Alerta>
      )}

      <AnimatePresence mode="wait" initial={false}>
        {mostrarZona && !bloqueado ? (
          <motion.div key="zona" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col gap-2">
            <ZonaArchivo centrada accept={meta.accept} maxMb={15} estado={subida.estado} onArchivo={alElegir} texto={doc.estado === 'rechazado' ? 'Sube el archivo corregido' : 'Arrastra o elige el archivo'} />
            {cambiando && (
              <button type="button" onClick={() => (setCambiando(false), subida.reiniciar())} className="self-start text-etiqueta text-texto-2 underline-offset-2 hover:underline">
                Cancelar
              </button>
            )}
          </motion.div>
        ) : (
          doc.url && (
            <motion.div key="archivo" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex h-[52px] items-center gap-3 rounded-control border border-borde bg-sutil px-3.5">
              <span className={cn('flex size-7 items-center justify-center rounded-[7px]', bloqueado ? 'bg-exito-fondo' : 'bg-superficie border border-borde')}>
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
                  {bloqueado ? (
                    <path d="M3 7.5l2.7 2.7L11 4.5" stroke="#155F45" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                  ) : (
                    <path d="M4 1.8h4l2.5 2.5v7.9H4z M8 1.8v2.5h2.5" stroke="#5C625E" strokeWidth="1.2" strokeLinejoin="round" />
                  )}
                </svg>
              </span>
              <span className="min-w-0 flex-1 truncate text-pequeno text-texto">{nombreDeRef(doc.url)}</span>
              <button type="button" onClick={() => abrir(doc.url!)} className="text-pequeno font-semibold text-marca-fuerte hover:underline">
                Ver
              </button>
              {!bloqueado && (
                <button type="button" onClick={() => setCambiando(true)} className="text-pequeno font-semibold text-texto-2 hover:text-texto hover:underline">
                  Cambiar
                </button>
              )}
            </motion.div>
          )
        )}
      </AnimatePresence>
    </Card>
  );
}
