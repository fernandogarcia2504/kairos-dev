// HU20 · RF10 · RN04: Control Escolar revisa solicitudes de reinscripción, aprueba o rechaza, y registra al alumno en un grupo del periodo destino.
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, formato, type EstadoReinscripcion, type Reinscripcion } from '@kairos/api';
import { Alerta, Button, Card, Chip, EncabezadoPagina, EncabezadoTabla, EstadoError, EstadoVacio, Modal, Pagina, Segmentado, Select, Skeleton, Textarea, avisar, type EstadoChip } from '@kairos/ui';
import { api } from '@/shared/api';
import { useGrupos, type Pagina as P } from '@/shared/catalogos';
import { nombreNivel } from '@/shared/escolar';

const ESTADO: Record<EstadoReinscripcion, { t: string; c: EstadoChip }> = {
  solicitada: { t: 'Por revisar', c: 'advertencia' },
  aprobada: { t: 'Aprobada · sin grupo', c: 'info' },
  rechazada: { t: 'Rechazada', c: 'peligro' },
  registrada: { t: 'Registrada', c: 'exito' },
  cancelada: { t: 'Cancelada', c: 'neutro' },
};
type Filtro = EstadoReinscripcion | 'todas';

const obj = <T extends object>(x: unknown): T | null => (x && typeof x === 'object' ? (x as T) : null);
const alumnoDe = (r: Reinscripcion) => obj<{ _id: string; nombre_completo: string; matricula?: string; academico?: { nivel_actual?: number } }>(r.alumno_id);
const periodoDe = (r: Reinscripcion) => obj<{ _id: string; nombre: string }>(r.periodo_destino_id);
const grupoDe = (r: Reinscripcion) => obj<{ _id: string; nombre: string }>(r.grupo_id);

function useInvalidar() {
  const qc = useQueryClient();
  return () => (qc.invalidateQueries({ queryKey: ['reinscripciones'] }), qc.invalidateQueries({ queryKey: ['reinscripcion'] }), qc.invalidateQueries({ queryKey: ['alumnos'] }));
}

function ModalReinscripcion({ id, onCerrar }: { id: string | null; onCerrar: () => void }) {
  const q = useQuery({ queryKey: ['reinscripcion', id], enabled: !!id, queryFn: () => api.get<Reinscripcion>(`/reinscripciones/${id}`) });
  const inv = useInvalidar();
  const revisar = useMutation({ mutationFn: (d: { decision: 'aprobar' | 'rechazar'; motivo?: string }) => api.patch<Reinscripcion>(`/reinscripciones/${id}/revisar`, d), onSuccess: inv });
  const registrar = useMutation({ mutationFn: (grupo_id: string) => api.post<Reinscripcion>(`/reinscripciones/${id}/registrar`, { grupo_id }), onSuccess: inv });
  const r = q.data;
  const periodo = r ? periodoDe(r) : null;
  const grupos = useGrupos(periodo?._id);
  const [motivo, setMotivo] = useState('');
  const [grupo, setGrupo] = useState('');
  useEffect(() => (setMotivo(''), setGrupo('')), [id]);

  const error = (titulo: string) => (e: unknown) => {
    const extra = e instanceof ApiError && Array.isArray(e.detalles) ? e.detalles.filter((x) => typeof x === 'string').join(' · ') : undefined;
    avisar.error(titulo, extra ?? (e as Error).message);
  };
  const v = r?.verificacion_actual;
  const alumno = r ? alumnoDe(r) : null;

  return (
    <Modal
      abierto={!!id}
      onCerrar={onCerrar}
      titulo="Solicitud de reinscripción"
      descripcion={alumno ? `${alumno.nombre_completo} · ${alumno.matricula ?? ''}` : undefined}
      ancho={560}
      pie={
        r?.estado === 'solicitada' ? (
          <>
            <Button variante="peligro" cargando={revisar.isPending && revisar.variables?.decision === 'rechazar'} disabled={motivo.trim().length < 3} onClick={() => revisar.mutate({ decision: 'rechazar', motivo: motivo.trim() }, { onSuccess: () => (avisar.info('Solicitud rechazada'), onCerrar()), onError: error('No se pudo rechazar') })}>
              Rechazar
            </Button>
            <Button cargando={revisar.isPending && revisar.variables?.decision === 'aprobar'} disabled={!v?.cumple} onClick={() => revisar.mutate({ decision: 'aprobar' }, { onSuccess: () => avisar.exito('Solicitud aprobada', 'Ahora asígnale un grupo.'), onError: error('No se pudo aprobar') })}>
              Aprobar
            </Button>
          </>
        ) : r?.estado === 'aprobada' ? (
          <Button cargando={registrar.isPending} disabled={!grupo} onClick={() => registrar.mutate(grupo, { onSuccess: () => (avisar.exito('Reinscripción registrada', 'Se inscribió en los cursos del grupo y se generó el cargo de reinscripción si hay concepto activo.'), onCerrar()), onError: error('No se pudo registrar') })}>
            Registrar en grupo
          </Button>
        ) : (
          <Button variante="secundario" onClick={onCerrar}>
            Cerrar
          </Button>
        )
      }
    >
      {!r ? (
        q.isError ? <Alerta tipo="peligro">{(q.error as Error).message}</Alerta> : <Skeleton className="h-40" />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            <Chip estado={ESTADO[r.estado].c}>{ESTADO[r.estado].t}</Chip>
            <Chip estado="neutro">Hacia {periodo?.nombre}</Chip>
            {alumno?.academico?.nivel_actual && <Chip estado="contorno">Hoy en {nombreNivel(alumno.academico.nivel_actual)}</Chip>}
          </div>
          {r.comentario_alumno && <p className="rounded-control bg-sutil px-4 py-3 text-pequeno text-texto">"{r.comentario_alumno}"</p>}
          {v && ['solicitada', 'aprobada'].includes(r.estado) && (
            <div className="flex flex-col gap-2">
              <p className="text-cuerpo-fuerte text-texto">Condiciones hoy (RN04)</p>
              <ul className="flex flex-col gap-1 text-pequeno text-texto">
                <li>{v.adeudos_vencidos === 0 ? '✓ Sin pagos vencidos' : `✕ ${v.adeudos_vencidos} pago(s) vencido(s) · ${formato.dinero(v.monto_adeudo_vencido, { centavos: true })}`}</li>
                <li>{v.materias_cursando === 0 ? '✓ Sin materias en curso' : `✕ ${v.materias_cursando} materia(s) en curso`}</li>
                <li>
                  {v.materias_reprobadas <= v.max_reprobadas ? '✓' : '✕'} {v.materias_reprobadas} reprobada(s) (máximo {v.max_reprobadas})
                </li>
              </ul>
              {!v.cumple && <Alerta tipo="advertencia">Ya no cumple: {v.motivos.join('. ')}.</Alerta>}
            </div>
          )}
          {r.estado === 'solicitada' && (
            <label className="flex flex-col gap-2">
              <span className="text-cuerpo-fuerte text-texto">Motivo (solo si la rechazas)</span>
              <Textarea rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} />
            </label>
          )}
          {r.estado === 'aprobada' && (
            <label className="flex flex-col gap-2">
              <span className="text-cuerpo-fuerte text-texto">Grupo en {periodo?.nombre}</span>
              <Select value={grupo} onChange={(e) => setGrupo(e.target.value)}>
                <option value="">Elige el grupo…</option>
                {(grupos.data ?? []).map((g) => (
                  <option key={g._id} value={g._id}>
                    Grupo {g.nombre} · {nombreNivel(g.nivel)}
                  </option>
                ))}
              </Select>
            </label>
          )}
          {r.estado === 'rechazada' && r.motivo_rechazo && <Alerta tipo="peligro">Motivo: {r.motivo_rechazo}</Alerta>}
          {r.estado === 'registrada' && <Alerta tipo="exito">Registrado en el grupo {grupoDe(r)?.nombre} el {r.fecha_registro ? formato.fechaLarga(r.fecha_registro) : '—'}.</Alerta>}
        </div>
      )}
    </Modal>
  );
}

