import type { Transition, Variants } from 'motion/react';

// Curva y duraciones únicas para que toda la app se mueva igual.
export const ease = [0.22, 1, 0.36, 1] as const;
export const transicion: Transition = { duration: 0.28, ease };
export const transicionRapida: Transition = { duration: 0.18, ease };

/** Entrada/salida de página. */
export const pagina: Variants = {
  inicial: { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: transicion },
  salida: { opacity: 0, y: -6, transition: transicionRapida },
};

/** Contenedor que escalona a sus hijos. */
export const escalonado: Variants = {
  inicial: {},
  visible: { transition: { staggerChildren: 0.045, delayChildren: 0.04 } },
};

/** Hijo de un contenedor escalonado (tarjetas, filas). */
export const aparecer: Variants = {
  inicial: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: transicion },
};

export const fundido: Variants = {
  inicial: { opacity: 0 },
  visible: { opacity: 1, transition: transicionRapida },
  salida: { opacity: 0, transition: transicionRapida },
};

export const modalPanel: Variants = {
  inicial: { opacity: 0, scale: 0.96, y: 12 },
  visible: { opacity: 1, scale: 1, y: 0, transition: { type: 'spring', stiffness: 380, damping: 32 } },
  salida: { opacity: 0, scale: 0.97, y: 8, transition: transicionRapida },
};
