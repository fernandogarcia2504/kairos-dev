import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Avatar, Buscador, Button, Card, Chip, EncabezadoPagina, EncabezadoTabla, Escalonado, EstadoError, EstadoVacio, KpiCard, Pagina, Segmentado, Select, Skeleton, aparecer, avisar, cn, escalonado } from '@kairos/ui';
import { descargarCsv, horarioCorto, nombreNivel } from '@/shared/escolar';
import { useTablero, type CursoTabla } from './api';
import { estadoCurso } from './estado';
import { ModalCurso } from './components/ModalCurso';

const VISIBLES = 5;

function FilaCurso({ c }: { c: CursoTabla }) {
  const navegar = useNavigate();
  const est = estadoCurso(c);
  const cupo = c.cupo_maximo ?? c.grupo_id?.cupo_maximo ?? 0;
  const lleno = cupo > 0 && c.inscritos >= cupo;
  return (
    <motion.div
      layout
      variants={aparecer}
      initial="inicial"
      animate="visible"
      exit={{ opacity: 0 }}
      onClick={() => navegar(`/cursos/${c._id}`)}
      className="flex cursor-pointer items-center gap-4 border-b border-borde px-5 py-3 transition-colors last:border-0 hover:bg-sutil/70"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className={cn('h-8 w-1 shrink-0 rounded-[4px]', c.docente_id ? 'bg-marca' : 'bg-peligro')} />
        <div className="min-w-0">
          <p className="truncate text-cuerpo-fuerte text-texto">{c.materia_id.nombre}</p>
          <p className="text-etiqueta text-texto-2">
            {c.materia_id.clave} · {c.grupo_id.nombre}
          </p>
        </div>
      </div>
      <p className="w-[70px] shrink-0 text-cuerpo text-texto">{c.grupo_id.nombre}</p>
      <div className="w-[200px] shrink-0">
        {c.docente_id ? (
          <div className="flex items-center gap-2.5">
            <Avatar nombre={c.docente_id.nombre_completo} />
            <p className="truncate text-cuerpo-fuerte text-texto">{c.docente_id.nombre_completo}</p>
          </div>
        ) : (
          <p className="text-cuerpo-fuerte text-peligro">Sin docente asignado</p>
        )}
      </div>
      <div className="flex w-[110px] shrink-0 flex-col gap-1.5">
        <p className="text-cuerpo text-texto">
          {c.inscritos} / {cupo || '—'}
        </p>
        <div className="h-1.5 w-[90px] overflow-hidden rounded-[8px] bg-pista">
          <motion.div className={cn('h-full rounded-[8px]', lleno ? 'bg-[#D29A2E]' : 'bg-marca')} initial={{ width: 0 }} animate={{ width: `${cupo ? Math.min(100, (c.inscritos / cupo) * 100) : 0}%` }} transition={{ duration: 0.6 }} />
        </div>
      </div>
      <p className="w-[150px] shrink-0 text-cuerpo text-texto">{horarioCorto(c.horario)}</p>
      <div className="w-[90px] shrink-0">
        <Chip estado={est.chip}>{est.texto}</Chip>
      </div>
      <div className="flex w-[90px] shrink-0 justify-end">
        <Button variante="secundario" onClick={(e) => (e.stopPropagation(), navegar(`/cursos/${c._id}`))}>
          Ver curso
        </Button>
      </div>
    </motion.div>
  );
}

