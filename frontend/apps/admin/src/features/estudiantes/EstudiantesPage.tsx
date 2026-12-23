import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Buscador, Button, Card, EncabezadoPagina, EncabezadoTabla, EstadoError, EstadoVacio, Pagina, Select, Skeleton, cn, escalonado } from '@kairos/ui';
import { useGrupos } from '@/shared/catalogos';
import { descargarCsv, nombreNivel } from '@/shared/escolar';
import { grupoHistorico, useAlumnos } from './api';
import { ModalAsignarGrupo } from './components/ModalAsignarGrupo';

const telefono = (t?: string) => {
  const d = (t ?? '').replace(/\D/g, '');
  return d.length === 10 ? `${d.slice(0, 2)} ${d.slice(2, 6)} ${d.slice(6)}` : t || '—';
};

function useDebounce<T>(v: T, ms = 300) {
  const [x, setX] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setX(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return x;
}

export default function EstudiantesPage() {
  const navegar = useNavigate();
  const grupos = useGrupos();
  const [texto, setTexto] = useState('');
  const [filtro, setFiltro] = useState('');
  const [page, setPage] = useState(1);
  const [asignar, setAsignar] = useState(false);
  const q = useDebounce(texto.trim());
  useEffect(() => setPage(1), [q, filtro]);
  const [tipo, valor] = filtro.split(':');
  const lista = useAlumnos({ ...(q && { q }), ...(tipo === 'grupo' && { grupo_id: valor }), ...(tipo === 'estado' && { estado: valor }), ...(tipo === 'sin_grupo' && { sin_grupo: 'true' }), page });
  const sinGrupo = tipo === 'sin_grupo';
  const datos = lista.data;

  return (
    <Pagina>
      <EncabezadoPagina
        titulo="Estudiantes"
        acciones={
          <div className="flex gap-3">
          {sinGrupo && (
            <Button disabled={!datos?.datos.length} onClick={() => setAsignar(true)}>
              Asignar grupo
            </Button>
          )}
          <Button
            variante="secundario"
            disabled={!datos?.datos.length}
            onClick={() =>
              datos &&
              descargarCsv('estudiantes.csv', [
                ['Nombre completo', 'Matrícula', 'Salón', 'Teléfono', 'Correo', 'Estado'],
                ...datos.datos.map((a) => [a.nombre_completo, a.matricula, a.academico?.grupo_actual_id?.nombre ?? nombreNivel(a.academico?.nivel_actual), a.medios_contacto?.telefono, a.medios_contacto?.email, a.estado]),
              ])
            }
          >
            Exportar
          </Button>
          </div>
        }
      />
      <Card padding="" className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4">
          <h2 className="text-titulo-tarjeta text-texto">Información de estudiantes</h2>
          <div className="flex items-center gap-3">
            <div className="w-[180px]">
              <Select aria-label="Filtrar" value={filtro} onChange={(e) => setFiltro(e.target.value)} className="h-10">
                <option value="">Filtrar por…</option>
                <option value="sin_grupo:1">Sin grupo</option>
                <optgroup label="Grupo">
                  {(grupos.data ?? []).map((g) => (
                    <option key={g._id} value={`grupo:${g._id}`}>
                      Grupo {g.nombre}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Estado">
                  <option value="estado:baja_temporal">Baja temporal</option>
                  <option value="estado:baja">Baja definitiva</option>
                  <option value="estado:egresado">Egresados</option>
                </optgroup>
              </Select>
            </div>
            <Buscador className="w-[240px]" placeholder="Buscar estudiante…" value={texto} onChange={(e) => setTexto(e.target.value)} />
          </div>
        </div>
        <EncabezadoTabla>
          <p className="flex-1">Nombre completo</p>
          <p className="w-[170px]">Matrícula</p>
          <p className="w-[170px]">Salón</p>
          <p className="w-[170px]">Teléfono</p>
          <p className="w-[100px] text-right">Acción</p>
        </EncabezadoTabla>
        {lista.isPending ? (
          Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 border-b border-borde px-5 py-[18px]">
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-4 w-[150px]" />
              <Skeleton className="h-4 w-[150px]" />
              <Skeleton className="h-4 w-[150px]" />
            </div>
          ))
        ) : lista.isError ? (
          <EstadoError className="m-5" onReintentar={() => lista.refetch()} />
        ) : !datos?.datos.length ? (
          <EstadoVacio className="py-12" titulo={sinGrupo && !q ? 'Todos los estudiantes tienen grupo' : q || filtro ? 'Nadie coincide con la búsqueda' : 'Aún no hay estudiantes'} descripcion={sinGrupo && !q ? 'Nadie está pendiente de asignar.' : q || filtro ? 'Prueba con otro nombre, matrícula o filtro.' : 'Los aspirantes aparecen aquí cuando los aceptas.'} />
        ) : (
          <motion.div initial="inicial" animate="visible" variants={escalonado} style={{ opacity: lista.isFetching ? 0.6 : 1, transition: 'opacity 0.2s' }}>
            <AnimatePresence initial={false} mode="popLayout">
              {datos.datos.map((a, i) => (
                <motion.div
                  key={a._id}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0, transition: { delay: i * 0.015 } }}
                  exit={{ opacity: 0 }}
                  onClick={() => navegar(`/estudiantes/${a._id}`)}
                  className="flex cursor-pointer items-center gap-4 border-b border-borde px-5 py-2.5 transition-colors last:border-0 hover:bg-sutil/70"
                >
                  <p className={cn('flex-1 truncate text-cuerpo-fuerte', a.estado === 'estudiante' ? 'text-texto' : 'text-texto-2')}>
                    {a.nombre_completo}
                    {a.estado !== 'estudiante' && <span className="ml-2 text-etiqueta font-normal">({a.estado})</span>}
                  </p>
                  <p className="w-[170px] text-cuerpo text-texto">{a.matricula}</p>
                  <p className="w-[170px] text-cuerpo text-texto">{a.academico?.grupo_actual_id?.nombre ? `Grupo ${a.academico.grupo_actual_id.nombre}${grupoHistorico(a.academico.grupo_actual_id) ? ' (histórico)' : ''}` : nombreNivel(a.academico?.nivel_actual) || '—'}</p>
                  <p className="w-[170px] text-cuerpo text-texto">{telefono(a.medios_contacto?.telefono)}</p>
                  <div className="flex w-[100px] justify-end">
                    <Button variante="secundario" onClick={(e) => (e.stopPropagation(), navegar(`/estudiantes/${a._id}`))}>
                      Ver más
                    </Button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        )}
        {datos && datos.paginas > 1 && (
          <div className="flex items-center justify-between border-t border-borde px-5 py-3 text-pequeno text-texto-2">
            <span>
              {datos.total} estudiantes · página {datos.page} de {datos.paginas}
            </span>
            <span className="flex gap-2">
              <Button variante="secundario" tamano="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Anterior
              </Button>
              <Button variante="secundario" tamano="sm" disabled={page >= datos.paginas} onClick={() => setPage((p) => p + 1)}>
                Siguiente
              </Button>
            </span>
          </div>
        )}
      </Card>
      <ModalAsignarGrupo
        abierto={asignar}
        onCerrar={() => setAsignar(false)}
        alumnos={(datos?.datos ?? []).map((a) => ({ _id: a._id, nombre_completo: a.nombre_completo, matricula: a.matricula, nivel: a.academico?.nivel_actual }))}
      />
    </Pagina>
  );
}
