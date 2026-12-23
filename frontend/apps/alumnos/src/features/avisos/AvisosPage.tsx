import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { formato, nombreDeRef, type Aviso } from '@kairos/api';
import { Card, Chip, EncabezadoPagina, EstadoError, EstadoVacio, Pagina, Skeleton, aparecer, cn, type EstadoChip } from '@kairos/ui';
import { abrir, useUrlArchivo } from '@/shared/archivos';
import { useEnterado, useMisAvisos } from './api';

const PRIORIDAD: Record<Aviso['prioridad'], { texto: string; chip: EstadoChip }> = {
  alta: { texto: 'Urgente', chip: 'peligro' },
  media: { texto: 'Importante', chip: 'advertencia' },
  informativo: { texto: 'Informativo', chip: 'info' },
};

const ALCANCE: Partial<Record<Aviso['destinatarios']['alcance'], string>> = {
  grupo: 'Para tu grupo',
  curso: 'De tu maestro',
  periodo: 'Para tu periodo',
  semestre: 'Para tu semestre',
  nuevo_ingreso: 'Nuevo ingreso',
  egresados: 'Egresados',
};

function Imagen({ refArchivo, alt }: { refArchivo: string; alt: string }) {
  const url = useUrlArchivo(refArchivo);
  const [cargada, setCargada] = useState(false);
  if (url.isError) return null;
  return (
    <div className="relative h-[315px] w-full overflow-hidden rounded-control bg-pista">
      {(!url.data || !cargada) && <Skeleton className="absolute inset-0 rounded-control" />}
      {url.data && (
        <motion.img
          src={url.data}
          alt={alt}
          loading="lazy"
          onLoad={() => setCargada(true)}
          initial={{ opacity: 0, scale: 1.02 }}
          animate={cargada ? { opacity: 1, scale: 1 } : {}}
          transition={{ duration: 0.4 }}
          className="absolute inset-0 size-full object-cover"
        />
      )}
    </div>
  );
}

function Enterado({ aviso }: { aviso: Aviso }) {
  const enterado = useEnterado();
  const activo = !!aviso.yo_enterado;
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.95 }}
      aria-pressed={activo}
      onClick={() => enterado.mutate({ id: aviso._id, marcar: !activo })}
      className={cn(
        'flex items-center gap-2.5 rounded-full border py-1.5 pr-3.5 pl-2.5 transition-colors',
        activo ? 'border-marca bg-exito-fondo' : 'border-borde bg-superficie hover:bg-sutil'
      )}
    >
      <motion.svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden animate={activo ? { scale: [1, 1.35, 1] } : { scale: 1 }} transition={{ duration: 0.35 }}>
        <path d="M4 9.5l3.2 3.2L14 5.5" stroke="#127A5A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </motion.svg>
      <span className="relative inline-flex min-w-[1ch] justify-center overflow-hidden text-cuerpo-fuerte text-texto">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={aviso.total_enterados ?? 0} initial={{ y: activo ? 12 : -12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: activo ? -12 : 12, opacity: 0 }} transition={{ duration: 0.2 }}>
            {aviso.total_enterados ?? 0}
          </motion.span>
        </AnimatePresence>
      </span>
      <span className={cn('text-pequeno', activo ? 'font-semibold text-exito' : 'text-texto-2')}>{activo ? 'Enterado' : 'Reaccionar de enterado'}</span>
    </motion.button>
  );
}

function TarjetaAviso({ aviso }: { aviso: Aviso }) {
  const p = PRIORIDAD[aviso.prioridad];
  const origen = ALCANCE[aviso.destinatarios.alcance];
  return (
    <Card variants={aparecer} padding="p-6" className="flex w-full max-w-[607px] flex-col items-start gap-4">
      <div className="flex w-full items-center justify-between gap-3">
        <Chip estado={p.chip}>{p.texto}</Chip>
        <span className="text-etiqueta text-texto-2" title={formato.fechaLarga(aviso.fecha_publicacion ?? aviso.createdAt)}>
          {origen && `${origen} · `}
          {formato.relativo(aviso.fecha_publicacion ?? aviso.createdAt)}
        </span>
      </div>
      <h2 className="text-subtitulo text-texto">{aviso.titulo}</h2>
      <p className="text-cuerpo whitespace-pre-line text-texto-2">{aviso.mensaje}</p>
      {aviso.imagen_url && <Imagen refArchivo={aviso.imagen_url} alt={aviso.titulo} />}
      {aviso.adjuntos.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {aviso.adjuntos.map((a) => (
            <button
              key={a.url}
              type="button"
              onClick={() => abrir(a.url, { descargar: true, nombre: a.nombre })}
              className="flex items-center gap-2 rounded-control border border-borde px-3 py-2 text-pequeno text-texto transition-colors hover:bg-sutil"
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
                <path d="M7 2v7m0 0L4 6m3 3 3-3M2.5 11.5h9" stroke="#5C625E" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {a.nombre || nombreDeRef(a.url)}
            </button>
          ))}
        </div>
      )}
      <Enterado aviso={aviso} />
    </Card>
  );
}

export default function AvisosPage() {
  const avisos = useMisAvisos();
  return (
    <Pagina>
      <EncabezadoPagina titulo="Avisos" />
      <div className="flex w-full flex-col items-center gap-4">
        {avisos.isPending ? (
          [0, 1].map((i) => (
            <div key={i} className="flex w-full max-w-[607px] flex-col gap-4 rounded-tarjeta border border-borde bg-superficie p-6 shadow-tarjeta">
              <Skeleton className="h-6 w-20 rounded-full" />
              <Skeleton className="h-5 w-4/5" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-[315px] w-full rounded-control" />
            </div>
          ))
        ) : avisos.isError ? (
          <EstadoError className="w-full max-w-[607px]" onReintentar={() => avisos.refetch()} />
        ) : avisos.data.length === 0 ? (
          <EstadoVacio className="w-full max-w-[607px]" titulo="Sin avisos por ahora" descripcion="Cuando Control Escolar o tus maestros publiquen algo, lo verás aquí." />
        ) : (
          <motion.div initial="inicial" animate="visible" variants={{ visible: { transition: { staggerChildren: 0.06 } } }} className="flex w-full flex-col items-center gap-4">
            {avisos.data.map((a) => (
              <TarjetaAviso key={a._id} aviso={a} />
            ))}
          </motion.div>
        )}
      </div>
    </Pagina>
  );
}
