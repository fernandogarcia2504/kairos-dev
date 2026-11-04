import { cn } from '@kairos/ui';
import { useUrlArchivo } from './archivos';

// Paletas suaves para materias sin imagen (se elige por el nombre, siempre la misma para cada materia)
const PALETAS = [
  ['#159A72', '#2C3D38'],
  ['#264C8F', '#1F2421'],
  ['#7A4F08', '#2C3D38'],
  ['#127A5A', '#264C8F'],
  ['#9A2F1C', '#202625'],
  ['#3E4541', '#159A72'],
];
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Imagen de la tarjeta de materia. Si la materia no tiene imagen, genera una portada con sus colores. */
export function Portada({ imagen, nombre, className }: { imagen?: string; nombre: string; className?: string }) {
  const url = useUrlArchivo(imagen);
  const [a, b] = PALETAS[hash(nombre) % PALETAS.length];
  const iniciales = nombre
    .replace(/\b(y|de|del|la|el)\b/gi, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('');
  return (
    <div className={cn('relative overflow-hidden bg-pista', className)}>
      {imagen && url.data ? (
        <img src={url.data} alt="" className="absolute inset-0 size-full object-cover" loading="lazy" />
      ) : (
        <div className="absolute inset-0 flex items-end p-4" style={{ background: `linear-gradient(135deg, ${a} 0%, ${b} 100%)` }}>
          <span className="text-[44px] leading-none font-bold text-white/25">{iniciales}</span>
        </div>
      )}
    </div>
  );
}
