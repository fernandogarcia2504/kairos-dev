import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Buscador, Card, Chip, EncabezadoPagina, EstadoError, EstadoVacio, Pagina, Segmentado, Select, Skeleton, aparecer, cn } from '@kairos/ui';
import { useSesion } from '@/features/auth/hooks';
import { usePeriodos } from '@/shared/catalogos';
import { nombreNivel, UNIDAD } from '@/shared/escolar';
import { useTablero, type CursoTabla } from '@/features/cursos/api';
import { aulaUrl } from './api';
import { proximaClase } from './util';

function TarjetaCurso({ c, anterior }: { c: CursoTabla; anterior: boolean }) {
  const navegar = useNavigate();
  const proxima = anterior ? null : proximaClase(c.horario);
  return (
    <motion.div layout variants={aparecer} initial="inicial" animate="visible" exit={{ opacity: 0, scale: 0.98 }}>
      <Card padding="p-0" initial={false} animate="visible" className="flex h-full flex-col overflow-hidden transition-shadow hover:shadow-modal">
        <button type="button" onClick={() => navegar(`/cursos/${c._id}`)} className="flex flex-col gap-3 px-5 pt-5 pb-4 text-left">
          <div className="flex flex-wrap gap-2">
            <Chip>Grupo {c.grupo_id.nombre}</Chip>
            <Chip estado="contorno">{c.inscritos} alumnos</Chip>
            {c.en_riesgo > 0 && <Chip estado="peligro">{c.en_riesgo} en riesgo</Chip>}
          </div>
          <p className="text-titulo-tarjeta text-texto">{c.materia_id.nombre}</p>
          <div className="flex items-center gap-2.5">
            <span className="text-etiqueta text-texto-2">Avance del temario</span>
            <div className="h-1.5 w-[124px] overflow-hidden rounded-[8px] bg-pista">
              <motion.div className="h-full rounded-[8px] bg-marca" initial={{ width: 0 }} animate={{ width: `${c.avance ?? 0}%` }} transition={{ duration: 0.7, ease: 'easeOut' }} />
            </div>
            <span className="text-etiqueta text-texto">{c.avance ?? 0}%</span>
          </div>
        </button>
        <div className="grid grid-cols-3 gap-4 border-t border-borde px-5 py-3.5">
          <div>
            <p className="text-etiqueta text-texto-2">Promedio</p>
            <p className={cn('text-cuerpo-fuerte', c.promedio != null && c.promedio < 7 ? 'text-peligro' : 'text-texto')}>{c.promedio?.toFixed(1) ?? '—'}</p>
          </div>
          <div>
            <p className="text-etiqueta text-texto-2">Por calificar</p>
            <p className={cn('text-cuerpo-fuerte', c.por_calificar ? 'text-advertencia' : 'text-texto')}>{c.por_calificar ?? 0}</p>
          </div>
          <div>
            <p className="text-etiqueta text-texto-2">{anterior ? 'Asistencia' : 'Próxima clase'}</p>
            <p className="text-cuerpo-fuerte text-texto">{anterior ? (c.asistencia != null ? `${c.asistencia}%` : '—') : (proxima ?? 'Sin horario')}</p>
          </div>
        </div>
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-borde bg-sutil px-5 py-3">
          {c.aula_virtual_url && !anterior ? (
            <a href={aulaUrl(c.aula_virtual_url)} target="_blank" rel="noreferrer" className="text-cuerpo-fuerte text-marca-fuerte hover:underline">
              Entrar a clase en línea
            </a>
          ) : (
            <span className="text-pequeno text-texto-2">{anterior ? 'Ciclo cerrado' : 'Sin aula virtual'}</span>
          )}
          <Link to={`/cursos/${c._id}`} className="flex h-10 items-center rounded-control bg-marca-fuerte px-4 text-boton text-white transition-colors hover:bg-[#0f6a4e]">
            Abrir curso
          </Link>
        </div>
      </Card>
    </motion.div>
  );
}

