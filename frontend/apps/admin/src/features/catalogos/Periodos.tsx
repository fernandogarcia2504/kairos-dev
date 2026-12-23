// RF24: semestres del ciclo. Generar (Ago–Ene y Feb–Jul), activar un planeado, cerrar el activo
// o pasar al siguiente semestre (cierra el activo y activa el que sigue). RN06: cerrar es irreversible.
import { useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@kairos/api';
import { Alerta, Button, Card, Modal, Select, avisar } from '@kairos/ui';
import { api } from '@/shared/api';

type FilaPeriodo = Record<string, unknown> & { _id: string };
type Accion = { tipo: 'generar' } | { tipo: 'siguiente' } | { tipo: 'activar'; p: FilaPeriodo } | { tipo: 'cerrar'; p: FilaPeriodo };

const anioCiclo = (d = new Date()) => (d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1);
const error = (titulo: string) => (e: unknown) => avisar.error(titulo, e instanceof ApiError ? e.message : (e as Error).message);

export function useAccionPeriodo() {
  const qc = useQueryClient();
  const [accion, setAccion] = useState<Accion | null>(null);
  const [anio, setAnio] = useState(anioCiclo());
  const invalidar = () => qc.invalidateQueries();
  const ejecutar = useMutation({
    mutationFn: (a: Accion) => {
      if (a.tipo === 'generar') return api.post<{ ciclo: string; creados: unknown[] }>('/periodos/generar', { anio });
      if (a.tipo === 'siguiente') return api.post<{ cerrado: { nombre: string }; activo: { nombre: string } }>('/periodos/siguiente');
      if (a.tipo === 'activar') return api.post(`/periodos/${a.p._id}/activar`);
      return api.post(`/periodos/${a.p._id}/cerrar`);
    },
    onSuccess: invalidar,
  });

  const textos: Record<Accion['tipo'], { titulo: string; descripcion: ReactNode; boton: string; peligro?: boolean }> = {
    generar: { titulo: 'Generar semestres del ciclo', descripcion: 'Crea los dos semestres que falten del ciclo elegido: Ago–Ene y Feb–Jul. No duplica los que ya existen. Puedes ajustar las fechas después.', boton: 'Generar' },
    siguiente: {
      titulo: 'Pasar al siguiente semestre',
      descripcion: 'Se cierra el periodo activo y se activa el siguiente (si no existe, se crea). Al cerrar se calculan las calificaciones finales y el periodo queda solo como histórico: no se puede reabrir ni editar.',
      boton: 'Cerrar y pasar al siguiente',
      peligro: true,
    },
    activar: { titulo: 'Activar periodo', descripcion: 'Será el periodo actual: el que ven docentes y estudiantes como "ciclo actual".', boton: 'Activar' },
    cerrar: {
      titulo: 'Cerrar periodo',
      descripcion: 'Se calculan las calificaciones finales y el periodo queda solo como histórico: no se puede reabrir ni editar. Después activa el siguiente.',
      boton: 'Cerrar periodo',
      peligro: true,
    },
  };

  const t = accion ? textos[accion.tipo] : null;
  const nombre = accion && 'p' in accion ? String(accion.p.nombre) : null;
  const modal = (
    <Modal
      abierto={!!accion}
      onCerrar={() => setAccion(null)}
      titulo={t ? `${t.titulo}${nombre ? `: ${nombre}` : ''}` : ''}
      descripcion={t?.descripcion}
      ancho={500}
      pie={
        <>
          <Button variante="secundario" onClick={() => setAccion(null)}>
            Cancelar
          </Button>
          <Button
            variante={t?.peligro ? 'peligro' : 'primario'}
            cargando={ejecutar.isPending}
            onClick={() =>
              accion &&
              ejecutar.mutate(accion, {
                onSuccess: (r) => {
                  if (accion.tipo === 'generar') {
                    const g = r as { ciclo: string; creados: unknown[] };
                    avisar.exito(g.creados.length ? `Ciclo ${g.ciclo}: ${g.creados.length} semestre(s) creado(s)` : `El ciclo ${g.ciclo} ya tenía sus semestres`);
                  } else if (accion.tipo === 'siguiente') {
                    const s = r as { cerrado: { nombre: string }; activo: { nombre: string } };
                    avisar.exito('Cambio de semestre listo', `${s.cerrado.nombre} cerrado · ${s.activo.nombre} activo`);
                  } else avisar.exito(accion.tipo === 'activar' ? 'Periodo activado' : 'Periodo cerrado');
                  setAccion(null);
                },
                onError: error('No se pudo completar'),
              })
            }
          >
            {t?.boton}
          </Button>
        </>
      }
    >
      {accion?.tipo === 'generar' && (
        <label className="flex items-center gap-3">
          <span className="text-cuerpo-fuerte text-texto">Ciclo</span>
          <Select value={anio} onChange={(e) => setAnio(Number(e.target.value))}>
            {[anioCiclo() - 1, anioCiclo(), anioCiclo() + 1].map((a) => (
              <option key={a} value={a}>
                {a}–{a + 1}
              </option>
            ))}
          </Select>
        </label>
      )}
    </Modal>
  );
  return { abrir: setAccion, modal };
}

export function accionesFilaPeriodo(f: FilaPeriodo, a: ReturnType<typeof useAccionPeriodo>) {
  if (f.estado === 'planeado') return [{ texto: 'Activar', onClick: () => a.abrir({ tipo: 'activar', p: f }) }];
  if (f.estado === 'activo') return [{ texto: 'Cerrar periodo', peligro: true, onClick: () => a.abrir({ tipo: 'cerrar', p: f }) }];
  return [];
}

/** Barra de la pestaña Periodos: periodo actual y acciones de cambio de semestre. */
export function AccionesPeriodos({ periodos }: { periodos: FilaPeriodo[] }) {
  const a = useAccionPeriodo();
  const activo = periodos.find((p) => p.estado === 'activo');
  const ciclo = `${anioCiclo()}–${anioCiclo() + 1}`;
  const faltaCiclo = !periodos.some((p) => p.ciclo === ciclo);
  return (
    <>
      <Card padding="p-5" className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-pequeno text-texto-2">Periodo actual</p>
          <p className="text-subtitulo text-texto">{activo ? String(activo.nombre) : 'Ninguno activo'}</p>
        </div>
        <div className="flex shrink-0 gap-3">
          <Button variante="secundario" onClick={() => a.abrir({ tipo: 'generar' })}>
            Generar semestres
          </Button>
          <Button disabled={!activo} onClick={() => a.abrir({ tipo: 'siguiente' })}>
            Pasar al siguiente semestre
          </Button>
        </div>
      </Card>
      {faltaCiclo && <Alerta tipo="info">Aún no existen los semestres del ciclo {ciclo}. Usa “Generar semestres”.</Alerta>}
      {a.modal}
    </>
  );
}
