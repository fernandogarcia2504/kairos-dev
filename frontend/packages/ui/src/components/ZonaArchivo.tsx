import { useRef, useState, type DragEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '../lib/cn';
import { ProgressBar } from './ProgressBar';

export interface EstadoSubida {
  nombre?: string;
  tamano?: number;
  progreso?: number; // 0–100 mientras sube
  listo?: boolean;
  error?: string;
}

const tam = (b?: number) => (b == null ? '' : b < 1048576 ? `${Math.round(b / 1024)} KB` : `${(b / 1048576).toFixed(1)} MB`);

/**
 * Zona "Arrastra o elige el archivo" con estados: vacío → arrastrando → subiendo (barra) → listo / error.
 * No sube por sí sola: avisa con `onArchivo` y la app hace la subida (S3) actualizando `estado`.
 */
export function ZonaArchivo({
  onArchivo,
  estado,
  accept,
  maxMb,
  texto = 'Arrastra o elige el archivo',
  ayuda,
  deshabilitado,
  compacta,
  centrada,
  className,
}: {
  onArchivo: (f: File) => void;
  estado?: EstadoSubida;
  accept?: string;
  maxMb?: number;
  texto?: string;
  ayuda?: string;
  deshabilitado?: boolean;
  compacta?: boolean;
  /** Variante del registro (Figma "Zona de carga"): 52 px, ícono + texto centrados mientras está vacía. */
  centrada?: boolean;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [encima, setEncima] = useState(false);
  const [errorLocal, setErrorLocal] = useState<string>();
  const subiendo = estado?.progreso !== undefined && !estado.listo && !estado.error;
  const error = errorLocal ?? estado?.error;

  function elegir(f?: File | null) {
    if (!f) return;
    if (maxMb && f.size > maxMb * 1048576) {
      setErrorLocal(`El archivo pesa ${tam(f.size)}; el máximo es ${maxMb} MB.`);
      return;
    }
    setErrorLocal(undefined);
    onArchivo(f);
  }

  const soltar = (e: DragEvent) => {
    e.preventDefault();
    setEncima(false);
    if (!deshabilitado && !subiendo) elegir(e.dataTransfer.files?.[0]);
  };

  const vacia = !estado?.nombre && !error;
  if (centrada && vacia)
    return (
      <div className={cn('flex w-full flex-col gap-2', className)}>
        <motion.button
          type="button"
          disabled={deshabilitado}
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setEncima(true);
          }}
          onDragLeave={() => setEncima(false)}
          onDrop={soltar}
          animate={{ scale: encima ? 1.015 : 1 }}
          whileTap={{ scale: 0.99 }}
          className={cn(
            'flex h-[52px] w-full items-center justify-center gap-2 rounded-control border-[1.5px] border-dashed text-cuerpo-fuerte text-texto transition-colors duration-150',
            encima ? 'border-marca bg-exito-fondo/50' : 'border-borde-fuerte bg-sutil hover:border-marca hover:bg-exito-fondo/30',
            deshabilitado && 'cursor-not-allowed opacity-60'
          )}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
            <path d="M9 12V3.5M5.5 7 9 3.5 12.5 7M3.5 14.5h11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {encima ? 'Suelta el archivo aquí' : texto}
        </motion.button>
        {ayuda && <p className="text-etiqueta text-texto-2">{ayuda}</p>}
        <input ref={input} type="file" hidden accept={accept} onChange={(e) => (elegir(e.target.files?.[0]), (e.target.value = ''))} />
      </div>
    );

  return (
    <div className={cn('flex w-full flex-col gap-2', className)}>
      <motion.button
        type="button"
        disabled={deshabilitado || subiendo}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setEncima(true);
        }}
        onDragLeave={() => setEncima(false)}
        onDrop={soltar}
        animate={{ scale: encima ? 1.01 : 1 }}
        className={cn(
          'flex w-full items-center gap-3.5 rounded-[12px] border border-dashed text-left transition-colors duration-150',
          compacta ? 'px-4 py-3' : 'px-5 py-4',
          error ? 'border-peligro bg-peligro-fondo/40' : estado?.listo ? 'border-marca bg-exito-fondo/60 border-solid' : encima ? 'border-marca bg-exito-fondo/50' : 'border-borde-fuerte bg-sutil hover:border-marca',
          (deshabilitado || subiendo) && 'cursor-default'
        )}
      >
        <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-control', estado?.listo ? 'bg-marca text-white' : 'bg-superficie text-texto-2 border border-borde')}>
          {estado?.listo ? (
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="M3 8.5L6.5 12L13 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="M8 11V3M4.8 6.2 8 3l3.2 3.2M3 13h10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-cuerpo-fuerte text-texto">{estado?.nombre ?? texto}</span>
          <span className="truncate text-etiqueta text-texto-2">
            {subiendo ? `Subiendo… ${estado?.progreso}%` : estado?.listo ? `${tam(estado.tamano)} · subido · haz clic para cambiarlo` : ayuda}
          </span>
        </span>
      </motion.button>
      <AnimatePresence>
        {subiendo && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            <ProgressBar valor={estado?.progreso ?? 0} alto={6} />
          </motion.div>
        )}
        {error && (
          <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="alert" className="text-etiqueta text-peligro">
            {error}
          </motion.p>
        )}
      </AnimatePresence>
      <input ref={input} type="file" hidden accept={accept} onChange={(e) => (elegir(e.target.files?.[0]), (e.target.value = ''))} />
    </div>
  );
}