export default function MisCursosPage() {
  const { data: perfil } = useSesion();
  const periodos = usePeriodos();
  const [ciclo, setCiclo] = useState<'actual' | 'anteriores'>('actual');
  const [periodoAnterior, setPeriodoAnterior] = useState('');
  const [nivel, setNivel] = useState('');
  const [busqueda, setBusqueda] = useState('');

  const anteriores = (periodos.data ?? []).filter((p) => p.estado === 'cerrado').sort((a, b) => +new Date(b.fecha_inicio) - +new Date(a.fecha_inicio));
  const periodoElegido = ciclo === 'anteriores' ? periodoAnterior || anteriores[0]?._id : undefined;
  const q = useTablero(periodoElegido);
  const anterior = ciclo === 'anteriores';

  const grupos = useMemo(() => {
    const t = busqueda.trim().toLowerCase();
    const lista = (q.data?.cursos ?? []).filter((c) => (!nivel || String(c.materia_id.nivel) === nivel) && (!t || `${c.materia_id.nombre} ${c.grupo_id.nombre}`.toLowerCase().includes(t)));
    const m = new Map<number, CursoTabla[]>();
    lista.forEach((c) => m.set(c.materia_id.nivel, [...(m.get(c.materia_id.nivel) ?? []), c]));
    return [...m.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([n, cs]) => ({
        nivel: n,
        cursos: cs.sort((a, b) => a.grupo_id.nombre.localeCompare(b.grupo_id.nombre)),
      }));
  }, [q.data, nivel, busqueda]);
  const niveles = [...new Set((q.data?.cursos ?? []).map((c) => c.materia_id.nivel))].sort((a, b) => a - b);

  return (
    <Pagina>
      <EncabezadoPagina titulo="Mis cursos" subtitulo={[perfil?.nombre_completo, q.data?.periodo && `Ciclo escolar ${q.data.periodo.ciclo ?? q.data.periodo.nombre}`].filter(Boolean).join(' · ')} />
      <div className="flex flex-wrap items-center gap-3">
        <Segmentado
          id="ciclo"
          tamano="sm"
          opciones={[
            { valor: 'actual', texto: 'Ciclo actual' },
            { valor: 'anteriores', texto: 'Ciclos anteriores' },
          ]}
          valor={ciclo}
          onCambio={setCiclo}
        />
        {anterior && anteriores.length > 1 && (
          <div className="w-[200px] shrink-0">
            <Select aria-label="Ciclo" value={periodoElegido} onChange={(e) => setPeriodoAnterior(e.target.value)} className="h-10">
              {anteriores.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.nombre}
                </option>
              ))}
            </Select>
          </div>
        )}
        <div className="flex-1" />
        <div className="w-[180px] shrink-0">
          <Select aria-label={`Filtrar por ${UNIDAD}`} value={nivel} onChange={(e) => setNivel(e.target.value)} className="h-10">
            <option value="">Todos los {UNIDAD}s</option>
            {niveles.map((n) => (
              <option key={n} value={n}>
                {nombreNivel(n)}
              </option>
            ))}
          </Select>
        </div>
        <Buscador placeholder="Buscar curso…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} className="w-[230px]" />
      </div>

      {q.isPending ? (
        <div className="grid grid-cols-2 gap-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[230px] rounded-tarjeta" />
          ))}
        </div>
      ) : q.isError ? (
        <EstadoError onReintentar={() => q.refetch()} />
      ) : !anterior && !q.data?.periodo ? (
        <EstadoVacio titulo="No hay un periodo activo" descripcion="Cuando Control Escolar abra el siguiente semestre, tus cursos aparecerán aquí." />
      ) : anterior && !anteriores.length ? (
        <EstadoVacio titulo="Aún no hay ciclos anteriores" descripcion="Cuando Control Escolar cierre un ciclo, sus cursos aparecerán aquí." />
      ) : !grupos.length ? (
        <EstadoVacio
          titulo={busqueda || nivel ? 'Ningún curso coincide' : 'No tienes cursos asignados'}
          descripcion={busqueda || nivel ? 'Prueba con otro filtro.' : 'Control Escolar te asigna los cursos de cada ciclo.'}
        />
      ) : (
        <div className="flex flex-col gap-6">
          {grupos.map((g) => (
            <section key={g.nivel} className="flex flex-col gap-3">
              <div className="flex items-center gap-2.5">
                <h2 className="text-subtitulo text-texto">{nombreNivel(g.nivel)}</h2>
                <Chip>
                  {g.cursos.length} {g.cursos.length === 1 ? 'curso' : 'cursos'}
                </Chip>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <AnimatePresence mode="popLayout">
                  {g.cursos.map((c) => (
                    <TarjetaCurso key={c._id} c={c} anterior={anterior} />
                  ))}
                </AnimatePresence>
              </div>
            </section>
          ))}
        </div>
      )}
    </Pagina>
  );
}
