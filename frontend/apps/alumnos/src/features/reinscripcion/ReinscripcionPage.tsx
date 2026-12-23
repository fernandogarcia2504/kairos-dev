// HU11: el estudiante solicita su reinscripción al siguiente periodo. RN04: se muestran las condiciones y por qué no cumple.
import { useState } from 'react';
import { motion } from 'motion/react';
import { ApiError, formato, type EstadoReinscripcion, type Reinscripcion } from '@kairos/api';
import { Alerta, Button, Card, Chip, EncabezadoPagina, EstadoError, Pagina, Select, Campo, Skeleton, Textarea, aparecer, avisar, type EstadoChip } from '@kairos/ui';
import { useCancelarReinscripcion, useMiReinscripcion, useSolicitarReinscripcion } from './api';

const ESTADO: Record<EstadoReinscripcion, { texto: string; chip: EstadoChip }> = {
  solicitada: { texto: 'En revisión', chip: 'info' },
  aprobada: { texto: 'Aprobada · por asignar grupo', chip: 'advertencia' },
  rechazada: { texto: 'Rechazada', chip: 'peligro' },
  registrada: { texto: 'Reinscrito', chip: 'exito' },
  cancelada: { texto: 'Cancelada', chip: 'neutro' },
};

const nombrePeriodo = (p: Reinscripcion['periodo_destino_id']) => (typeof p === 'object' ? p.nombre : '');
const nombreGrupo = (g: Reinscripcion['grupo_id']) => (g && typeof g === 'object' ? g.nombre : '');

function Condicion({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2.5 text-cuerpo text-texto">
      <span className={ok ? 'text-exito' : 'text-peligro'} aria-hidden>
        {ok ? '✓' : '✕'}
      </span>
      {children}
    </li>
  );
}

export default function ReinscripcionPage() {
  const q = useMiReinscripcion();
  const solicitar = useSolicitarReinscripcion();
  const cancelar = useCancelarReinscripcion();
  const [periodo, setPeriodo] = useState('');
  const [comentario, setComentario] = useState('');

  if (q.isPending)
    return (
      <Pagina>
        <EncabezadoPagina titulo="Reinscripción" />
        <Skeleton className="h-48 w-full rounded-tarjeta" />
      </Pagina>
    );
  if (q.isError)
    return (
      <Pagina>
        <EncabezadoPagina titulo="Reinscripción" />
        <EstadoError onReintentar={() => q.refetch()} />
      </Pagina>
    );

  const { verificacion: v, periodos_disponibles: periodos, solicitudes } = q.data;
  const viva = solicitudes.find((s) => ['solicitada', 'aprobada'].includes(s.estado));
  const puedeSolicitar = v.cumple && !viva && periodos.length > 0;

  async function enviar() {
    if (!periodo) return avisar.error('Elige el periodo al que te quieres reinscribir');
    try {
      await solicitar.mutateAsync({ periodo_destino_id: periodo, comentario: comentario.trim() || undefined });
      avisar.exito('Solicitud enviada', 'Control Escolar la revisará y te avisará.');
      setComentario('');
    } catch (e) {
      const extra = e instanceof ApiError && Array.isArray(e.detalles) ? e.detalles.filter((x) => typeof x === 'string').join(' · ') : undefined;
      avisar.error(e instanceof Error ? e.message : 'No se pudo enviar', extra);
    }
  }

  return (
    <Pagina>
      <EncabezadoPagina titulo="Reinscripción" subtitulo="Solicita tu lugar para el siguiente periodo." />
      <motion.div initial="inicial" animate="visible" variants={{ visible: { transition: { staggerChildren: 0.06 } } }} className="grid w-full grid-cols-2 gap-4">
        <Card variants={aparecer} padding="p-6" className="flex flex-col gap-4 self-start">
          <h2 className="text-titulo-tarjeta text-texto">Condiciones</h2>
          <ul className="flex flex-col gap-2">
            <Condicion ok={v.adeudos_vencidos === 0}>
              {v.adeudos_vencidos === 0 ? 'Sin pagos vencidos' : `${v.adeudos_vencidos} pago(s) vencido(s) por ${formato.dinero(v.monto_adeudo_vencido, { centavos: true })}`}
            </Condicion>
            <Condicion ok={v.materias_cursando === 0}>
              {v.materias_cursando === 0 ? 'Periodo actual concluido' : `${v.materias_cursando} materia(s) aún en curso`}
            </Condicion>
            <Condicion ok={v.materias_reprobadas <= v.max_reprobadas}>
              {v.materias_reprobadas} materia(s) reprobada(s) en tu último periodo (máximo {v.max_reprobadas})
            </Condicion>
          </ul>
          {!v.cumple && <Alerta tipo="advertencia">Por ahora no puedes solicitar tu reinscripción. {v.motivos.join('. ')}.</Alerta>}
        </Card>

        <Card variants={aparecer} padding="p-6" className="flex flex-col gap-4 self-start">
          <h2 className="text-titulo-tarjeta text-texto">Solicitar</h2>
          {viva ? (
            <Alerta tipo="info">Ya tienes una solicitud para {nombrePeriodo(viva.periodo_destino_id)}.</Alerta>
          ) : periodos.length === 0 ? (
            <Alerta tipo="info">Todavía no hay un periodo abierto a reinscripción.</Alerta>
          ) : (
            <>
              <Campo etiqueta="Periodo">
                {(id) => (
                  <Select id={id} value={periodo} onChange={(e) => setPeriodo(e.target.value)} disabled={!v.cumple}>
                    <option value="">Elige un periodo</option>
                    {periodos.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.nombre} · inicia {formato.fechaLarga(p.fecha_inicio)}
                      </option>
                    ))}
                  </Select>
                )}
              </Campo>
              <Campo etiqueta="Comentario" opcional>
                {(id) => <Textarea id={id} rows={3} maxLength={500} value={comentario} onChange={(e) => setComentario(e.target.value)} disabled={!v.cumple} />}
              </Campo>
              <Button className="self-start" onClick={enviar} cargando={solicitar.isPending} disabled={!puedeSolicitar}>
                Solicitar reinscripción
              </Button>
            </>
          )}
        </Card>
      </motion.div>

      {solicitudes.length > 0 && (
        <div className="flex w-full flex-col gap-3">
          <h2 className="text-titulo-tarjeta text-texto">Mis solicitudes</h2>
          {solicitudes.map((s) => (
            <Card key={s._id} padding="p-5" className="flex w-full items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <p className="text-subtitulo text-texto">{nombrePeriodo(s.periodo_destino_id)}</p>
                <p className="text-pequeno text-texto-2">
                  Solicitada el {formato.fechaLarga(s.createdAt)}
                  {s.estado === 'registrada' && nombreGrupo(s.grupo_id) && ` · Grupo ${nombreGrupo(s.grupo_id)}`}
                </p>
                {s.estado === 'rechazada' && s.motivo_rechazo && <p className="text-pequeno text-peligro">Motivo: {s.motivo_rechazo}</p>}
              </div>
              <div className="flex items-center gap-3">
                <Chip estado={ESTADO[s.estado].chip}>{ESTADO[s.estado].texto}</Chip>
                {s.estado === 'solicitada' && (
                  <Button variante="secundario" cargando={cancelar.isPending} onClick={() => cancelar.mutate(s._id, { onSuccess: () => avisar.exito('Solicitud cancelada') })}>
                    Cancelar
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </Pagina>
  );
}
