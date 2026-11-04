import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ApiError, formato, nombreDeRef, type TipoDocumento } from '@kairos/api';
import { Button, Card, Casilla, Skeleton, avisar, cn } from '@kairos/ui';
import { abrir, useUrlArchivo } from '@/shared/archivos';
import { DOCUMENTO, VERIFICAR, useRevisarDocumento, type AspiranteDetalle } from '../api';
import { domicilio, fechaNacimiento } from '@/features/estudiantes/components/Piezas';

type Doc = AspiranteDetalle['documentos'][number];
const ext = (u?: string) => (u ? nombreDeRef(u).split('.').pop()?.toLowerCase() ?? '' : '');

function datoSolicitud(tipo: TipoDocumento, a: AspiranteDetalle) {
  switch (tipo) {
    case 'comprobante_domicilio':
      return domicilio(a);
    case 'acta':
    case 'curp':
      return `${a.nombre_completo} · ${fechaNacimiento(a.expediente?.fecha_nacimiento)} · ${a.expediente?.lugar_nacimiento ?? '—'}`;
    case 'id_tutor':
      return a.contacto_emergencia?.nombre_completo ? `${a.contacto_emergencia.nombre_completo} (${a.contacto_emergencia.parentesco ?? 'contacto'})` : 'Sin contacto registrado';
    default:
      return a.nombre_completo;
  }
}

function Herramienta({ titulo, onClick, children, disabled }: { titulo: string; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <motion.button type="button" whileTap={{ scale: 0.9 }} title={titulo} aria-label={titulo} disabled={disabled} onClick={onClick} className="flex size-8 items-center justify-center rounded-[8px] border border-borde bg-superficie text-texto transition-colors hover:bg-sutil disabled:opacity-40">
      {children}
    </motion.button>
  );
}

