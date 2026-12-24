import { useEffect, useState } from 'react';
import type { Aviso, Dia } from '@kairos/api';
import { formato, abrirEnlace, esEnlaceSeguro } from '@kairos/api';
import { Button, Card, FilaLista } from '@kairos/ui';
import { NOMBRE_DIA } from '@/shared/escolar';
import { etiquetaSesion, proximaSesion, salonAbierto } from '../util';

/** Figma "Salón en línea" (tarjeta oscura) + "Avisos del maestro". */
export function SalonEnLinea({ horario, aula }: { horario: { dia: Dia; hora_inicio: string; hora_fin: string }[]; aula?: string }) {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const ses = proximaSesion(horario, ahora);
  const abierto = salonAbierto(ses, ahora) && !!aula;

  return (
    <div className="flex w-full flex-col gap-3.5 rounded-tarjeta bg-sidebar p-[22px]">
      <p className="text-chip text-marca">SALÓN EN LÍNEA</p>
      <div className="flex flex-col gap-1">
        <p className="text-pequeno text-sobre-oscuro-tenue">Próxima sesión</p>
        <p className="text-titulo-tarjeta text-sobre-oscuro">{ses ? etiquetaSesion(ses) : 'Sin horario asignado'}</p>
      </div>
      <Button className="self-start" disabled={!abierto || !esEnlaceSeguro(aula)} onClick={() => abrirEnlace(aula)}>
        {abierto ? 'Entrar al salón' : 'Entrar al salón'}
      </Button>
      <p className="text-etiqueta text-sobre-oscuro-tenue">
        El acceso se abre 10 minutos antes del inicio de la clase. Usa tu cuenta escolar; de otra manera no se permitirá el acceso. La asistencia la registrará el profesor.
      </p>
      {horario.length > 0 && (
        <div className="flex w-full flex-col gap-2 border-t border-sidebar-activo pt-3.5">
          <p className="text-pequeno text-sobre-oscuro-tenue">Horario fijo</p>
          {horario.map((h) => (
            <div key={h.dia + h.hora_inicio} className="flex justify-between text-cuerpo text-sobre-oscuro">
              <span>{NOMBRE_DIA[h.dia]}</span>
              <span>
                {h.hora_inicio} – {h.hora_fin}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AvisosDelMaestro({ avisos, cargando }: { avisos: Aviso[]; cargando?: boolean }) {
  return (
    <Card padding="p-5" className="flex w-full flex-col gap-1">
      <h3 className="text-subtitulo text-texto">Avisos del maestro</h3>
      {!cargando && avisos.length === 0 && <p className="pt-1 text-pequeno text-texto-2">Sin avisos por ahora.</p>}
      {avisos.slice(0, 4).map((a) => (
        <FilaLista key={a._id} className="flex-col items-start gap-0.5 first:mt-2">
          <p className="text-cuerpo-fuerte text-texto">{a.titulo}</p>
          <p className="line-clamp-2 text-pequeno text-texto-2">{a.mensaje}</p>
          <p className="text-etiqueta text-texto-2">{formato.relativo(a.fecha_publicacion ?? a.createdAt)}</p>
        </FilaLista>
      ))}
    </Card>
  );
}
