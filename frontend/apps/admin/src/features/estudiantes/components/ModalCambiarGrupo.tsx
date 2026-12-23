// HU33: cambiar de salón a un estudiante activo. Mismo semestre; subir de semestre es por reinscripción (RN04).
import { useEffect, useMemo, useState } from 'react';
import { ApiError, type Grupo } from '@kairos/api';
import { Alerta, Button, Casilla, Input, Modal, Select, avisar } from '@kairos/ui';
import { useGrupos, usePeriodos } from '@/shared/catalogos';
import { nombreNivel } from '@/shared/escolar';
import { grupoHistorico, useCambiarGrupo, type Ficha } from '../api';

const idPeriodo = (g: Grupo) => (typeof g.periodo_id === 'string' ? g.periodo_id : g.periodo_id._id);

export function ModalCambiarGrupo({ abierto, onCerrar, alumno }: { abierto: boolean; onCerrar: () => void; alumno: Ficha['alumno'] }) {
  const grupos = useGrupos();
  const periodos = usePeriodos();
  const cambiar = useCambiarGrupo(alumno._id);
  const [grupo, setGrupo] = useState('');
  const [motivo, setMotivo] = useState('');
  const [conservar, setConservar] = useState(true);
  useEffect(() => {
    if (abierto) (setGrupo(''), setMotivo(''), setConservar(true));
  }, [abierto]);

  const actual = alumno.academico?.grupo_actual_id;
  const historico = !actual || grupoHistorico(actual);
  const nivel = alumno.academico?.nivel_actual ?? 1;
  const abiertos = useMemo(() => new Set((periodos.data ?? []).filter((p) => p.estado !== 'cerrado').map((p) => p._id)), [periodos.data]);
  const nombrePeriodo = (id: string) => periodos.data?.find((p) => p._id === id)?.nombre;
  const opciones = (grupos.data ?? []).filter((g) => abiertos.has(idPeriodo(g)) && g.nivel === nivel && g._id !== actual?._id);
  const elegido = opciones.find((g) => g._id === grupo);
  const mismoPeriodo = !historico && !!elegido && actual?.periodo_id?._id === idPeriodo(elegido);

  async function confirmar() {
    try {
      const r = await cambiar.mutateAsync({ grupo_id: grupo, motivo: motivo.trim(), conservar_calificaciones: conservar });
      const extra = [r.materias_movidas && `${r.materias_movidas} materia(s) movida(s)`, r.materias_baja && `${r.materias_baja} en baja`, `inscrito en ${r.cursos_inscritos} curso(s)`].filter(Boolean).join(' · ');
      avisar.exito(`Ahora está en el grupo ${r.grupo}`, extra);
      onCerrar();
    } catch (e) {
      avisar.error('No se pudo cambiar de salón', e instanceof ApiError ? e.message : undefined);
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Cambiar de salón"
      descripcion={`${alumno.nombre_completo} · ${nombreNivel(nivel)}`}
      ancho={540}
      pie={
        <>
          <Button variante="secundario" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button cargando={cambiar.isPending} disabled={!grupo || motivo.trim().length < 3} onClick={confirmar}>
            Cambiar
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-cuerpo text-texto">
          Salón actual: <b>{actual ? `Grupo ${actual.nombre}` : 'sin grupo'}</b>
          {actual && historico && <span className="text-texto-2"> (de un periodo cerrado; su historial no cambia)</span>}
        </p>
        <label className="flex flex-col gap-2">
          <span className="text-cuerpo-fuerte text-texto">Nuevo grupo</span>
          <Select value={grupo} onChange={(e) => setGrupo(e.target.value)}>
            <option value="">Elige el grupo…</option>
            {opciones.map((g) => (
              <option key={g._id} value={g._id}>
                Grupo {g.nombre}
                {nombrePeriodo(idPeriodo(g)) ? ` · ${nombrePeriodo(idPeriodo(g))}` : ''}
              </option>
            ))}
          </Select>
          <span className="text-etiqueta text-texto-2">
            {opciones.length ? `Grupos de ${nombreNivel(nivel)} en periodos abiertos. Para subir de semestre usa la reinscripción.` : `No hay otros grupos de ${nombreNivel(nivel)} en un periodo abierto. Créalo en Catálogos → Grupos.`}
          </span>
        </label>
        {mismoPeriodo && (
          <Casilla marcada={conservar} onCambio={setConservar} etiqueta="Conservar calificaciones y asistencias de las materias en curso" />
        )}
        {!historico && elegido && !mismoPeriodo && <Alerta tipo="advertencia">El grupo nuevo es de otro periodo: sus materias en curso del periodo actual quedarán en baja.</Alerta>}
        <label className="flex flex-col gap-2">
          <span className="text-cuerpo-fuerte text-texto">Motivo (queda en el expediente)</span>
          <Input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} placeholder="Ej. Cambio de horario laboral" />
        </label>
      </div>
    </Modal>
  );
}
