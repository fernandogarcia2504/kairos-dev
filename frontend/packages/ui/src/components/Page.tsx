import type { ReactNode } from 'react';
import { motion, type HTMLMotionProps } from 'motion/react';
import { cn } from '../lib/cn';
import { escalonado, pagina } from '../motion/presets';

/** Contenedor de página con animación de entrada/salida. Sus <Card> aparecen escalonadas. */
export function Pagina({ className, children, ...rest }: HTMLMotionProps<'main'>) {
  return (
    <motion.main
      variants={pagina}
      initial="inicial"
      animate="visible"
      exit="salida"
      className={cn('flex min-w-0 flex-1 flex-col gap-6 px-4 pt-10 pb-12', className)}
      {...rest}
    >
      {children}
    </motion.main>
  );
}

/** Agrupa tarjetas/filas para que aparezcan una tras otra. */
export function Escalonado({ className, ...rest }: HTMLMotionProps<'div'>) {
  return <motion.div variants={escalonado} initial="inicial" animate="visible" className={className} {...rest} />;
}

/**
 * Encabezado de página. Sin barra oscura: título 23 Bold sobre el fondo.
 * `resaltado` pinta una parte en verde ("Hola, *Fernando*"); `migas` muestra la ruta ("Cursos / 3.er semestre").
 */
export function EncabezadoPagina({
  titulo,
  resaltado,
  subtitulo,
  migas,
  acciones,
  className,
}: {
  titulo: ReactNode;
  resaltado?: ReactNode;
  subtitulo?: ReactNode;
  migas?: ReactNode;
  acciones?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn('flex w-full items-end gap-4', className)}>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        {migas && <div className="text-pequeno text-texto-2">{migas}</div>}
        <h1 className="text-titulo-pagina text-texto">
          {titulo}
          {resaltado && <span className="text-marca">{resaltado}</span>}
        </h1>
        {subtitulo && <div className="text-cuerpo text-texto-2">{subtitulo}</div>}
      </div>
      {acciones && <div className="flex shrink-0 items-center gap-3">{acciones}</div>}
    </header>
  );
}
