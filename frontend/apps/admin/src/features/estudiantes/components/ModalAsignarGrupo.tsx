// HU32 / RN11: asignar grupo a estudiantes registrados que no tienen grupo. Los inscribe en los cursos del grupo.
import { useEffect, useMemo, useState } from 'react';
import { ApiError, type Grupo } from '@kairos/api';
import { Alerta, Button, Casilla, Modal, Select, avisar } from '@kairos/ui';
import { useGrupos, usePeriodos } from '@/shared/catalogos';
import { nombreNivel } from '@/shared/escolar';
import { useAsignarGrupo } from '../api';

const idPeriodo = (g: Grupo) => (typeof g.periodo_id === 'string' ? g.periodo_id : g.periodo_id._id);

export interface AlumnoSinGrupo {
  _id: string;
  nombre_completo: string;
  matricula?: string;
  nivel?: number; // semestre que le toca; sin historial = 1 (RN11)
}

export function ModalAsignarGrupo({ abierto, onCerrar, alumnos }: { abierto: boolean; onCerrar: () => void; alumnos: AlumnoSinGrupo[] }) {
  const grupos = useGrupos();
  const periodos = usePeriodos();
  const asignar = useAsignarGrupo();
  const [grupo, setGrupo] = useState('');
  const [elegidos, setElegidos] = useState<string[]>([]);
  useEffect(() => {
    if (abierto) (setGrupo(''), setElegidos(alumnos.map((a) => a._id)));
  }, [abierto]); // alumnos se toma al abrir

  const niveles = [...new Set(alumnos.filter((a) => elegidos.includes(a._id)).map((a) => a.nivel ?? 1))];
  const nivel = niveles.length === 1 ? niveles[0] : undefined;
  const abiertos = useMemo(() => new Set((periodos.data ?? []).filter((p) => p.estado !== 'cerrado').map((p) => p._id)), [periodos.data]);
  const nombrePeriodo = (id: string) => periodos.data?.find((p) => p._id === id)?.nombre;
  const opciones = (grupos.data ?? []).filter((g) => abiertos.has(idPeriodo(g)) && (nivel === undefined || g.nivel === nivel));
  useEffect(() => {
    if (grupo && !opciones.some((g) => g._id === grupo)) setGrupo('');
  }, [nivel]); // si cambia el semestre, el grupo elegido ya no aplica

  async function confirmar() {
    try {
      const r = await asignar.mutateAsync({ grupo_id: grupo, alumno_ids: elegidos });
      avisar.exito(`${r.asignados} estudiante(s) asignado(s)`, `Inscritos en ${r.cursos_inscritos} curso(s) en total.`);
      onCerrar();
    } catch (e) {
      avisar.error('No se pudo asignar el grupo', e instanceof ApiError ? e.message : undefined);
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Asignar grupo"
      descripcion="Para estudiantes que aún no tienen grupo. Quedan inscritos en los cursos del grupo."
      ancho={560}
      pie={
        <>
          <Button variante="secundario" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button cargando={asignar.isPending} disabled={!grupo || !elegidos.length || nivel === undefined} onClick={confirmar}>
            Asignar
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {alumnos.length > 1 && (
          <div className="flex max-h-[220px] flex-col gap-2 overflow-y-auto rounded-control border border-borde p-3">
            <Casilla
              marcada={elegidos.length === alumnos.length}
              indeterminada={elegidos.length > 0 && elegidos.length < alumnos.length}
              onCambio={(v) => setElegidos(v ? alumnos.map((a) => a._id) : [])}
              etiqueta={<span className="text-cuerpo-fuerte">Todos ({alumnos.length})</span>}
            />
            {alumnos.map((a) => (
              <Casilla
                key={a._id}
                marcada={elegidos.includes(a._id)}
                onCambio={(v) => setElegidos((x) => (v ? [...x, a._id] : x.filter((id) => id !== a._id)))}
                etiqueta={
                  <span>
                    {a.nombre_completo} <span className="text-texto-2">· {a.matricula} · {nombreNivel(a.nivel ?? 1)}</span>
                  </span>
                }
              />
            ))}
          </div>
        )}
        {alumnos.length === 1 && (
          <p className="text-cuerpo text-texto">
            {alumnos[0].nombre_completo} va en <b>{nombreNivel(alumnos[0].nivel ?? 1)}</b>.
          </p>
        )}
        {niveles.length > 1 ? (
          <Alerta tipo="advertencia">Elegiste estudiantes de distintos semestres. Asígnalos por separado.</Alerta>
        ) : (
          <label className="flex flex-col gap-2">
            <span className="text-cuerpo-fuerte text-texto">Grupo de {nombreNivel(nivel ?? 1)}</span>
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
              {opciones.length ? 'Solo grupos de periodos abiertos. Todo estudiante nuevo inicia en 1.er semestre.' : 'No hay grupos de este semestre en un periodo abierto. Créalo en Catálogos → Grupos.'}
            </span>
          </label>
        )}
      </div>
    </Modal>
  );
}
