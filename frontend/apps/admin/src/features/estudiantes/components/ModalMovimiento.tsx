// RF19: movimientos escolares y HU23: egreso. Nada se borra; cada movimiento queda en el expediente y en la bitácora.
import { useEffect, useState } from 'react';
import { ApiError, formato, type EstadoAlumno } from '@kairos/api';
import { Alerta, Button, Input, Modal, Radio, Select, Skeleton, avisar } from '@kairos/ui';
import { useGrupos, usePeriodos } from '@/shared/catalogos';
import { nombreNivel } from '@/shared/escolar';
import { useEgresar, useMovimiento, useVerificarEgreso, type TipoMovimientoManual } from '../api';

const OPCIONES: Record<string, { tipo: TipoMovimientoManual; texto: string; ayuda: string }[]> = {
  estudiante: [
    { tipo: 'baja_temporal', texto: 'Baja temporal', ayuda: 'Conserva acceso de consulta (expediente, calificaciones, pagos, avisos). Puede regresar por reingreso.' },
    { tipo: 'baja_definitiva', texto: 'Baja definitiva', ayuda: 'Pierde el acceso al portal. Solo puede volver por reincorporación.' },
  ],
  baja_temporal: [
    { tipo: 'reingreso', texto: 'Reingreso', ayuda: 'Vuelve a estar activo. Puedes colocarlo en un grupo de un periodo abierto.' },
    { tipo: 'baja_definitiva', texto: 'Baja definitiva', ayuda: 'Pierde el acceso al portal. Solo puede volver por reincorporación.' },
  ],
  baja: [{ tipo: 'reincorporacion', texto: 'Reincorporación', ayuda: 'Vuelve a estar activo. Debe colocarse en un grupo de un periodo abierto.' }],
};

export function ModalMovimiento({ abierto, onCerrar, alumnoId, estado }: { abierto: boolean; onCerrar: () => void; alumnoId: string; estado: EstadoAlumno }) {
  const opciones = OPCIONES[estado] ?? [];
  const mover = useMovimiento(alumnoId);
  const grupos = useGrupos();
  const periodos = usePeriodos();
  const abiertos = new Set((periodos.data ?? []).filter((p) => p.estado !== 'cerrado').map((p) => p._id));
  const gruposAbiertos = (grupos.data ?? []).filter((g) => abiertos.has(typeof g.periodo_id === 'string' ? g.periodo_id : g.periodo_id._id)); // RN06
  const [tipo, setTipo] = useState<TipoMovimientoManual | undefined>(opciones[0]?.tipo);
  const [motivo, setMotivo] = useState('');
  const [grupo, setGrupo] = useState('');
  useEffect(() => {
    if (abierto) (setTipo(opciones[0]?.tipo), setMotivo(''), setGrupo(''));
  }, [abierto, estado]); // opciones depende solo de estado

  const conGrupo = tipo === 'reingreso' || tipo === 'reincorporacion';
  const grupoObligatorio = tipo === 'reincorporacion';
  const elegido = opciones.find((o) => o.tipo === tipo);

  async function confirmar() {
    if (!tipo) return;
    try {
      const r = await mover.mutateAsync({ tipo, motivo: motivo.trim(), ...(conGrupo && grupo && { grupo_id: grupo }) });
      avisar.exito(`${elegido?.texto} registrada`, r.cursos_inscritos ? `Inscrito en ${r.cursos_inscritos} curso(s).` : undefined);
      onCerrar();
    } catch (e) {
      avisar.error('No se pudo registrar el movimiento', e instanceof ApiError ? e.message : undefined);
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Movimiento escolar"
      descripcion="No se borra nada: el expediente, los pagos y las calificaciones se conservan."
      ancho={540}
      pie={
        <>
          <Button variante="secundario" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button variante={tipo === 'baja_definitiva' ? 'peligro' : 'primario'} cargando={mover.isPending} disabled={!tipo || motivo.trim().length < 3 || (grupoObligatorio && !grupo)} onClick={confirmar}>
            Confirmar
          </Button>
        </>
      }
    >
      {!opciones.length ? (
        <Alerta tipo="info">No hay movimientos disponibles para este estado.</Alerta>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-6">
            {opciones.map((o) => (
              <Radio key={o.tipo} marcado={tipo === o.tipo} onElegir={() => setTipo(o.tipo)}>
                {o.texto}
              </Radio>
            ))}
          </div>
          {elegido && <p className="text-pequeno text-texto-2">{elegido.ayuda}</p>}
          {conGrupo && (
            <label className="flex flex-col gap-2">
              <span className="text-cuerpo-fuerte text-texto">Grupo{grupoObligatorio ? '' : ' (opcional)'}</span>
              <Select value={grupo} onChange={(e) => setGrupo(e.target.value)}>
                <option value="">{grupoObligatorio ? 'Elige el grupo…' : 'Sin grupo por ahora'}</option>
                {gruposAbiertos.map((g) => (
                  <option key={g._id} value={g._id}>
                    Grupo {g.nombre} · {nombreNivel(g.nivel)}
                  </option>
                ))}
              </Select>
              <span className="text-etiqueta text-texto-2">Solo se aceptan grupos de periodos abiertos y con cupo.</span>
            </label>
          )}
          <label className="flex flex-col gap-2">
            <span className="text-cuerpo-fuerte text-texto">Motivo (queda en el expediente)</span>
            <Input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} placeholder="Ej. Baja voluntaria por motivos laborales" />
          </label>
        </div>
      )}
    </Modal>
  );
}