function Seccion({ nivel, cursos }: { nivel: number; cursos: CursoTabla[] }) {
  const [todos, setTodos] = useState(false);
  const grupos = new Set(cursos.map((c) => c.grupo_id._id)).size;
  const lista = todos ? cursos : cursos.slice(0, VISIBLES);
  return (
    <Card padding="" className="w-full overflow-hidden">
      <div className="flex items-center gap-3 px-5 py-4">
        <h2 className="text-titulo-tarjeta text-texto">{nombreNivel(nivel)}</h2>
        <Chip estado="neutro">
          {cursos.length} curso{cursos.length !== 1 && 's'} · {grupos} grupo{grupos !== 1 && 's'}
        </Chip>
        <span className="flex-1" />
        {cursos.length > VISIBLES && (
          <button type="button" onClick={() => setTodos((v) => !v)} className="text-cuerpo-fuerte text-marca-fuerte hover:underline">
            {todos ? 'Ver menos' : `Ver los ${cursos.length} cursos`}
          </button>
        )}
      </div>
      <EncabezadoTabla>
        <p className="flex-1">Curso</p>
        <p className="w-[70px]">Grupo</p>
        <p className="w-[200px]">Docente</p>
        <p className="w-[110px]">Alumnos</p>
        <p className="w-[150px]">Horario</p>
        <p className="w-[90px]">Estado</p>
        <p className="w-[90px]" />
      </EncabezadoTabla>
      <AnimatePresence initial={false}>
        {lista.map((c) => (
          <FilaCurso key={c._id} c={c} />
        ))}
      </AnimatePresence>
    </Card>
  );
}

