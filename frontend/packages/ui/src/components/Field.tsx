import { forwardRef, useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '../lib/cn';

const control =
  'w-full rounded-control border bg-superficie px-3.5 text-cuerpo text-texto placeholder:text-texto-2 transition-[border-color,box-shadow] duration-150 outline-none focus:border-marca focus:shadow-[0_0_0_3px_rgb(21_154_114/0.15)] disabled:bg-sutil disabled:text-texto-2';
const estadoBorde = (error?: boolean) => (error ? 'border-peligro focus:border-peligro focus:shadow-[0_0_0_3px_rgb(154_47_28/0.12)]' : 'border-borde');

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { error?: boolean }>(function Input(
  { className, error, ...rest },
  ref
) {
  return <input ref={ref} aria-invalid={error || undefined} className={cn(control, 'h-11', estadoBorde(error), className)} {...rest} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { error?: boolean }>(function Select(
  { className, error, children, ...rest },
  ref
) {
  return (
    <div className="relative w-full">
      <select ref={ref} aria-invalid={error || undefined} className={cn(control, 'h-11 appearance-none pr-9', estadoBorde(error), className)} {...rest}>
        {children}
      </select>
      <svg className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-texto-2" width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
        <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { error?: boolean }>(function Textarea(
  { className, error, ...rest },
  ref
) {
  return <textarea ref={ref} aria-invalid={error || undefined} className={cn(control, 'min-h-24 py-3', estadoBorde(error), className)} {...rest} />;
});

/** Etiqueta + control + ayuda + error animado. El control recibe el id vía render prop. */
export function Campo({
  etiqueta,
  ayuda,
  error,
  className,
  children,
  opcional,
}: {
  etiqueta: ReactNode;
  ayuda?: ReactNode;
  error?: string;
  className?: string;
  opcional?: boolean;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={cn('flex w-full flex-col gap-2', className)}>
      <label htmlFor={id} className="text-cuerpo-fuerte text-texto">
        {etiqueta}
        {opcional && <span className="font-normal text-texto-2"> (opcional)</span>}
      </label>
      {children(id)}
      <AnimatePresence initial={false} mode="wait">
        {error ? (
          <motion.p key="e" role="alert" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-etiqueta text-peligro">
            {error}
          </motion.p>
        ) : ayuda ? (
          <motion.p key="a" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-etiqueta text-texto-2">
            {ayuda}
          </motion.p>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/** Opción tipo "chip seleccionable" (Hombre / Mujer, Pública / Privada…). */
export function OpcionSegmento({ activo, children, className, ...rest }: { activo: boolean; children: ReactNode } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'>) {
  return (
    <button
      type="button"
      aria-pressed={activo}
      className={cn(
        'h-11 flex-1 rounded-control border px-4 text-cuerpo transition-colors duration-150',
        activo ? 'border-marca bg-exito-fondo text-exito font-semibold' : 'border-borde bg-superficie text-texto hover:border-borde-fuerte',
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

/**
 * Figma "Opciones" (registro): caja con borde y la opción activa en una pastilla oscura que se desliza.
 * Ej. Hombre / Mujer, Pública / Privada, Madre / Padre / Tutor legal.
 */
export function SelectorOpciones<T extends string>({
  opciones,
  valor,
  onCambio,
  error,
  id,
  className,
}: {
  opciones: { valor: T; texto: ReactNode }[];
  valor?: T | null;
  onCambio: (v: T) => void;
  error?: boolean;
  id?: string;
  className?: string;
}) {
  const grupo = useId();
  return (
    <div
      id={id}
      role="radiogroup"
      aria-invalid={error || undefined}
      className={cn('flex h-11 w-full gap-1 rounded-control border bg-superficie p-1', error ? 'border-peligro' : 'border-borde', className)}
    >
      {opciones.map((o) => {
        const activo = o.valor === valor;
        return (
          <button
            key={o.valor}
            type="button"
            role="radio"
            aria-checked={activo}
            onClick={() => onCambio(o.valor)}
            className={cn('relative flex h-full flex-1 items-center justify-center rounded-[7px] text-cuerpo transition-colors', activo ? 'font-semibold text-sobre-oscuro' : 'text-texto hover:bg-sutil')}
          >
            {activo && <motion.span layoutId={`pastilla-${grupo}`} className="absolute inset-0 rounded-[7px] bg-sidebar" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <span className="relative">{o.texto}</span>
          </button>
        );
      })}
    </div>
  );
}
