import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { formato, type Material } from '@kairos/api';
import { Buscador, Button, Card, Chip, EstadoError, EstadoVacio, KpiCard, MenuAcciones, Modal, Segmentado, Skeleton, avisar, cn, type EstadoChip } from '@kairos/ui';
import { AccionesCurso, useCursoActual } from '../CursoMaestroPage';
import { useEliminarMaterial, useGuardarMaterial, useGuardarUnidades, useMaterialCurso, type MaterialResumen } from '../api';
import { IconoMaterial, ModalMaterial, ModalUnidad, tipoMaterial } from './ModalMaterial';

const plural = (n: number, p: string) => `${n} ${p}${n === 1 ? '' : 's'}`;

type Filtro = 'todo' | 'video' | 'documento' | 'enlace' | 'borradores';
export const ESTADO_MATERIAL: Record<Material['estado'], { texto: string; chip: EstadoChip }> = {
  publicado: { texto: 'Publicado', chip: 'exito' },
  programado: { texto: 'Programado', chip: 'info' },
  borrador: { texto: 'Borrador', chip: 'contorno' },
};

export function detalleMaterial(m: Material) {
  const partes: string[] = [tipoMaterial(m.tipo).texto];
  if (m.tipo === 'enlace') partes.splice(0, 1, 'Enlace externo', m.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]);
  if (m.duracion) partes.push(m.duracion);
  if (m.tamano) partes.push(m.tamano);
  if (m.estado === 'programado' && m.fecha_publicacion) partes.push(`se publica el ${formato.fecha(m.fecha_publicacion)} ${formato.hora(m.fecha_publicacion)}`);
  else if (m.tipo !== 'enlace' && m.tipo !== 'video') partes.push(m.permitir_descarga ? 'descarga permitida' : 'solo en el navegador');
  return partes.join(' · ');
}

function Ojo({ visible }: { visible: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.3" />
      {!visible && <path d="M2.5 13.5l11-11" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />}
    </svg>
  );
}

