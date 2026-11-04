import { Encabezado } from './secciones/Encabezado';
import { Hero } from './secciones/Hero';
import { Modelo } from './secciones/Modelo';
import { Proceso } from './secciones/Proceso';
import { Registro } from './secciones/Registro';
import { Preguntas } from './secciones/Preguntas';
import { Pie } from './secciones/Pie';

export default function InicioPage() {
  return (
    <div className="min-h-screen bg-pagina">
      <Encabezado />
      <main>
        <Hero />
        <Modelo />
        <Proceso />
        <Registro />
        <Preguntas />
      </main>
      <Pie />
    </div>
  );
}
