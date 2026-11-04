import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { formato, subirArchivo, type PropositoArchivo } from '@kairos/api';
import { cn } from '@kairos/ui';
import { api } from '@/shared/api';

export interface Adjunto {
  nombre: string;
  url?: string;
  tamano?: number;
  progreso?: number;
  error?: string;
}

const COLORES: Record<string, string> = {
  pdf: 'bg-peligro-fondo text-peligro',
  docx: 'bg-info-fondo text-info',
  doc: 'bg-info-fondo text-info',
  pptx: 'bg-advertencia-fondo text-advertencia',
  xlsx: 'bg-exito-fondo text-exito',
};
export const extension = (n: string) => n.split('.').pop()?.toLowerCase() ?? '';

/** Icono cuadrado con la extensión ("PDF", "DOCX") como en el diseño. */
export function IconoArchivo({ nombre, className }: { nombre: string; className?: string }) {
  const ext = extension(nombre);
  return (
    <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-[8px] text-[10px] font-bold uppercase', COLORES[ext] ?? 'bg-neutro-fondo text-neutro', className)}>
      {ext.slice(0, 4) || 'ARCH'}
    </span>
  );
}

/** "Arrastra o elige archivos" + tarjetas de los archivos (varios), subiendo a S3 en paralelo. */
export function Adjuntos({
  valor,
  onCambio,
  proposito,
  refArchivo,
  accept = '.pdf,.docx,.pptx,.xlsx,.jpg,.jpeg,.png,.zip',
  ayuda = 'PDF, DOCX, PPTX, XLSX, imágenes o ZIP · hasta 50 MB',
  maximo = 10,
}: {
  valor: Adjunto[];
  onCambio: (f: (prev: Adjunto[]) => Adjunto[]) => void;
  proposito: PropositoArchivo;
  refArchivo: string;
  accept?: string;
  ayuda?: string;
  maximo?: number;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [encima, setEncima] = useState(false);

  async function subir(files: FileList | null) {
    if (!files) return;
    for (const f of [...files].slice(0, Math.max(0, maximo - valor.length))) {
      if (f.size > 50 * 1048576) {
        onCambio((p) => [...p, { nombre: f.name, tamano: f.size, error: 'Pesa más de 50 MB' }]);
        continue;
      }
      onCambio((p) => [...p, { nombre: f.name, tamano: f.size, progreso: 0 }]);
      const actualizar = (d: Partial<Adjunto>) => onCambio((p) => p.map((x) => (x.nombre === f.name && !x.url ? { ...x, ...d } : x)));
      subirArchivo(api, f, {
        proposito,
        ref: refArchivo,
        onProgreso: (progreso) => actualizar({ progreso }),
      })
        .then((url) => actualizar({ url, progreso: undefined }))
        .catch((e: Error) => actualizar({ error: e.message, progreso: undefined }));
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => (e.preventDefault(), setEncima(true))}
        onDragLeave={() => setEncima(false)}
        onDrop={(e) => (e.preventDefault(), setEncima(false), subir(e.dataTransfer.files))}
        className={cn(
          'flex min-h-[46px] w-full flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-control px-3 py-2 border-[1.5px] border-dashed text-cuerpo-fuerte text-texto transition-colors',
          encima ? 'border-marca bg-exito-fondo/50' : 'border-borde-fuerte bg-sutil hover:border-marca'
        )}
      >
        <svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden>
          <path d="M9 12V3.5M5.5 7 9 3.5 12.5 7M3.5 14.5h11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {encima ? 'Suelta los archivos aquí' : 'Arrastra o elige archivos'}
        <span className="text-pequeno font-normal text-texto-2">{ayuda}</span>
      </button>
      <input ref={input} type="file" multiple hidden accept={accept} onChange={(e) => (subir(e.target.files), (e.target.value = ''))} />
      {valor.length > 0 && (
        <div className="grid grid-cols-2 gap-2.5">
          <AnimatePresence initial={false}>
            {valor.map((a, i) => (
              <motion.div
                key={a.nombre + i}
                layout
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                className={cn('relative flex items-center gap-3 overflow-hidden rounded-control border px-3 py-2.5', a.error ? 'border-peligro bg-peligro-fondo/40' : 'border-borde bg-superficie')}
              >
                <IconoArchivo nombre={a.nombre} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-cuerpo-fuerte text-texto">{a.nombre}</p>
                  <p className={cn('text-etiqueta', a.error ? 'text-peligro' : 'text-texto-2')}>
                    {a.error ?? (a.progreso !== undefined ? `Subiendo ${a.progreso}%` : `${a.tamano ? `${formato.tamanoArchivo(a.tamano)} · ` : ''}subido`)}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Quitar ${a.nombre}`}
                  onClick={() => onCambio((p) => p.filter((_, j) => j !== i))}
                  className="flex size-7 items-center justify-center rounded-[6px] text-texto-2 hover:bg-pagina hover:text-texto"
                >
                  ✕
                </button>
                {a.progreso !== undefined && <motion.span className="absolute bottom-0 left-0 h-0.5 bg-marca" animate={{ width: `${a.progreso}%` }} />}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
