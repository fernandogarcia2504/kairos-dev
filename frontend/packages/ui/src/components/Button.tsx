import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { cn } from '../lib/cn';
import { Spinner } from './Spinner';

type Variante = 'primario' | 'secundario' | 'marca' | 'peligro' | 'fantasma';
type Tamano = 'sm' | 'md' | 'lg';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onDrag' | 'onDragStart' | 'onDragEnd' | 'onAnimationStart'> {
  variante?: Variante;
  tamano?: Tamano;
  ancho?: boolean;
  cargando?: boolean;
  icono?: ReactNode;
}

// Figma "Botón": Primario = verde fuerte; Secundario = blanco con borde. Alto 40 (sm 34 en filas, lg 44 en formularios).
const variantes: Record<Variante, string> = {
  primario: 'bg-marca-fuerte text-sobre-color hover:bg-[#0f6a4e]',
  marca: 'bg-marca text-sobre-color hover:bg-marca-fuerte',
  secundario: 'bg-superficie text-texto border border-borde hover:bg-sutil hover:border-borde-fuerte',
  peligro: 'bg-peligro text-sobre-color hover:bg-[#82271a]',
  fantasma: 'bg-transparent text-marca-fuerte hover:bg-exito-fondo',
};
const tamanos: Record<Tamano, string> = { sm: 'h-[34px] px-4', md: 'h-10 px-4', lg: 'h-11 px-4' };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variante = 'primario', tamano = 'md', ancho, cargando, icono, className, children, disabled, type = 'button', ...rest },
  ref
) {
  return (
    <motion.button
      ref={ref}
      type={type}
      whileTap={disabled || cargando ? undefined : { scale: 0.98 }}
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center gap-2 rounded-control text-boton whitespace-nowrap transition-colors duration-150 disabled:opacity-60',
        variantes[variante],
        tamanos[tamano],
        ancho && 'w-full',
        className
      )}
      {...rest}
    >
      <span className={cn('inline-flex items-center gap-2', cargando && 'invisible')}>
        {icono}
        {children}
      </span>
      {cargando && (
        <span className="absolute inset-0 flex items-center justify-center">
          <Spinner />
        </span>
      )}
    </motion.button>
  );
});

/** Acción de texto verde ("Ver calendario", "Entregar", "Ver todos"). */
export function TextoAccion({ className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn('text-cuerpo-fuerte text-marca-fuerte whitespace-nowrap underline-offset-4 hover:underline disabled:opacity-50', className)}
      {...rest}
    />
  );
}
