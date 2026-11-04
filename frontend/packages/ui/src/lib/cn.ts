import clsx, { type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// tailwind-merge debe saber que los estilos de texto del diseño (text-cuerpo, text-chip…) son
// TAMAÑOS de letra y no colores; si no, quitaría `text-texto` al combinarlos.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{ text: ['titulo-pagina', 'titulo-tarjeta', 'subtitulo', 'kpi', 'cuerpo', 'cuerpo-fuerte', 'navegacion', 'boton', 'pequeno', 'etiqueta', 'chip', 'encabezado-tabla'] }],
      shadow: [{ shadow: ['tarjeta', 'modal'] }],
    },
  },
});

/** Une clases y resuelve conflictos (la última gana: `px-7` + `px-6` → `px-6`). */
export const cn = (...v: ClassValue[]) => twMerge(clsx(v));