export default function CursosPage() {
  const q = useTablero();
  const navegar = useNavigate();
  const [params, setParams] = useSearchParams();
  const [nivel, setNivel] = useState('todos');
  const [docente, setDocente] = useState(params.get('sin_docente') ? 'sin' : '');
  const [busqueda, setBusqueda] = useState('');
  const [nuevo, setNuevo] = useState(false);
  const cursos = q.data?.cursos ?? [];

  const docentes = useMemo(() => {
    const m = new Map<string, string>();
    cursos.forEach((c) => c.docente_id && m.set(c.docente_id._id, c.docente_id.nombre_completo));
    return [...m].sort((a, b) => a[1].localeCompare(b[1], 'es'));
  }, [cursos]);

  const filtrados = useMemo(() => {
    const t = busqueda.trim().toLowerCase();
    return cursos
      .filter((c) => nivel === 'todos' || String(c.materia_id.nivel) === nivel)
      .filter((c) => !docente || (docente === 'sin' ? !c.docente_id : c.docente_id?._id === docente))
      .filter((c) => !t || `${c.materia_id.nombre} ${c.materia_id.clave} ${c.grupo_id.nombre}`.toLowerCase().includes(t))
      .sort((a, b) => a.grupo_id.nombre.localeCompare(b.grupo_id.nombre) || a.materia_id.nombre.localeCompare(b.materia_id.nombre, 'es'));
  }, [cursos, nivel, docente, busqueda]);

  const porNivel = useMemo(() => {
    const m = new Map<number, CursoTabla[]>();
    filtrados.forEach((c) => m.set(c.materia_id.nivel, [...(m.get(c.materia_id.nivel) ?? []), c]));
    return [...m].sort((a, b) => a[0] - b[0]);
  }, [filtrados]);

  const kpi = useMemo(() => {
    const activos = cursos.filter((c) => c.estado === 'activo');
    const carga = new Map<string, number>();
    activos.forEach((c) => c.docente_id && carga.set(c.docente_id._id, (carga.get(c.docente_id._id) ?? 0) + 1));
    return {
      activos: activos.length,
      niveles: new Set(activos.map((c) => c.materia_id.nivel)).size,
      grupos: new Set(activos.map((c) => c.grupo_id._id)).size,
      docentes: carga.size,
      sobrecargados: [...carga.values()].filter((n) => n > 4).length,
      sinDocente: activos.filter((c) => !c.docente_id).length,
    };
  }, [cursos]);

  const exportar = () => {
    descargarCsv(`cursos-${q.data?.periodo?.nombre ?? 'periodo'}.csv`, [
      ['Nivel', 'Materia', 'Clave', 'Grupo', 'Docente', 'Inscritos', 'Cupo', 'Horario', 'Estado', 'Promedio'],
      ...filtrados.map((c) => [nombreNivel(c.materia_id.nivel), c.materia_id.nombre, c.materia_id.clave, c.grupo_id.nombre, c.docente_id?.nombre_completo ?? 'Sin docente', c.inscritos, c.cupo_maximo ?? c.grupo_id.cupo_maximo, horarioCorto(c.horario), estadoCurso(c).texto, c.promedio]),
    ]);
    avisar.exito('Lista de cursos descargada');
  };

  return (
    <Pagina>
      <EncabezadoPagina
        titulo="Cursos"
        subtitulo={q.data?.periodo ? `${q.data.periodo.nombre} · organizado por ${'semestre'}` : 'Organizado por semestre'}
        acciones={
          <>
            <Button variante="secundario" onClick={() => navegar('/catalogos')}>
              Catálogos
            </Button>
            <Button variante="secundario" onClick={exportar} disabled={!cursos.length}>
              Exportar
            </Button>
            <Button onClick={() => setNuevo(true)}>+ Nuevo curso</Button>
          </>
        }
      />
      {q.isPending ? (
        <>
          <div className="grid grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[110px] rounded-tarjeta" />
            ))}
          </div>
          <Skeleton className="h-10 w-[560px]" />
          <Skeleton className="h-[320px] rounded-tarjeta" />
        </>
      ) : q.isError ? (
        <EstadoError onReintentar={() => q.refetch()} />
      ) : (
        <>
          <Escalonado className="grid grid-cols-4 gap-4">
            <KpiCard etiqueta="Cursos activos" valor={kpi.activos} nota={`en ${kpi.niveles} semestre${kpi.niveles !== 1 ? 's' : ''} · ${kpi.grupos} grupos`} />
            <KpiCard etiqueta="Estudiantes inscritos" valor={q.data.alumnos_inscritos} nota={<span className="text-exito">en este periodo</span>} />
            <KpiCard etiqueta="Docentes asignados" valor={kpi.docentes} nota={kpi.sobrecargados ? `${kpi.sobrecargados} con más de 4 cursos` : 'Carga equilibrada'} />
            <KpiCard
              etiqueta="Cursos sin docente"
              valor={kpi.sinDocente}
              nota={kpi.sinDocente ? <button className="text-advertencia hover:underline" onClick={() => setDocente('sin')}>Asígnalos antes de iniciar clases</button> : <span className="text-exito">Todo asignado</span>}
            />
          </Escalonado>
          <div className="flex items-center gap-3">
            <Segmentado
              id="niveles"
              tamano="sm"
              valor={nivel}
              onCambio={setNivel}
              opciones={[{ valor: 'todos', texto: 'Todos' }, ...[1, 2, 3, 4, 5, 6].map((n) => ({ valor: String(n), texto: nombreNivel(n) }))]}
            />
            <span className="flex-1" />
            <div className="w-[190px]">
              <Select
                aria-label="Docente"
                value={docente}
                onChange={(e) => {
                  setDocente(e.target.value);
                  if (params.get('sin_docente')) setParams({}, { replace: true });
                }}
                className="h-10"
              >
                <option value="">Todos los docentes</option>
                <option value="sin">Sin docente</option>
                {docentes.map(([id, n]) => (
                  <option key={id} value={id}>
                    {n}
                  </option>
                ))}
              </Select>
            </div>
            <Buscador className="w-[230px]" placeholder="Buscar curso o clave..." value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          </div>
          {porNivel.length === 0 ? (
            <EstadoVacio
              titulo={!q.data?.periodo ? 'No hay un periodo activo ni planeado' : cursos.length ? 'Ningún curso coincide con los filtros' : 'Aún no hay cursos en este periodo'}
              descripcion={!q.data?.periodo ? 'Genera los semestres del ciclo en Catálogos → Periodos.' : cursos.length ? 'Prueba con otro semestre, docente o búsqueda.' : 'Crea el primero con “Nuevo curso”.'}
              accion={!q.data?.periodo ? <Button onClick={() => navegar('/catalogos?tab=periodos')}>Ir a Periodos</Button> : !cursos.length ? <Button onClick={() => setNuevo(true)}>+ Nuevo curso</Button> : undefined}
            />
          ) : (
            <motion.div layout initial="inicial" animate="visible" variants={escalonado} className="flex flex-col gap-6">
              {porNivel.map(([n, lista]) => (
                <Seccion key={n} nivel={n} cursos={lista} />
              ))}
            </motion.div>
          )}
        </>
      )}
      <ModalCurso abierto={nuevo} onCerrar={() => setNuevo(false)} />
    </Pagina>
  );
}