export function TabMaterial() {
  const curso = useCursoActual();
  const navegar = useNavigate();
  const q = useMaterialCurso(curso._id);
  const guardar = useGuardarMaterial(curso._id);
  const eliminar = useEliminarMaterial(curso._id);
  const unidadesM = useGuardarUnidades(curso._id);
  const [filtro, setFiltro] = useState<Filtro>('todo');
  const [busqueda, setBusqueda] = useState('');
  const [manual, setManual] = useState<Map<number, boolean>>(new Map());
  const [modal, setModal] = useState<{
    material?: Material;
    unidad?: number;
  } | null>(null);
  const [nuevaUnidad, setNuevaUnidad] = useState(false);
  const [borrar, setBorrar] = useState<Material | null>(null);

  const d = q.data;
  const inscritos = d?.inscritos ?? 0;
  const material = d?.material ?? [];
  const unidades = d?.unidades ?? [];

  const kpis = useMemo(() => {
    const pub = material.filter((m) => m.estado === 'publicado');
    const cuenta = (t: Material['tipo']) => pub.filter((m) => m.tipo === t).length;
    const videos = pub.filter((m) => m.tipo === 'video').sort((a, b) => +new Date(b.fecha_publicacion ?? 0) - +new Date(a.fecha_publicacion ?? 0));
    const semana = Date.now() + 7 * 864e5;
    return {
      publicados: pub.length,
      desglose: [plural(cuenta('video'), 'video'), plural(cuenta('documento') + cuenta('presentacion'), 'documento'), plural(cuenta('enlace'), 'enlace')].join(' · '),
      vistos: pub.length ? Math.round(pub.reduce((s, m) => s + m.avance_promedio, 0) / pub.length) : null,
      ultimoVideo: videos[0],
      programados: material.filter((m) => m.estado === 'programado').length,
      estaSemana: material.filter((m) => m.estado === 'programado' && m.fecha_publicacion && +new Date(m.fecha_publicacion) <= semana).length,
    };
  }, [material]);

  const secciones = useMemo(() => {
    const t = busqueda.trim().toLowerCase();
    const pasa = (m: MaterialResumen) =>
      (filtro === 'todo' || (filtro === 'borradores' ? m.estado !== 'publicado' : filtro === 'documento' ? m.tipo === 'documento' || m.tipo === 'presentacion' : m.tipo === filtro)) &&
      (!t || m.titulo.toLowerCase().includes(t));
    const nums = [...new Set([...unidades.map((u) => u.numero), ...material.map((m) => m.unidad ?? 0)])].sort((a, b) => b - a);
    const ahora = new Date();
    return nums
      .map((n) => {
        const u = unidades.find((x) => x.numero === n);
        const todos = material.filter((m) => (m.unidad ?? 0) === n);
        const actual = !!u?.fecha_inicio && new Date(u.fecha_inicio) <= ahora && (!u.fecha_fin || new Date(u.fecha_fin) >= ahora);
        const terminada = !!u?.fecha_fin && new Date(u.fecha_fin) < ahora;
        const futura = !!u?.fecha_inicio && new Date(u.fecha_inicio) > ahora;
        const nota = [
          todos.length ? `${todos.length} ${todos.length === 1 ? 'material' : 'materiales'}` : 'Sin materiales',
          terminada
            ? 'completada'
            : futura
              ? `empieza el ${formato.fecha(u!.fecha_inicio)}`
              : u?.fecha_inicio && u.fecha_fin
                ? `${formato.fecha(u.fecha_inicio)} – ${formato.fecha(u.fecha_fin)}`
                : null,
        ]
          .filter(Boolean)
          .join(' · ');
        return {
          futura,
          numero: n,
          titulo: n ? `Unidad ${n}${u?.titulo ? ` · ${u.titulo}` : ''}` : 'Sin unidad',
          nota,
          actual,
          items: todos.filter(pasa),
        };
      })
      .filter((s) => s.items.length || (!busqueda && filtro === 'todo' && s.numero))
      .sort((a, b) => Number(b.actual) - Number(a.actual) || Number(a.futura) - Number(b.futura) || (a.futura ? a.numero - b.numero : b.numero - a.numero));
  }, [material, unidades, filtro, busqueda]);

  // Abiertas por defecto: la primera, la unidad en curso y todas si hay búsqueda o filtro
  const abierta = (n: number, actual: boolean, i: number) => manual.get(n) ?? (i === 0 || actual || !!busqueda || filtro !== 'todo');

  async function cambiarVisibilidad(m: Material) {
    const publicar = m.estado !== 'publicado';
    try {
      await guardar.mutateAsync({
        id: m._id,
        datos: {
          estado: publicar ? 'publicado' : 'borrador',
          ...(publicar && { fecha_publicacion: new Date().toISOString() }),
        },
      });
      avisar.exito(publicar ? 'Material publicado' : 'Material oculto para los alumnos');
    } catch (e) {
      avisar.error('No se pudo cambiar', (e as Error).message);
    }
  }

  return (
    <>
      <AccionesCurso>
        <Button variante="secundario" onClick={() => setNuevaUnidad(true)}>
          + Nueva unidad
        </Button>
        <Button onClick={() => setModal({})}>+ Subir material</Button>
      </AccionesCurso>
      <ModalMaterial abierto={!!modal} onCerrar={() => setModal(null)} material={modal?.material} unidadInicial={modal?.unidad} unidades={unidades} />
      <ModalUnidad
        abierto={nuevaUnidad}
        onCerrar={() => setNuevaUnidad(false)}
        unidades={unidades}
        guardando={unidadesM.isPending}
        onGuardar={async (u) => {
          await unidadesM.mutateAsync(u);
          avisar.exito('Unidad creada');
        }}
      />
      <Modal
        abierto={!!borrar}
        onCerrar={() => setBorrar(null)}
        titulo="¿Eliminar el material?"
        descripcion={borrar?.titulo}
        pie={
          <>
            <Button variante="secundario" onClick={() => setBorrar(null)}>
              Cancelar
            </Button>
            <Button
              variante="peligro"
              cargando={eliminar.isPending}
              onClick={async () => {
                try {
                  await eliminar.mutateAsync(borrar!._id);
                  avisar.exito('Material eliminado');
                  setBorrar(null);
                } catch (e) {
                  avisar.error('No se pudo eliminar', (e as Error).message);
                }
              }}
            >
              Eliminar
            </Button>
          </>
        }
      >
        <p className="text-cuerpo text-texto-2">Los alumnos dejarán de verlo y se pierde el registro de quién lo vio.</p>
      </Modal>

      {q.isPending ? (
        <>
          <div className="grid grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[100px] rounded-tarjeta" />
            ))}
          </div>
          <Skeleton className="h-[360px] rounded-tarjeta" />
        </>
      ) : q.isError ? (
        <EstadoError onReintentar={() => q.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-4 gap-4">
            <KpiCard etiqueta="Materiales publicados" valor={kpis.publicados} nota={kpis.desglose} />
            <KpiCard etiqueta="Vistos por el grupo" valor={kpis.vistos != null ? `${kpis.vistos} %` : '—'} nota="promedio de avance en material" />
            <KpiCard
              etiqueta="Último video"
              valor={kpis.ultimoVideo ? `${kpis.ultimoVideo.vistos} / ${inscritos}` : '—'}
              nota={kpis.ultimoVideo ? <span className="text-advertencia">alumnos lo han visto</span> : 'Aún no hay videos'}
            />
            <KpiCard etiqueta="Programados" valor={kpis.programados} nota={kpis.estaSemana ? `${kpis.estaSemana} se publican esta semana` : 'Nada esta semana'} />
          </div>
          <div className="flex items-center gap-3">
            <Segmentado
              id="filtro-material"
              tamano="sm"
              opciones={[
                { valor: 'todo', texto: 'Todo' },
                { valor: 'video', texto: 'Videos' },
                { valor: 'documento', texto: 'Documentos' },
                { valor: 'enlace', texto: 'Enlaces' },
                { valor: 'borradores', texto: 'Borradores' },
              ]}
              valor={filtro}
              onCambio={setFiltro}
            />
            <div className="flex-1" />
            <Buscador placeholder="Buscar material…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} className="w-[220px]" />
          </div>
          {!secciones.length ? (
            <EstadoVacio
              titulo={material.length ? 'Nada coincide' : 'Aún no hay material'}
              descripcion={material.length ? 'Prueba con otro filtro.' : 'Crea las unidades del temario y sube videos, documentos o enlaces.'}
              accion={!material.length && <Button onClick={() => setModal({})}>+ Subir material</Button>}
            />
          ) : (
            <div className="flex flex-col gap-3">
              {secciones.map((s, i) => {
                const open = abierta(s.numero, s.actual, i);
                return (
                  <Card key={s.numero} padding="p-0" className="overflow-hidden">
                    <div className={cn('flex items-center gap-3 px-5 py-4', open && s.items.length && 'border-b border-borde bg-sutil')}>
                      <button type="button" aria-expanded={open} onClick={() => setManual((m) => new Map(m).set(s.numero, !open))} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                        <motion.span animate={{ rotate: open ? 0 : -90 }} className="text-texto-2">
                          ⌄
                        </motion.span>
                        <span className="min-w-0">
                          <span className="block truncate text-subtitulo text-texto">{s.titulo}</span>
                          <span className="block text-etiqueta text-texto-2">{s.nota}</span>
                        </span>
                      </button>
                      <button type="button" onClick={() => setModal({ unidad: s.numero || undefined })} className="text-cuerpo-fuerte text-marca-fuerte hover:underline">
                        + Agregar aquí
                      </button>
                    </div>
                    <AnimatePresence initial={false}>
                      {open && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.22 }}
                          className="overflow-hidden"
                        >
                          {s.items.map((m) => {
                            const est = ESTADO_MATERIAL[m.estado];
                            const pct = inscritos ? (m.vistos / inscritos) * 100 : 0;
                            return (
                              <div key={m._id} className="flex items-center gap-4 border-b border-borde px-5 py-3 last:border-0 hover:bg-sutil/50">
                                <button type="button" onClick={() => navegar(`/cursos/${curso._id}/material/${m._id}`)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                                  <IconoMaterial tipo={m.tipo} />
                                  <span className="min-w-0">
                                    <span className="block truncate text-cuerpo-fuerte text-texto">{m.titulo}</span>
                                    <span className="block truncate text-etiqueta text-texto-2">{detalleMaterial(m)}</span>
                                  </span>
                                </button>
                                <div className="flex w-[130px] flex-col gap-1">
                                  {m.estado === 'publicado' ? (
                                    <>
                                      <span className="text-pequeno text-texto">
                                        {m.vistos} / {inscritos} lo vieron
                                      </span>
                                      <div className="h-1.5 w-[110px] overflow-hidden rounded-full bg-pista">
                                        <motion.div
                                          className={cn('h-full rounded-full', pct < 75 ? 'bg-[#D29A2E]' : 'bg-marca')}
                                          initial={{ width: 0 }}
                                          animate={{ width: `${pct}%` }}
                                          transition={{ duration: 0.6 }}
                                        />
                                      </div>
                                    </>
                                  ) : (
                                    <span className="text-cuerpo text-texto-2">—</span>
                                  )}
                                </div>
                                <span className="w-[100px]">
                                  <Chip estado={est.chip}>{est.texto}</Chip>
                                </span>
                                <button
                                  type="button"
                                  aria-label={m.estado === 'publicado' ? 'Ocultar a los alumnos' : 'Publicar ahora'}
                                  title={m.estado === 'publicado' ? 'Visible · clic para ocultar' : 'Oculto · clic para publicar'}
                                  onClick={() => cambiarVisibilidad(m)}
                                  className="flex size-8 items-center justify-center rounded-[8px] text-texto-2 hover:bg-pagina hover:text-texto"
                                >
                                  <Ojo visible={m.estado === 'publicado'} />
                                </button>
                                <MenuAcciones
                                  opciones={[
                                    {
                                      texto: 'Ver detalle',
                                      onClick: () => navegar(`/cursos/${curso._id}/material/${m._id}`),
                                    },
                                    {
                                      texto: 'Editar',
                                      onClick: () => setModal({ material: m }),
                                    },
                                    {
                                      texto: 'Eliminar',
                                      onClick: () => setBorrar(m),
                                      peligro: true,
                                    },
                                  ]}
                                />
                              </div>
                            );
                          })}
                          {!s.items.length && <p className="px-5 pb-4 text-pequeno text-texto-2">Sin materiales en esta unidad.</p>}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </>
  );
}