export default function ReinscripcionesPage() {
  const [filtro, setFiltro] = useState<Filtro>('solicitada');
  const [abierta, setAbierta] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ['reinscripciones', filtro],
    queryFn: () => api.get<P<Reinscripcion>>('/reinscripciones', { limit: 100, ...(filtro !== 'todas' && { estado: filtro }) }),
    placeholderData: (p) => p,
  });

  return (
    <Pagina>
      <EncabezadoPagina titulo="Reinscripciones" subtitulo="Solicitudes de los estudiantes para el siguiente periodo." />
      <Segmentado
        id="reins"
        tamano="sm"
        valor={filtro}
        onCambio={setFiltro}
        className="self-start"
        opciones={[
          { valor: 'solicitada', texto: 'Por revisar' },
          { valor: 'aprobada', texto: 'Sin grupo' },
          { valor: 'registrada', texto: 'Registradas' },
          { valor: 'rechazada', texto: 'Rechazadas' },
          { valor: 'todas', texto: 'Todas' },
        ]}
      />
      <Card padding="" className="overflow-hidden">
        <EncabezadoTabla>
          <p className="flex-1">Estudiante</p>
          <p className="w-[240px]">Periodo destino</p>
          <p className="w-[140px]">Solicitada</p>
          <p className="w-[180px]">Estado</p>
        </EncabezadoTabla>
        {q.isPending ? (
          <Skeleton className="m-5 h-40" />
        ) : q.isError ? (
          <EstadoError className="m-5" onReintentar={() => q.refetch()} />
        ) : !q.data.datos.length ? (
          <EstadoVacio className="py-12" titulo="Sin solicitudes" />
        ) : (
          q.data.datos.map((r) => {
            const al = alumnoDe(r);
            return (
              <div key={r._id} onClick={() => setAbierta(r._id)} className="flex cursor-pointer items-center gap-4 border-b border-borde px-5 py-3 text-cuerpo text-texto transition-colors last:border-0 hover:bg-sutil/70">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-cuerpo-fuerte">{al?.nombre_completo ?? '—'}</p>
                  <p className="text-etiqueta text-texto-2">
                    {al?.matricula} · {nombreNivel(al?.academico?.nivel_actual)}
                  </p>
                </div>
                <p className="w-[240px] truncate">{periodoDe(r)?.nombre}</p>
                <p className="w-[140px]">{formato.fecha(r.createdAt, { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                <div className="w-[180px]">
                  <Chip estado={ESTADO[r.estado].c}>{ESTADO[r.estado].t}</Chip>
                </div>
              </div>
            );
          })
        )}
      </Card>
      <ModalReinscripcion id={abierta} onCerrar={() => setAbierta(null)} />
    </Pagina>
  );
}
