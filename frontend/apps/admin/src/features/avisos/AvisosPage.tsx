import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { ApiError, formato } from '@kairos/api';
import { Buscador, Button, Card, Chip, EncabezadoPagina, EncabezadoTabla, Escalonado, EstadoError, EstadoVacio, KpiCard, MenuAcciones, Modal, Pagina, Segmentado, Select, Skeleton, avisar } from '@kairos/ui';
import { ALCANCE, CHIP_ESTADO, estadoAviso, useAvisos, useEliminarAviso, type AvisoAdmin, type EstadoVisible } from './api';
import { ModalAviso } from './ModalAviso';

type Pestana = 'todos' | 'programado' | 'activo' | 'vencido' | 'borrador';
const fechaLarga = (f?: string | null) => (f ? formato.fechaLarga(f).replace(/ de /g, ' ') : '—');

export default function AvisosPage({ nuevo = false }: { nuevo?: boolean }) {
  const navegar = useNavigate();
  const q = useAvisos();
  const eliminar = useEliminarAviso();
  const [pestana, setPestana] = useState<Pestana>('todos');
  const [destino, setDestino] = useState('');
  const [texto, setTexto] = useState('');
  const [editando, setEditando] = useState<AvisoAdmin | undefined>();
  const [borrar, setBorrar] = useState<AvisoAdmin | null>(null);

  const lista = useMemo(() => (q.data ?? []).map((a) => ({ a, e: estadoAviso(a) as EstadoVisible })), [q.data]);
  const filtrados = useMemo(() => {
    const t = texto.trim().toLowerCase();
    return lista.filter(({ a, e }) => (pestana === 'todos' || e === pestana) && (!destino || a.destinatarios.alcance === destino) && (!t || `${a.titulo} ${a.mensaje}`.toLowerCase().includes(t)));
  }, [lista, pestana, destino, texto]);
  const semana = Date.now() + 7 * 864e5;
  const kpi = {
    vigentes: lista.filter((x) => x.e === 'activo').length,
    vencen: lista.filter((x) => x.e === 'activo' && x.a.fecha_limite && +new Date(x.a.fecha_limite) <= semana).length,
    programados: lista.filter((x) => x.e === 'programado').length,
  };

  const abrirNuevo = () => navegar('/avisos/nuevo');
  const cerrar = () => (setEditando(undefined), nuevo && navegar('/avisos', { replace: true }));

  async function confirmarBorrado() {
    if (!borrar) return;
    try {
      await eliminar.mutateAsync(borrar._id);
      avisar.exito('Aviso eliminado');
      setBorrar(null);
    } catch (e) {
      avisar.error('No se pudo eliminar', e instanceof ApiError ? e.message : undefined);
    }
  }

  return (
    <Pagina>
      <EncabezadoPagina
        titulo="Avisos"
        acciones={
          <motion.button type="button" whileTap={{ scale: 0.92 }} whileHover={{ rotate: 90 }} aria-label="Nuevo aviso" title="Nuevo aviso" onClick={abrirNuevo} className="flex size-10 items-center justify-center rounded-control bg-marca text-white transition-colors hover:bg-marca-fuerte">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </motion.button>
        }
      />
      <div className="-mt-2 flex justify-end gap-3">
        <div className="w-[200px]">
          <Select aria-label="Destinatarios" value={destino} onChange={(e) => setDestino(e.target.value)}>
            <option value="">Destinatarios</option>
            {Object.entries(ALCANCE).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </div>
        <Buscador className="h-11 w-[260px]" placeholder="Buscar aviso…" value={texto} onChange={(e) => setTexto(e.target.value)} />
      </div>

      {q.isPending ? (
        <>
          <div className="grid grid-cols-3 gap-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-[100px] rounded-tarjeta" />
            ))}
          </div>
          <Skeleton className="h-[300px] rounded-tarjeta" />
        </>
      ) : q.isError ? (
        <EstadoError onReintentar={() => q.refetch()} />
      ) : (
        <>
          <Escalonado className="grid grid-cols-3 gap-4">
            <KpiCard etiqueta="Vigentes" valor={kpi.vigentes} />
            <KpiCard etiqueta="Vencen esta semana" valor={kpi.vencen} />
            <KpiCard etiqueta="Programados" valor={kpi.programados} />
          </Escalonado>
          <Card padding="" className="overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4">
              <h2 className="text-titulo-tarjeta text-texto">Historial de avisos</h2>
              <Segmentado
                id="av"
                tamano="sm"
                valor={pestana}
                onCambio={setPestana}
                opciones={[
                  { valor: 'todos', texto: 'Todos' },
                  { valor: 'programado', texto: 'Programados' },
                  { valor: 'activo', texto: 'Vigentes' },
                  { valor: 'vencido', texto: 'Vencidos' },
                  { valor: 'borrador', texto: 'Borradores' },
                ]}
              />
            </div>
            <EncabezadoTabla>
              <p className="flex-1">Aviso</p>
              <p className="w-[140px]">Dirigido a</p>
              <p className="w-[160px]">Publicación</p>
              <p className="w-[160px]">Fecha límite</p>
              <p className="w-[110px] text-right">Estado</p>
              <p className="w-8" />
            </EncabezadoTabla>
            {filtrados.length === 0 ? (
              <EstadoVacio
                className="py-12"
                titulo={lista.length ? 'Ningún aviso coincide' : 'Aún no has publicado avisos'}
                descripcion={lista.length ? 'Prueba con otra pestaña o búsqueda.' : 'Comunica fechas, eventos y recordatorios a toda la escuela o a un grupo.'}
                accion={!lista.length ? <Button onClick={abrirNuevo}>Nuevo aviso</Button> : undefined}
              />
            ) : (
              <AnimatePresence initial={false}>
                {filtrados.map(({ a, e }) => (
                  <motion.div
                    key={a._id}
                    layout
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setEditando(a)}
                    className="flex cursor-pointer items-center gap-4 border-b border-borde px-5 py-3.5 transition-colors last:border-0 hover:bg-sutil/70"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-cuerpo-fuerte text-texto">{a.titulo}</p>
                      <p className="truncate text-pequeno text-texto-2">{a.mensaje}</p>
                    </div>
                    <div className="w-[140px]">
                      <Chip estado="contorno">{ALCANCE[a.destinatarios.alcance] ?? a.destinatarios.alcance}</Chip>
                    </div>
                    <p className="w-[160px] text-cuerpo text-texto">{e === 'borrador' ? '—' : fechaLarga(a.fecha_publicacion)}</p>
                    <p className="w-[160px] text-cuerpo text-texto">{fechaLarga(a.fecha_limite)}</p>
                    <div className="flex w-[110px] flex-col items-end gap-0.5">
                      <Chip estado={CHIP_ESTADO[e].c}>{CHIP_ESTADO[e].t}</Chip>
                      {!!a.total_enterados && <span className="text-etiqueta text-texto-2">{a.total_enterados} enterados</span>}
                    </div>
                    <div className="w-8" onClick={(ev) => ev.stopPropagation()}>
                      <MenuAcciones
                        opciones={[
                          { texto: 'Editar', onClick: () => setEditando(a) },
                          { texto: 'Eliminar', peligro: true, onClick: () => setBorrar(a) },
                        ]}
                      />
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            )}
          </Card>
        </>
      )}
      <ModalAviso abierto={nuevo || !!editando} onCerrar={cerrar} aviso={editando} />
      <Modal
        abierto={!!borrar}
        onCerrar={() => setBorrar(null)}
        titulo="¿Eliminar este aviso?"
        descripcion={borrar ? `“${borrar.titulo}” dejará de verse para todos los destinatarios.` : undefined}
        ancho={460}
        pie={
          <>
            <Button variante="secundario" onClick={() => setBorrar(null)}>
              Cancelar
            </Button>
            <Button variante="peligro" cargando={eliminar.isPending} onClick={confirmarBorrado}>
              Eliminar
            </Button>
          </>
        }
      />
    </Pagina>
  );
}
