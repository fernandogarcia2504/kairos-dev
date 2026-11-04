import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { ApiError, type Dia } from '@kairos/api';
import { Alerta, Button, Input, Interruptor, Modal, Select, Textarea, avisar, cn } from '@kairos/ui';
import { useDocentes, useGrupos, useMaterias, usePeriodos } from '@/shared/catalogos';
import { DIAS, nombreNivel } from '@/shared/escolar';
import { useEliminarCurso, useGuardarCurso, type CursoDetalle, type DatosCurso } from '../api';

const HORAS = Array.from({ length: 31 }, (_, i) => {
  const m = 7 * 60 + i * 30;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${m % 60 ? '30' : '00'}`;
});

function Etiqueta({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="text-cuerpo-fuerte text-texto">
      {children}
    </label>
  );
}

const vacio = {
  materia_id: '',
  periodo_id: '',
  grupo_id: '',
  docente_id: '',
  cupo_maximo: '30',
  aula_virtual_url: '',
  dias: [] as Dia[],
  inicio: '08:00',
  fin: '09:30',
  examenes: '50',
  tareas: '40',
  participacion: '10',
  descripcion_alumnos: '',
  visible: true,
};

/** Figma "Editar curso" (también sirve para crear uno nuevo). */
export function ModalCurso({ abierto, onCerrar, curso }: { abierto: boolean; onCerrar: () => void; curso?: CursoDetalle }) {
  const materias = useMaterias();
  const periodos = usePeriodos();
  const docentes = useDocentes();
  const guardar = useGuardarCurso();
  const eliminar = useEliminarCurso();
  const navegar = useNavigate();
  const [f, setF] = useState(vacio);
  const [error, setError] = useState<string | null>(null);
  const [confirmarBorrado, setConfirmarBorrado] = useState(false);
  const grupos = useGrupos(f.periodo_id || undefined);

  useEffect(() => {
    if (!abierto) return;
    setError(null);
    setConfirmarBorrado(false);
    if (curso)
      setF({
        materia_id: curso.materia_id._id,
        periodo_id: curso.periodo_id._id,
        grupo_id: curso.grupo_id._id,
        docente_id: curso.docente_id?._id ?? '',
        cupo_maximo: String(curso.cupo_maximo ?? 30),
        aula_virtual_url: curso.aula_virtual_url ?? '',
        dias: curso.horario.map((h) => h.dia),
        inicio: curso.horario[0]?.hora_inicio ?? '08:00',
        fin: curso.horario[0]?.hora_fin ?? '09:30',
        examenes: String(curso.ponderacion.examenes),
        tareas: String(curso.ponderacion.tareas),
        participacion: String(curso.ponderacion.participacion),
        descripcion_alumnos: curso.descripcion_alumnos ?? '',
        visible: curso.visible,
      });
    else setF({ ...vacio, periodo_id: periodos.data?.find((p) => p.estado === 'activo')?._id ?? '' });
  }, [abierto, curso, periodos.data]);

  const materia = materias.data?.find((m) => m._id === f.materia_id);
  const gruposNivel = useMemo(() => (grupos.data ?? []).filter((g) => !materia || g.nivel === materia.nivel), [grupos.data, materia]);
  const total = Number(f.examenes || 0) + Number(f.tareas || 0) + Number(f.participacion || 0);
  const set = (k: keyof typeof vacio) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function enviar() {
    setError(null);
    if (!f.materia_id || !f.grupo_id || !f.periodo_id) return setError('Elige materia, periodo y grupo.');
    if (!f.dias.length) return setError('Elige al menos un día de clase.');
    if (f.fin <= f.inicio) return setError('La hora de término debe ser después del inicio.');
    if (total !== 100) return setError(`La ponderación debe sumar 100 % (ahora suma ${total} %).`);
    const datos: DatosCurso = {
      materia_id: f.materia_id,
      periodo_id: f.periodo_id,
      grupo_id: f.grupo_id,
      docente_id: f.docente_id || null,
      cupo_maximo: Number(f.cupo_maximo) || undefined,
      aula_virtual_url: f.aula_virtual_url.trim() || undefined,
      horario: DIAS.filter((d) => f.dias.includes(d.dia)).map((d) => ({ dia: d.dia, hora_inicio: f.inicio, hora_fin: f.fin })),
      ponderacion: { examenes: Number(f.examenes), tareas: Number(f.tareas), participacion: Number(f.participacion) },
      descripcion_alumnos: f.descripcion_alumnos.trim() || undefined,
      visible: f.visible,
    };
    try {
      const r = await guardar.mutateAsync({ id: curso?._id, datos });
      avisar.exito(curso ? 'Curso actualizado' : 'Curso creado', curso ? 'El docente y los alumnos ya ven los cambios.' : undefined);
      onCerrar();
      if (!curso) navegar(`/cursos/${r._id}`);
    } catch (e) {
      setError(e instanceof ApiError ? (e.status === 409 ? 'Ya existe un curso de esa materia para ese grupo.' : e.message) : 'No se pudo guardar.');
    }
  }

  async function borrar() {
    if (!curso) return;
    try {
      await eliminar.mutateAsync(curso._id);
      avisar.exito('Curso eliminado');
      onCerrar();
      navegar('/cursos', { replace: true });
    } catch (e) {
      setConfirmarBorrado(false);
      setError(e instanceof ApiError ? e.message : 'No se pudo eliminar.');
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={curso ? 'Editar curso' : 'Nuevo curso'}
      descripcion={curso ? 'Los cambios se reflejan para el docente y los alumnos del grupo.' : 'Asigna una materia a un grupo del periodo, con su docente y horario.'}
      ancho={760}
      separado
      pieClassName="justify-between bg-sutil px-7 py-5"
      pie={
        <>
          {curso ? (
            <AnimatePresence mode="wait" initial={false}>
              {confirmarBorrado ? (
                <motion.span key="c" initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-2 text-pequeno text-peligro">
                  ¿Eliminar definitivamente?
                  <Button variante="peligro" tamano="sm" cargando={eliminar.isPending} onClick={borrar}>
                    Sí, eliminar
                  </Button>
                  <button type="button" className="text-texto-2 hover:underline" onClick={() => setConfirmarBorrado(false)}>
                    No
                  </button>
                </motion.span>
              ) : (
                <motion.button key="b" type="button" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={() => setConfirmarBorrado(true)} className="text-cuerpo-fuerte text-peligro hover:underline">
                  Eliminar curso
                </motion.button>
              )}
            </AnimatePresence>
          ) : (
            <span />
          )}
          <div className="flex gap-3">
            <Button variante="secundario" onClick={onCerrar}>
              Cancelar
            </Button>
            <Button onClick={enviar} cargando={guardar.isPending}>
              {curso ? 'Guardar cambios' : 'Crear curso'}
            </Button>
          </div>
        </>
      }
    >
      <div className="flex flex-col gap-5 px-1">
        <AnimatePresence>{error && <Alerta tipo="peligro">{error}</Alerta>}</AnimatePresence>
        <div className="grid grid-cols-[1fr_160px] gap-4">
          <div className="flex flex-col gap-2">
            <Etiqueta htmlFor="materia">Materia</Etiqueta>
            <Select id="materia" value={f.materia_id} onChange={(e) => setF((x) => ({ ...x, materia_id: e.target.value, grupo_id: '' }))}>
              <option value="">Elige una materia…</option>
              {[1, 2, 3, 4, 5, 6].map((n) => {
                const lista = (materias.data ?? []).filter((m) => m.nivel === n && m.activa);
                return lista.length ? (
                  <optgroup key={n} label={nombreNivel(n)}>
                    {lista.map((m) => (
                      <option key={m._id} value={m._id}>
                        {m.nombre}
                      </option>
                    ))}
                  </optgroup>
                ) : null;
              })}
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Etiqueta>Clave</Etiqueta>
            <Input value={materia?.clave ?? ''} readOnly placeholder="—" className="bg-sutil" />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-4">
          <div className="flex flex-col gap-2">
            <Etiqueta htmlFor="periodo">Nivel / periodo</Etiqueta>
            <Select id="periodo" value={f.periodo_id} onChange={(e) => setF((x) => ({ ...x, periodo_id: e.target.value, grupo_id: '' }))}>
              <option value="">Elige…</option>
              {(periodos.data ?? []).map((p) => (
                <option key={p._id} value={p._id}>
                  {p.nombre}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Etiqueta htmlFor="grupo">Grupo</Etiqueta>
            <Select id="grupo" value={f.grupo_id} onChange={set('grupo_id')} disabled={!f.periodo_id}>
              <option value="">{f.periodo_id ? (gruposNivel.length ? 'Elige…' : 'Sin grupos de ese nivel') : 'Primero el periodo'}</option>
              {gruposNivel.map((g) => (
                <option key={g._id} value={g._id}>
                  {g.nombre}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Etiqueta htmlFor="cupo">Cupo máximo</Etiqueta>
            <Input id="cupo" type="number" min={1} max={200} value={f.cupo_maximo} onChange={set('cupo_maximo')} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-2">
            <Etiqueta htmlFor="docente">Docente asignado</Etiqueta>
            <Select id="docente" value={f.docente_id} onChange={set('docente_id')}>
              <option value="">Sin docente por ahora</option>
              {(docentes.data ?? []).map((d) => (
                <option key={d._id} value={d._id}>
                  {d.nombre_completo}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Etiqueta htmlFor="aula">Aula virtual</Etiqueta>
            <Input id="aula" placeholder="meet.kairos.edu.mx/…" value={f.aula_virtual_url} onChange={set('aula_virtual_url')} />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Etiqueta>Horario</Etiqueta>
          <div className="flex items-center gap-2">
            {DIAS.map((d) => {
              const on = f.dias.includes(d.dia);
              return (
                <motion.button
                  key={d.dia}
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  aria-pressed={on}
                  title={d.largo}
                  onClick={() => setF((x) => ({ ...x, dias: on ? x.dias.filter((y) => y !== d.dia) : [...x.dias, d.dia] }))}
                  className={cn('size-10 rounded-control border text-cuerpo-fuerte transition-colors', on ? 'border-marca bg-marca text-white' : 'border-borde bg-superficie text-texto hover:border-marca')}
                >
                  {d.corto}
                </motion.button>
              );
            })}
            <div className="ml-4 w-[110px]">
              <Select aria-label="Hora de inicio" value={f.inicio} onChange={set('inicio')} className="h-10">
                {HORAS.map((h) => (
                  <option key={h}>{h}</option>
                ))}
              </Select>
            </div>
            <span className="text-cuerpo text-texto-2">a</span>
            <div className="w-[110px]">
              <Select aria-label="Hora de término" value={f.fin} onChange={set('fin')} className="h-10">
                {HORAS.map((h) => (
                  <option key={h}>{h}</option>
                ))}
              </Select>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Etiqueta>Ponderación</Etiqueta>
          <div className="grid grid-cols-3 gap-4">
            {(
              [
                ['examenes', 'Exámenes'],
                ['tareas', 'Tareas'],
                ['participacion', 'Participación'],
              ] as const
            ).map(([k, t]) => (
              <label key={k} className="flex flex-col gap-1.5">
                <span className="text-pequeno text-texto-2">{t}</span>
                <div className="relative">
                  <Input type="number" min={0} max={100} value={f[k]} onChange={set(k)} className="pr-8" error={total !== 100} />
                  <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-cuerpo text-texto-2">%</span>
                </div>
              </label>
            ))}
          </div>
          <p className={cn('text-etiqueta', total === 100 ? 'text-exito' : 'text-peligro')}>Debe sumar 100 % · Total actual: {total} %</p>
        </div>
        <div className="flex flex-col gap-2">
          <Etiqueta htmlFor="desc">Descripción para los alumnos</Etiqueta>
          <Textarea id="desc" rows={3} value={f.descripcion_alumnos} onChange={set('descripcion_alumnos')} placeholder="De qué trata el curso y qué aprenderán." />
        </div>
        <Interruptor activo={f.visible} onCambio={(v) => setF((x) => ({ ...x, visible: v }))} etiqueta="Curso visible para los estudiantes" />
      </div>
    </Modal>
  );
}
