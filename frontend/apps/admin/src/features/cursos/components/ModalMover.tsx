import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ApiError } from '@kairos/api';
import { Alerta, Avatar, Button, Casilla, Input, Modal, Radio, Select, avisar } from '@kairos/ui';
import { useMoverEstudiantes, useTablero, type CursoDetalle, type EstudianteCurso } from '../api';

/** Figma "Mover estudiantes": a otro grupo de la misma materia (solo este curso) o todo el grupo. */
export function ModalMover({ abierto, onCerrar, curso, seleccion, onQuitar, onListo }: { abierto: boolean; onCerrar: () => void; curso: CursoDetalle; seleccion: EstudianteCurso[]; onQuitar: (id: string) => void; onListo: () => void }) {
  const tablero = useTablero(curso.periodo_id._id);
  const mover = useMoverEstudiantes();
  const [destino, setDestino] = useState('');
  const [alcance, setAlcance] = useState<'curso' | 'grupo'>('curso');
  const [conservar, setConservar] = useState(true);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (abierto) (setDestino(''), setMotivo(''), setError(null), setAlcance('curso'), setConservar(true));
  }, [abierto]);

  // Mismo curso (materia) en otros grupos del periodo
  const opciones = useMemo(() => (tablero.data?.cursos ?? []).filter((c) => c.materia_id._id === curso.materia_id._id && c._id !== curso._id), [tablero.data, curso]);
  const elegido = opciones.find((c) => c._id === destino);
  const cupo = elegido ? (elegido.cupo_maximo ?? elegido.grupo_id.cupo_maximo ?? 0) : 0;
  const despues = elegido ? elegido.inscritos + seleccion.length : 0;
  const excede = !!elegido && cupo > 0 && despues > cupo;

  async function confirmar() {
    setError(null);
    if (!elegido) return setError('Elige a dónde moverlos.');
    if (motivo.trim().length < 3) return setError('Escribe el motivo; queda en el expediente.');
    try {
      const r = await mover.mutateAsync({
        alumno_ids: seleccion.map((s) => s.alumno_id._id),
        alcance,
        curso_origen_id: curso._id,
        destino_id: alcance === 'curso' ? elegido._id : elegido.grupo_id._id,
        conservar_calificaciones: conservar,
        motivo: motivo.trim(),
      });
      avisar.exito(`${r.movidos} estudiante${r.movidos !== 1 ? 's' : ''} movido${r.movidos !== 1 ? 's' : ''}`, `Ahora están en el grupo ${elegido.grupo_id.nombre}.`);
      onListo();
      onCerrar();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'No se pudo completar el cambio.');
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Mover estudiantes"
      descripcion="Cambia a los alumnos seleccionados de grupo o de curso."
      ancho={640}
      separado
      pie={
        <>
          <Button variante="secundario" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button onClick={confirmar} cargando={mover.isPending} disabled={!seleccion.length}>
            Mover {seleccion.length} estudiante{seleccion.length !== 1 && 's'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <AnimatePresence>{error && <Alerta tipo="peligro">{error}</Alerta>}</AnimatePresence>
        <div className="flex flex-col gap-2">
          <p className="text-cuerpo-fuerte text-texto">Seleccionados ({seleccion.length})</p>
          <div className="flex flex-wrap gap-2">
            <AnimatePresence>
              {seleccion.map((s) => (
                <motion.span key={s._id} layout initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} className="flex items-center gap-2 rounded-full border border-borde py-1 pr-2.5 pl-1">
                  <Avatar nombre={s.alumno_id.nombre_completo} tamano={26} />
                  <span className="text-pequeno text-texto">{s.alumno_id.nombre_completo}</span>
                  <button type="button" aria-label={`Quitar a ${s.alumno_id.nombre_completo}`} onClick={() => onQuitar(s._id)} className="text-texto-2 hover:text-texto">
                    ×
                  </button>
                </motion.span>
              ))}
            </AnimatePresence>
          </div>
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3">
          <div className="flex flex-col gap-2">
            <p className="text-cuerpo-fuerte text-texto">Curso actual</p>
            <div className="flex h-11 items-center rounded-control border border-borde bg-sutil px-3.5 text-cuerpo text-texto">
              {curso.materia_id.nombre} · {curso.grupo_id.nombre}
            </div>
          </div>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden className="mb-3.5 text-texto-2">
            <path d="M3 8h10m0 0L9.5 4.5M13 8l-3.5 3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className="flex flex-col gap-2">
            <label htmlFor="destino" className="text-cuerpo-fuerte text-texto">
              Mover a
            </label>
            <Select id="destino" value={destino} onChange={(e) => setDestino(e.target.value)} disabled={tablero.isPending}>
              <option value="">{tablero.isPending ? 'Cargando grupos…' : opciones.length ? 'Elige el grupo…' : 'No hay otro grupo con esta materia'}</option>
              {opciones.map((c) => (
                <option key={c._id} value={c._id}>
                  Grupo {c.grupo_id.nombre} · {c.docente_id?.nombre_completo ?? 'Sin docente'}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <AnimatePresence>
          {elegido && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="flex items-center gap-4 overflow-hidden">
              <span className="text-pequeno text-texto-2">Cupo del grupo destino</span>
              <div className="h-1.5 w-36 overflow-hidden rounded-full bg-pista">
                <motion.div className={excede ? 'h-full bg-peligro' : 'h-full bg-marca'} initial={{ width: 0 }} animate={{ width: `${cupo ? Math.min(100, (despues / cupo) * 100) : 0}%` }} />
              </div>
              <span className={excede ? 'text-pequeno font-semibold text-peligro' : 'text-pequeno font-semibold text-texto'}>
                {elegido.inscritos} / {cupo || '—'} → {despues} / {cupo || '—'}
              </span>
            </motion.div>
          )}
        </AnimatePresence>
        {excede && <Alerta tipo="advertencia">El grupo destino quedará arriba de su cupo. Puedes continuar, pero revisa la capacidad del aula virtual.</Alerta>}
        <div className="flex flex-col gap-2.5">
          <p className="text-cuerpo-fuerte text-texto">Alcance del cambio</p>
          <Radio marcado={alcance === 'curso'} onElegir={() => setAlcance('curso')}>
            Solo este curso
          </Radio>
          <Radio marcado={alcance === 'grupo'} onElegir={() => setAlcance('grupo')}>
            Todo el grupo (todas sus materias del semestre)
          </Radio>
        </div>
        <Casilla marcada={conservar} onCambio={setConservar} etiqueta="Conservar calificaciones, entregas y asistencias" />
        <div className="flex flex-col gap-2">
          <label htmlFor="motivo" className="text-cuerpo-fuerte text-texto">
            Motivo (queda en el expediente)
          </label>
          <Input id="motivo" placeholder="Ej. Cambio de turno solicitado por el tutor" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </div>
        <Alerta tipo="info">Los alumnos y ambos docentes recibirán un aviso con el cambio.</Alerta>
      </div>
    </Modal>
  );
}
