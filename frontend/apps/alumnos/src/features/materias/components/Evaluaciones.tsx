import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import type { Actividad, Curso } from '@kairos/api';
import { Button, Chip, Escalonado, EstadoVacio, aparecer, cn } from '@kairos/ui';
import type { EntregaAlumno } from '../api';
import { detalleActividad, estadoActividad, fechaHora, type EstadoFila } from '../util';

const TEXTO_ACCION: Record<NonNullable<EstadoFila['accion']>, string> = {
  entregar: 'Entregar',
  reemplazar: 'Reemplazar',
  presentar: 'Presentar',
  continuar: 'Continuar',
  ver: 'Ver entrega',
  resultado: 'Resultado',
};

/** Figma "Evaluaciones": tabla con Actividad · Fecha límite · Estado · Calif. · acción. */
export function TablaEvaluaciones({
  curso,
  actividades,
  entregas,
  resaltar,
  onAccion,
}: {
  curso: Pick<Curso, 'ponderacion'>;
  actividades: Actividad[];
  entregas: EntregaAlumno[];
  resaltar?: string | null;
  onAccion: (a: Actividad, accion: NonNullable<EstadoFila['accion']>) => void;
}) {
  const filaResaltada = useRef<HTMLDivElement>(null);
  useEffect(() => {
    filaResaltada.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [resaltar]);

  const tareas = actividades.filter((a) => a.tipo === 'tarea');
  const entregadas = tareas.filter((a) => entregas.some((e) => e.actividad_id._id === a._id && ['entregada', 'calificada'].includes(e.estado))).length;
  const p = curso.ponderacion;

  return (
    <>
      <div className="flex flex-col gap-1">
        <h2 className="text-titulo-tarjeta text-texto">Evaluaciones</h2>
        <p className="text-pequeno text-texto-2">
          Exámenes y tareas · Examen {p.examenes}% · Tareas {p.tareas}%{p.participacion ? ` · Participación ${p.participacion}%` : ''}
        </p>
      </div>
      <div className="w-[732px] overflow-hidden rounded-tarjeta border border-borde bg-superficie shadow-tarjeta">
        <div className="flex gap-3 bg-sutil px-5 py-2.5 text-encabezado-tabla text-texto-2">
          <span className="min-w-0 flex-1">Actividad</span>
          <span className="w-[110px] shrink-0">Fecha límite</span>
          <span className="w-[110px] shrink-0">Estado</span>
          <span className="w-[50px] shrink-0 text-center">Calif.</span>
          <span className="w-[110px] shrink-0" />
        </div>
        {actividades.length === 0 ? (
          <EstadoVacio titulo="Sin actividades todavía" descripcion="Las tareas y exámenes que publique tu docente aparecerán aquí." />
        ) : (
          <Escalonado>
            {actividades.map((a) => {
              const e = estadoActividad(a, entregas);
              const esResaltada = resaltar === a._id;
              return (
                <motion.div
                  key={a._id}
                  ref={esResaltada ? filaResaltada : undefined}
                  variants={aparecer}
                  animate={esResaltada ? { backgroundColor: ['#E1F2EA', '#FFFFFF'] } : undefined}
                  transition={esResaltada ? { duration: 2.2, delay: 0.4 } : undefined}
                  className="flex items-center gap-3 border-t border-borde px-5 py-3.5"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <p className="truncate text-cuerpo-fuerte text-texto">{a.titulo}</p>
                    <p className="truncate text-pequeno text-texto-2">{detalleActividad(a)}</p>
                  </div>
                  <p className="w-[110px] shrink-0 text-pequeno text-texto-2">{fechaHora(a.fecha_limite)}</p>
                  <div className="w-[110px] shrink-0">
                    <Chip estado={e.chip}>{e.texto}</Chip>
                  </div>
                  <p className="w-[50px] shrink-0 text-center text-subtitulo text-texto">{e.calif}</p>
                  <div className="flex h-10 w-[110px] shrink-0 justify-end">
                    {e.accion && (
                      <Button
                        variante={['entregar', 'presentar', 'continuar'].includes(e.accion) ? 'primario' : 'secundario'}
                        className={cn(!['entregar', 'presentar', 'continuar'].includes(e.accion) && 'px-3')}
                        onClick={() => onAccion(a, e.accion!)}
                      >
                        {TEXTO_ACCION[e.accion]}
                      </Button>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </Escalonado>
        )}
        <div className="border-t border-borde bg-sutil px-5 py-3 text-pequeno text-texto-2">
          {entregadas} de {tareas.length} tareas entregadas
        </div>
      </div>
    </>
  );
}