/** Figma: vista del documento + "Verifica antes de aceptar". */
export function VisorDocumento({ aspirante, doc, onRechazar, onSiguiente }: { aspirante: AspiranteDetalle; doc: Doc; onRechazar: () => void; onSiguiente: () => void }) {
  const url = useUrlArchivo(doc.url);
  const revisar = useRevisarDocumento(aspirante._id);
  const [giro, setGiro] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [marcas, setMarcas] = useState<boolean[]>([]);
  const tipo = doc.tipo as TipoDocumento;
  const e = ext(doc.url);
  const imagen = ['jpg', 'jpeg', 'png', 'webp', 'heic'].includes(e);
  const editable = aspirante.estado === 'aspirante' && !['aceptada', 'rechazada'].includes(aspirante.solicitud.estado);

  useEffect(() => {
    setGiro(0);
    setZoom(1);
    setMarcas(VERIFICAR[tipo].map(() => false));
  }, [doc.tipo, doc.url, tipo]);

  async function aceptar() {
    try {
      const r = await revisar.mutateAsync({ tipo, estado: 'aceptado' });
      avisar.exito(`${DOCUMENTO[tipo]} aceptado`, r.solicitud?.estado === 'lista' ? '¡Todos los documentos están aceptados! Ya puedes aceptar al aspirante.' : undefined);
      onSiguiente();
    } catch (err) {
      avisar.error('No se pudo aceptar', err instanceof ApiError ? err.message : undefined);
    }
  }

  return (
    <Card initial={false} animate="visible" padding="" className="flex min-h-[440px] flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-4 border-b border-borde px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-subtitulo text-texto">{DOCUMENTO[tipo]}</h2>
          <p className="text-pequeno text-texto-2">{doc.url ? `Subido el ${formato.fecha(doc.fecha_subida ?? aspirante.createdAt, { day: 'numeric', month: 'short', year: 'numeric' })} · ${e.toUpperCase()}` : 'Aún no se sube'}</p>
        </div>
        <div className="flex gap-2">
          <Herramienta titulo="Girar" disabled={!imagen} onClick={() => setGiro((g) => g + 90)}>
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.5V5h-2.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Herramienta>
          <Herramienta titulo={zoom > 1 ? 'Alejar' : 'Acercar'} disabled={!imagen} onClick={() => setZoom((z) => (z > 1 ? 1 : 1.8))}>
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
              <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.4" />
              <path d="M10.5 10.5L14 14M5 7h4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              {zoom === 1 && <path d="M7 5v4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />}
            </svg>
          </Herramienta>
          <Herramienta titulo="Descargar" disabled={!doc.url} onClick={() => doc.url && abrir(doc.url, { descargar: true, nombre: `${aspirante.folio}-${tipo}.${e}` })}>
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="M8 2.5v8m0 0L5 7.5m3 3 3-3M3 13.5h10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Herramienta>
        </div>
      </div>
      <div className="grid flex-1 grid-cols-[minmax(0,1fr)_300px]">
        <div className="relative flex min-h-[360px] items-center justify-center overflow-hidden bg-pista">
          <AnimatePresence mode="wait">
            {!doc.url ? (
              <motion.p key="v" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-60 text-center text-pequeno text-texto-2">
                El aspirante aún no sube este documento.
              </motion.p>
            ) : url.isPending ? (
              <Skeleton key="s" className="h-[300px] w-[260px]" />
            ) : url.isError ? (
              <p className="text-pequeno text-peligro">No se pudo cargar el archivo.</p>
            ) : imagen ? (
              <motion.img
                key={url.data}
                src={url.data}
                alt={DOCUMENTO[tipo]}
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: zoom, rotate: giro }}
                transition={{ type: 'spring', stiffness: 200, damping: 24 }}
                className={cn('max-h-[360px] max-w-[90%] rounded-[4px] bg-white object-contain shadow-tarjeta', zoom > 1 ? 'cursor-zoom-out' : 'cursor-zoom-in')}
                onClick={() => setZoom((z) => (z > 1 ? 1 : 1.8))}
              />
            ) : (
              <motion.iframe key={url.data} initial={{ opacity: 0 }} animate={{ opacity: 1 }} src={url.data} title={DOCUMENTO[tipo]} className="absolute inset-0 size-full bg-white" />
            )}
          </AnimatePresence>
        </div>
        <div className="flex flex-col gap-3 p-5">
          <p className="text-cuerpo-fuerte text-texto">Verifica antes de aceptar</p>
          {VERIFICAR[tipo].map((t, i) => (
            <Casilla key={t} marcada={!!marcas[i]} onCambio={(v) => setMarcas((m) => m.map((x, j) => (j === i ? v : x)))} etiqueta={<span className="text-pequeno">{t}</span>} />
          ))}
          <div className="rounded-control bg-sutil px-3 py-2.5">
            <p className="text-etiqueta text-texto-2">Dato en la solicitud</p>
            <p className="text-pequeno text-texto">{datoSolicitud(tipo, aspirante)}</p>
          </div>
          <span className="flex-1" />
          {doc.estado === 'aceptado' ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 rounded-control bg-exito-fondo px-3 py-2.5 text-pequeno font-semibold text-exito">✓ Documento aceptado</div>
              {editable && (
                <button type="button" className="text-pequeno text-texto-2 hover:text-peligro hover:underline" onClick={onRechazar}>
                  Rechazar de todos modos
                </button>
              )}
            </div>
          ) : doc.estado === 'rechazado' ? (
            <div className="flex flex-col gap-2">
              <div className="rounded-control bg-peligro-fondo px-3 py-2.5 text-pequeno text-peligro">
                <p className="font-semibold">Rechazado · {doc.motivo_rechazo}</p>
                {doc.fecha_limite_correccion && <p>Puede corregirlo hasta el {formato.fecha(doc.fecha_limite_correccion)}.</p>}
              </div>
              {editable && doc.url && (
                <Button variante="secundario" cargando={revisar.isPending} onClick={aceptar}>
                  Aceptar de todos modos
                </Button>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {marcas.some((m) => !m) && doc.url && <p className="text-etiqueta text-texto-2">{marcas.filter(Boolean).length} de {marcas.length} puntos verificados</p>}
              <Button tamano="lg" disabled={!doc.url || !editable} cargando={revisar.isPending} onClick={aceptar}>
                Aceptar documento
              </Button>
              <Button variante="secundario" tamano="lg" disabled={!doc.url || !editable} onClick={onRechazar}>
                Rechazar documento
              </Button>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
