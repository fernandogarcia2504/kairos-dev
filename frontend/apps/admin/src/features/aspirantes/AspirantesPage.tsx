import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { formato } from '@kairos/api';
import { Avatar, Buscador, Button, Card, Chip, EncabezadoPagina, EncabezadoTabla, Escalonado, EstadoError, EstadoVacio, KpiCard, Pagina, Segmentado, Skeleton, cn, escalonado } from '@kairos/ui';
import { descargarCsv, nombreNivel } from '@/shared/escolar';
import { chipEstado, esEstadoManual, useAspirantes, useEstadosAdmision, useResumenAspirantes, type AspiranteLista } from './api';

type Pestana = 'todos' | 'por_revisar' | 'con_observaciones' | 'lista';

function useDebounce<T>(v: T, ms = 300) {
  const [x, setX] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setX(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return x;
}

/** Estado visible: si hay documentos subidos sin revisar, "Por revisar" manda sobre lo demás. */
function estadoVisible(a: AspiranteLista) {
  const s = a.solicitud.estado;
  if (s === 'aceptada' || s === 'rechazada' || s === 'lista' || s === 'con_observaciones' || esEstadoManual(s)) return s;
  if (a.documentos.some((d) => d.subido && d.estado === 'pendiente')) return 'por_revisar';
  return 'incompleto';
}

function Fila({ a, i }: { a: AspiranteLista; i: number }) {
  const navegar = useNavigate();
  const catalogo = useEstadosAdmision();
  const est = estadoVisible(a);
  const chip = chipEstado(est, catalogo.data);
  const ok = a.documentos.filter((d) => d.estado === 'aceptado').length;
  const total = a.documentos.length || 6;
  const completo = ok === total;
  const ir = () => navegar(`/aspirantes/${a._id}${est === 'lista' ? '?aceptar=1' : ''}`);
  return (
    <motion.div layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0, transition: { delay: i * 0.02 } }} exit={{ opacity: 0 }} onClick={() => navegar(`/aspirantes/${a._id}`)} className="flex cursor-pointer items-center gap-4 border-b border-borde px-5 py-2.5 transition-colors last:border-0 hover:bg-sutil/70">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar nombre={a.nombre_completo} tono={1} />
        <div className="min-w-0">
          <p className="truncate text-cuerpo-fuerte text-texto">{a.nombre_completo}</p>
          <p className="text-etiqueta text-texto-2">
            {nombreNivel(1)} · nuevo ingreso
            {!a.tiene_claves && a.solicitud.estado === 'registrada' && <span className="ml-1.5 font-semibold text-advertencia">· sin claves</span>}
          </p>
        </div>
      </div>
      <p className="w-[150px] text-cuerpo text-texto">{a.folio}</p>
      <p className="w-[130px] text-cuerpo text-texto">{formato.fecha(a.createdAt, { day: 'numeric', month: 'short', year: 'numeric' })}</p>
      <div className="flex w-[160px] flex-col gap-1.5">
        <p className="text-cuerpo text-texto">
          {ok} / {total} aceptados
        </p>
        <div className="h-1.5 w-[120px] overflow-hidden rounded-full bg-pista">
          <motion.div className={cn('h-full rounded-full', completo ? 'bg-marca' : 'bg-[#D29A2E]')} initial={{ width: 0 }} animate={{ width: `${(ok / total) * 100}%` }} transition={{ duration: 0.6, delay: 0.1 + i * 0.02 }} />
        </div>
      </div>
      <div className="w-[170px]">
        <Chip estado={chip.c}>{chip.t}</Chip>
      </div>
      <div className="flex w-[100px] justify-end">
        {est === 'lista' ? (
          <Button onClick={(e) => (e.stopPropagation(), ir())}>Aceptar</Button>
        ) : (
          <Button variante="secundario" onClick={(e) => (e.stopPropagation(), ir())}>
            {est === 'aceptada' || est === 'rechazada' ? 'Ver' : 'Revisar'}
          </Button>
        )}
      </div>
    </motion.div>
  );
}

