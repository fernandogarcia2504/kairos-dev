import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { formato, type Alumno } from '@kairos/api';
import { avisar, cn } from '@kairos/ui';
import { useUrlArchivo } from '@/shared/archivos';

export const telefono = (t?: string) => {
  const d = (t ?? '').replace(/\D/g, '');
  return d.length === 10 ? `${d.slice(0, 2)} ${d.slice(2, 6)} ${d.slice(6)}` : t || '—';
};
export const fechaNacimiento = (f?: string) => (f ? formato.fecha(f, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/ de /g, ' ') : '—');
export function domicilio(a: Pick<Alumno, 'expediente'>) {
  const d = a.expediente?.domicilio;
  if (!d) return '—';
  const calle = [d.calle, d.numero_exterior, d.numero_interior && `int. ${d.numero_interior}`].filter(Boolean).join(' ');
  return [calle, d.colonia, d.ciudad ?? d.municipio, d.codigo_postal].filter(Boolean).join(', ') || '—';
}

export function Dato({ etiqueta, children, grande }: { etiqueta: string; children: ReactNode; grande?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <p className="text-pequeno text-texto-2">{etiqueta}</p>
      <div className={cn(grande ? 'text-[22px] leading-[1.2] font-semibold' : 'text-cuerpo-fuerte', 'truncate text-texto')}>{children || '—'}</div>
    </div>
  );
}

export function Caja({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-control bg-sutil px-3.5 py-3">
      <p className="text-pequeno text-texto-2">{etiqueta}</p>
      <p className="truncate text-cuerpo-fuerte text-texto">{children || '—'}</p>
    </div>
  );
}

export function Foto({ alumno, tamano = 110 }: { alumno: Pick<Alumno, 'nombre_completo' | 'documentos'>; tamano?: number }) {
  const ref = alumno.documentos?.find((d) => d.tipo === 'fotografia' && d.estado !== 'rechazado')?.url;
  const url = useUrlArchivo(ref);
  const [lista, setLista] = useState(false);
  return (
    <div className="relative shrink-0 overflow-hidden rounded-full bg-exito-fondo" style={{ width: tamano, height: tamano }}>
      <span className="absolute inset-0 flex items-center justify-center font-semibold text-marca-fuerte" style={{ fontSize: tamano * 0.32 }}>
        {formato.iniciales(alumno.nombre_completo)}
      </span>
      {url.data && <motion.img src={url.data} alt="" onLoad={() => setLista(true)} initial={{ opacity: 0 }} animate={{ opacity: lista ? 1 : 0 }} className="absolute inset-0 size-full object-cover" />}
    </div>
  );
}

export function Identificador({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="flex w-full items-center justify-between rounded-control border border-borde bg-sutil px-4 py-3">
      <div className="flex flex-col gap-0.5">
        <p className="text-etiqueta text-texto-2">{etiqueta}</p>
        <p className="text-subtitulo tracking-[0.06em] text-texto">{valor}</p>
      </div>
      <motion.button
        type="button"
        whileTap={{ scale: 0.88 }}
        aria-label={`Copiar ${etiqueta}`}
        onClick={() =>
          navigator.clipboard.writeText(valor).then(
            () => (setCopiado(true), setTimeout(() => setCopiado(false), 1500)),
            () => avisar.error('No se pudo copiar')
          )
        }
        className="flex size-8 items-center justify-center rounded-[8px] text-texto-2 hover:bg-pista hover:text-texto"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.svg key={String(copiado)} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
            {copiado ? (
              <path d="M4 9.5l3.2 3.2L14 5.5" stroke="#127A5A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            ) : (
              <>
                <rect x="6" y="6" width="8.5" height="8.5" rx="1.6" stroke="currentColor" strokeWidth="1.4" />
                <path d="M11.5 4V3.6A1.6 1.6 0 0 0 9.9 2H4.1A1.6 1.6 0 0 0 2.5 3.6v5.8A1.6 1.6 0 0 0 4.1 11h.4" stroke="currentColor" strokeWidth="1.4" />
              </>
            )}
          </motion.svg>
        </AnimatePresence>
      </motion.button>
    </div>
  );
}