export function ModalEgreso({ abierto, onCerrar, alumnoId }: { abierto: boolean; onCerrar: () => void; alumnoId: string }) {
  const v = useVerificarEgreso(alumnoId, abierto);
  const egresar = useEgresar(alumnoId);
  const [obs, setObs] = useState('');
  useEffect(() => {
    if (abierto) setObs('');
  }, [abierto]);

  async function confirmar() {
    try {
      await egresar.mutateAsync({ observaciones: obs.trim() || undefined });
      avisar.exito('Egreso registrado', 'Conserva acceso de consulta a su expediente y avisos.');
      onCerrar();
    } catch (e) {
      avisar.error('No se pudo registrar el egreso', e instanceof ApiError ? e.message : undefined);
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Registrar egreso"
      descripcion="Requisitos que revisa el sistema. Los requisitos de certificación quedan pendientes hasta confirmar el tipo de incorporación."
      ancho={520}
      pie={
        <>
          <Button variante="secundario" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button cargando={egresar.isPending} disabled={!v.data?.puede_egresar} onClick={confirmar}>
            Registrar egreso
          </Button>
        </>
      }
    >
      {v.isPending ? (
        <Skeleton className="h-24" />
      ) : v.isError ? (
        <Alerta tipo="peligro">No se pudo verificar: {(v.error as Error).message}</Alerta>
      ) : (
        <div className="flex flex-col gap-4">
          <ul className="flex flex-col gap-2 text-cuerpo text-texto">
            <li>{v.data.materias_en_curso === 0 ? '✓ Sin materias en curso' : `✕ ${v.data.materias_en_curso} materia(s) en curso`}</li>
            <li>{v.data.adeudos === 0 ? '✓ Sin adeudos' : `✕ ${v.data.adeudos} adeudo(s) por ${formato.dinero(v.data.monto_adeudo, { centavos: true })}`}</li>
          </ul>
          {!v.data.puede_egresar && <Alerta tipo="advertencia">{v.data.motivos.join('. ')}.</Alerta>}
          <label className="flex flex-col gap-2">
            <span className="text-cuerpo-fuerte text-texto">Observaciones (opcional)</span>
            <Input value={obs} onChange={(e) => setObs(e.target.value)} maxLength={500} disabled={!v.data.puede_egresar} />
          </label>
        </div>
      )}
    </Modal>
  );
}