export default function AspirantesPage() {
  const [params] = useSearchParams();
  const [pestana, setPestana] = useState<Pestana>(params.get('estado') === 'en_revision' ? 'por_revisar' : 'todos');
  const [texto, setTexto] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebounce(texto.trim());
  useEffect(() => setPage(1), [pestana, q]);
  const lista = useAspirantes({ ...(pestana !== 'todos' && { estado: pestana }), ...(q && { q }), page });
  const resumen = useResumenAspirantes();
  const r = resumen.data;
  const datos = lista.data;

  return (
    <Pagina>
      <EncabezadoPagina
        titulo="Aspirantes"
        subtitulo="Solicitudes de inscripción · Ciclo 2026–2027"
        acciones={
          <Button
            variante="secundario"
            tamano="lg"
            disabled={!datos?.datos.length}
            onClick={() =>
              datos &&
              descargarCsv('aspirantes.csv', [
                ['Nombre', 'Folio', 'Registro', 'Teléfono', 'Correo', 'Documentos aceptados', 'Estado'],
                ...datos.datos.map((a) => [a.nombre_completo, a.folio, formato.fecha(a.createdAt), a.medios_contacto?.telefono, a.medios_contacto?.email, `${a.documentos.filter((d) => d.estado === 'aceptado').length}/${a.documentos.length}`, chipEstado(estadoVisible(a)).t]),
              ])
            }
          >
            Exportar
          </Button>
        }
      />
      {resumen.isPending ? (
        <div className="grid grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[122px] rounded-tarjeta" />
          ))}
        </div>
      ) : (
        r && (
          <Escalonado className="grid grid-cols-4 gap-4">
            <KpiCard etiqueta="Solicitudes nuevas" valor={r.nuevas_7_dias} nota="Últimos 7 días" />
            <KpiCard etiqueta="Documentos por revisar" valor={r.documentos_por_revisar} nota={<span className="text-advertencia">de {r.aspirantes_con_documentos} aspirantes</span>} />
            <KpiCard etiqueta="Con observaciones" valor={r.por_estado.con_observaciones ?? 0} nota="Esperando corrección" />
            <KpiCard etiqueta="Aceptados este ciclo" valor={r.aceptados_anio} nota={<span className="text-exito">{r.por_estado.lista ?? 0} listos para aceptar</span>} />
          </Escalonado>
        )
      )}
      <Card padding="" className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4">
          <h2 className="text-titulo-tarjeta text-texto">Información de aspirantes</h2>
          <div className="flex items-center gap-3">
            <Segmentado
              id="asp"
              tamano="sm"
              valor={pestana}
              onCambio={setPestana}
              opciones={[
                { valor: 'todos', texto: 'Todos' },
                { valor: 'por_revisar', texto: 'Por revisar' },
                { valor: 'con_observaciones', texto: 'Con observaciones' },
                { valor: 'lista', texto: 'Listos' },
              ]}
            />
            <Buscador className="w-[240px]" placeholder="Buscar aspirante o folio…" value={texto} onChange={(e) => setTexto(e.target.value)} />
          </div>
        </div>
        <EncabezadoTabla>
          <p className="flex-1">Nombre completo</p>
          <p className="w-[150px]">Folio</p>
          <p className="w-[130px]">Registro</p>
          <p className="w-[160px]">Documentos</p>
          <p className="w-[170px]">Estado</p>
          <p className="w-[100px] text-right">Acción</p>
        </EncabezadoTabla>
        {lista.isPending ? (
          Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 border-b border-borde px-5 py-4">
              <Skeleton className="size-[30px] rounded-full" />
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-4 w-[120px]" />
              <Skeleton className="h-6 w-[120px] rounded-full" />
            </div>
          ))
        ) : lista.isError ? (
          <EstadoError className="m-5" onReintentar={() => lista.refetch()} />
        ) : !datos?.datos.length ? (
          <EstadoVacio className="py-12" titulo={q || pestana !== 'todos' ? 'Ningún aspirante coincide' : 'Aún no hay solicitudes'} descripcion={q || pestana !== 'todos' ? 'Prueba con otra pestaña o búsqueda.' : 'Llegan desde el pre-registro de la página de inicio.'} />
        ) : (
          <motion.div initial="inicial" animate="visible" variants={escalonado} style={{ opacity: lista.isFetching ? 0.6 : 1, transition: 'opacity 0.2s' }}>
            <AnimatePresence initial={false} mode="popLayout">
              {datos.datos.map((a, i) => (
                <Fila key={a._id} a={a} i={i} />
              ))}
            </AnimatePresence>
          </motion.div>
        )}
        {datos && datos.paginas > 1 && (
          <div className="flex items-center justify-between border-t border-borde px-5 py-3 text-pequeno text-texto-2">
            <span>
              {datos.total} aspirantes · página {datos.page} de {datos.paginas}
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
    </Pagina>
  );
}
