import { Fragment } from 'react';
import { Link } from 'react-router';

/** "Cursos / 3.er semestre / Grupo 3A" — los elementos con `to` son enlaces. */
export function Migas({ items }: { items: { texto: string; to?: string }[] }) {
  return (
    <nav aria-label="Ruta" className="flex flex-wrap items-center gap-1.5 text-pequeno text-texto-2">
      {items.map((it, i) => (
        <Fragment key={i}>
          {i > 0 && <span aria-hidden>/</span>}
          {it.to ? (
            <Link to={it.to} className="transition-colors hover:text-texto">
              {it.texto}
            </Link>
          ) : (
            <span>{it.texto}</span>
          )}
        </Fragment>
      ))}
    </nav>
  );
}
