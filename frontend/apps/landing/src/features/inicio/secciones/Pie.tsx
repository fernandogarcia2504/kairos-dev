import { Link } from 'react-router';
import { Logo } from '@kairos/ui';
import { ESCUELA } from '@/shared/config';

export function Pie() {
  return (
    <footer className="bg-sidebar py-12">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-4 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <Logo tamano={44} />
          <div>
            <p className="text-cuerpo-fuerte text-sobre-oscuro">{ESCUELA.nombre}</p>
            <p className="text-pequeno text-sobre-oscuro-tenue">{ESCUELA.ciclo}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-8 gap-y-3 text-pequeno text-sobre-oscuro-tenue">
          <a href={ESCUELA.portalAlumnos} className="hover:text-sobre-oscuro">
            Portal de alumnos
          </a>
          <Link to="/aviso-de-privacidad" className="hover:text-sobre-oscuro">
            Aviso de privacidad
          </Link>
          <span>Control Escolar · {ESCUELA.telefono}</span>
          <span>© {new Date().getFullYear()}</span>
        </div>
      </div>
    </footer>
  );
}
