import { useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { motion } from 'motion/react';
import { formato, abrirEnlace, esEnlaceSeguro } from '@kairos/api';
import { Alerta, Avatar, Button, Card, Chip, EncabezadoPagina, EstadoError, Pagina, ProgressBar, Segmentado, Skeleton, avisar, cn } from '@kairos/ui';
import { abrir, useUrlArchivo } from '@/shared/archivos';
import { Migas } from '@/shared/Migas';
import { migasCurso, useCursoActual } from '../CursoMaestroPage';
import { useAvisoCurso, useMaterialCurso, useVistasMaterial } from '../api';
import { IconoMaterial, ModalMaterial, tipoMaterial } from './ModalMaterial';
import { ESTADO_MATERIAL } from './TabMaterial';

type Filtro = 'todos' | 'completo' | 'medias' | 'sin_ver';

function Vista({ tipo, url, titulo, descarga }: { tipo: string; url: string; titulo: string; descarga: boolean }) {
  const ext = url.split('.').pop()?.toLowerCase() ?? '';
  // Solo se incrusta lo que vive en la plataforma (s3:) (R6)
  const embebible = url.startsWith('s3:') && (tipo === 'video' || ext === 'pdf' || ['png', 'jpg', 'jpeg'].includes(ext));
  const firmada = useUrlArchivo(tipo !== 'enlace' && embebible ? url : undefined);
  if (tipo === 'enlace')
    return (
      <div className="flex h-[300px] flex-col items-center justify-center gap-3 bg-sutil">
        <IconoMaterial tipo="enlace" className="size-14" />
        <p className="max-w-[80%] truncate text-cuerpo text-texto-2">{url}</p>
        <Button variante="secundario" disabled={!esEnlaceSeguro(url)} onClick={() => abrirEnlace(url)}>
          Abrir enlace ↗
        </Button>
      </div>
    );
  if (!embebible)
    return (
      <div className="flex h-[300px] flex-col items-center justify-center gap-3 bg-sutil">
        <IconoMaterial tipo={tipo as 'documento'} className="size-14" />
        <p className="text-cuerpo text-texto-2">Vista previa no disponible para este formato.</p>
        <Button variante="secundario" onClick={() => abrir(url, { descargar: true, nombre: titulo })}>
          Descargar
        </Button>
      </div>
    );
  if (firmada.isPending) return <Skeleton className="h-[360px] rounded-none" />;
  if (firmada.isError) return <EstadoError onReintentar={() => firmada.refetch()} />;
  if (tipo === 'video') return <video src={firmada.data} controls controlsList={descarga ? undefined : 'nodownload'} className="aspect-video w-full bg-[#202625]" />;
  if (ext === 'pdf') return <iframe title={titulo} src={firmada.data} className="h-[480px] w-full bg-white" />;
  return <img src={firmada.data} alt={titulo} className="max-h-[480px] w-full object-contain" />;
}

/** Figma "Material · Detalle": vista previa, quién lo ha visto y hasta dónde. */
export function MaterialDetalle() {
  const curso = useCursoActual();
  const { materialId = '' } = useParams();
  const q = useVistasMaterial(curso._id, materialId);
  const lista = useMaterialCurso(curso._id);
  const aviso = useAvisoCurso();
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [editar, setEditar] = useState(false);

  const m = q.data?.material;
  const alumnos = q.data?.alumnos ?? [];
  const completos = alumnos.filter((a) => a.porcentaje >= 90);
  const medias = alumnos.filter((a) => a.porcentaje > 0 && a.porcentaje < 90);
  const sinVer = alumnos.filter((a) => a.porcentaje === 0);
  const promedio = alumnos.length ? Math.round(alumnos.reduce((s, a) => s + a.porcentaje, 0) / alumnos.length) : 0;
  const visibles = filtro === 'completo' ? completos : filtro === 'medias' ? medias : filtro === 'sin_ver' ? sinVer : alumnos;

  // Distribución de avance en 10 tramos (0–10 %, … 90–100 %)
  const tramos = useMemo(() => {
    const t = Array.from({ length: 10 }, () => 0);
    alumnos.forEach((a) => {
      // Cuántos alumnos siguen viendo al llegar a cada tramo
      for (let i = 0; i < 10; i++) if (a.porcentaje > i * 10) t[i]++;
    });
    return t;
  }, [alumnos]);
  const caida = useMemo(() => {
    let peor = { i: -1, d: 0 };
    for (let i = 1; i < 10; i++) {
      const d = tramos[i - 1] - tramos[i];
      if (d > peor.d) peor = { i, d };
    }
    return peor;
  }, [tramos]);
  const max = Math.max(1, ...tramos);
  const unidad = lista.data?.unidades.find((u) => u.numero === m?.unidad);

  async function recordar(cuantos: number) {
    if (!m) return;
    try {
      await aviso.mutateAsync({
        cursoIds: [curso._id],
        titulo: `Recordatorio: ${m.titulo}`,
        mensaje: `Revisa "${m.titulo}" en ${curso.materia_id.nombre}${m.descripcion ? `: ${m.descripcion}` : ''}.`,
      });
      avisar.exito('Recordatorio enviado', cuantos ? `Lo verán ${cuantos} alumnos que no lo han terminado (y el resto del grupo).` : undefined);
    } catch (e) {
      avisar.error('No se pudo enviar', (e as Error).message);
    }
  }

  return (
    <Pagina className="gap-5">
      {q.isPending ? (
        <>
          <Skeleton className="h-14 w-[460px]" />
          <div className="grid grid-cols-[minmax(0,1fr)_320px] gap-4">
            <Skeleton className="h-[380px] rounded-tarjeta" />
            <Skeleton className="h-[460px] rounded-tarjeta" />
          </div>
        </>
      ) : q.isError || !m ? (
        <EstadoError mensaje="No encontramos este material." onReintentar={() => q.refetch()} />
      ) : (
        <>
          <ModalMaterial abierto={editar} onCerrar={() => setEditar(false)} material={m} unidades={lista.data?.unidades ?? []} />
          <EncabezadoPagina
            migas={<Migas items={migasCurso(curso, [{ texto: 'Material', to: `/cursos/${curso._id}/material` }, ...(m.unidad ? [{ texto: `Unidad ${m.unidad}` }] : [])])} />}
            titulo={m.titulo}
            subtitulo={
              <div className="mt-1 flex flex-wrap gap-2">
                <Chip estado={ESTADO_MATERIAL[m.estado].chip}>{ESTADO_MATERIAL[m.estado].texto}</Chip>
                <Chip estado="info">
                  {tipoMaterial(m.tipo).texto}
                  {m.duracion ? ` · ${m.duracion}` : m.tamano ? ` · ${m.tamano}` : ''}
                </Chip>
                {m.cuenta_para_avance && <Chip estado="contorno">Cuenta para el avance</Chip>}
                {m.fecha_publicacion && (
                  <Chip>
                    {m.estado === 'programado' ? 'Se publica' : 'Publicado'} el {formato.fecha(m.fecha_publicacion)} · {formato.hora(m.fecha_publicacion)}
                  </Chip>
                )}
                {unidad?.titulo && <Chip>{`Unidad ${unidad.numero} · ${unidad.titulo}`}</Chip>}
              </div>
            }
            acciones={
              <>
                <Button variante="secundario" onClick={() => setEditar(true)}>
                  Editar
                </Button>
                <Button onClick={() => recordar(alumnos.length - completos.length)} cargando={aviso.isPending} disabled={m.estado !== 'publicado'}>
                  Enviar recordatorio
                </Button>
              </>
            }
          />
          <div className="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-4">
            <div className="flex flex-col gap-4">
              <Card padding="p-0" className="overflow-hidden">
                <Vista tipo={m.tipo} url={m.url} titulo={m.titulo} descarga={m.permitir_descarga} />
                {m.descripcion && <p className="border-t border-borde px-4 py-3 text-cuerpo text-texto-2">{m.descripcion}</p>}
              </Card>
              <Card className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-titulo-tarjeta text-texto">¿Hasta dónde {m.tipo === 'video' ? 'lo ven' : 'lo revisan'}?</h2>
                  <span className="text-pequeno text-texto-2">Promedio visto: {promedio} %</span>
                </div>
                <div className="flex h-[72px] items-end gap-1.5">
                  {tramos.map((n, i) => (
                    <motion.div
                      key={i}
                      title={`${n} alumnos pasaron del ${i * 10} %`}
                      initial={{ height: 0 }}
                      animate={{ height: `${Math.max(4, (n / max) * 100)}%` }}
                      transition={{ duration: 0.5, delay: i * 0.03 }}
                      className={cn('flex-1 rounded-t-[3px]', i === caida.i && caida.d > 0 ? 'bg-[#D29A2E]' : 'bg-marca/70')}
                    />
                  ))}
                </div>
                <div className="flex justify-between text-etiqueta text-texto-2">
                  <span>0 %</span>
                  <span>50 %</span>
                  <span>100 %</span>
                </div>
                {caida.d > 0 && alumnos.length > 0 && (
                  <Alerta tipo="advertencia">
                    Al llegar al {caida.i * 10} % se va el {Math.round((caida.d / alumnos.length) * 100)} % del grupo. Quizá conviene revisar esa parte o dividir el material.
                  </Alerta>
                )}
              </Card>
            </div>

            <Card padding="p-0" className="overflow-hidden">
              <div className="flex flex-col gap-3 px-4 pt-4 pb-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-titulo-tarjeta text-texto">Quién lo ha visto</h2>
                  <span className="text-pequeno text-texto-2">
                    {completos.length} / {alumnos.length}
                  </span>
                </div>
                <ProgressBar valor={alumnos.length ? (completos.length / alumnos.length) * 100 : 0} alto={6} />
                <Segmentado
                  id="filtro-vistas"
                  tamano="sm"
                  opciones={[
                    { valor: 'todos', texto: 'Todos' },
                    { valor: 'completo', texto: 'Completo' },
                    { valor: 'medias', texto: 'A medias' },
                    { valor: 'sin_ver', texto: 'Sin ver', contador: sinVer.length || undefined },
                  ]}
                  valor={filtro}
                  onCambio={setFiltro}
                />
              </div>
              <div className="max-h-[440px] overflow-y-auto">
                {!visibles.length && <p className="px-4 py-8 text-center text-pequeno text-texto-2">Nadie en este filtro.</p>}
                {visibles.map((a) => (
                  <div key={a.alumno._id} className="flex items-center gap-3 border-t border-borde px-4 py-2.5">
                    <Avatar nombre={a.alumno.nombre_completo} tamano={28} tono={a.porcentaje === 0 ? 3 : a.porcentaje < 90 ? 2 : 0} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-pequeno font-semibold text-texto">{a.alumno.nombre_completo}</p>
                      <p className="text-etiqueta text-texto-2">{a.fecha ? `Última vez: ${formato.diaCorto(a.fecha)} ${formato.hora(a.fecha)}` : 'No lo ha abierto'}</p>
                    </div>
                    <Chip estado={a.porcentaje >= 90 ? 'exito' : a.porcentaje > 0 ? 'advertencia' : 'peligro'}>
                      {a.porcentaje >= 90 ? 'Completo' : a.porcentaje > 0 ? `${Math.round(a.porcentaje)} %` : 'Sin ver'}
                    </Chip>
                  </div>
                ))}
              </div>
              {sinVer.length > 0 && m.estado === 'publicado' && (
                <button
                  type="button"
                  onClick={() => recordar(sinVer.length)}
                  disabled={aviso.isPending}
                  className="flex w-full items-center justify-center gap-2 border-t border-borde bg-sutil py-3 text-cuerpo-fuerte text-marca-fuerte hover:bg-exito-fondo/60 disabled:opacity-60"
                >
                  🔔 Recordar a los {sinVer.length} que no lo han visto
                </button>
              )}
            </Card>
          </div>
        </>
      )}
    </Pagina>
  );
}
