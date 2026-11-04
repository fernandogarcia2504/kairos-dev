import { useEffect, useState } from 'react';
import type { Material } from '@kairos/api';
import { Alerta, Button, Campo, Input, Interruptor, Modal, Radio, Select, Textarea, ZonaArchivo, avisar, cn } from '@kairos/ui';
import { useSubida } from '@/shared/archivos';
import { useTablero } from '@/features/cursos/api';
import { useCursoActual } from '../CursoMaestroPage';
import { useAvisoCurso, useGuardarMaterial, type MaterialCurso } from '../api';

export const TIPOS_MATERIAL: {
  tipo: Material['tipo'];
  texto: string;
  tono: string;
  accept: string;
  ayuda: string;
  d: string;
}[] = [
  {
    tipo: 'video',
    texto: 'Video',
    tono: 'bg-info-fondo text-info',
    accept: '.mp4,.mov,.webm',
    ayuda: 'MP4/MOV hasta 2 GB',
    d: 'M2 4.5h8v7H2z M10 7l4-2v6l-4-2',
  },
  {
    tipo: 'documento',
    texto: 'Documento',
    tono: 'bg-peligro-fondo text-peligro',
    accept: '.pdf,.docx,.xlsx',
    ayuda: 'PDF, DOCX o XLSX hasta 100 MB',
    d: 'M4 1.5h5.5L13 5v9.5H4z M9.5 1.5V5H13',
  },
  {
    tipo: 'presentacion',
    texto: 'Presentación',
    tono: 'bg-advertencia-fondo text-advertencia',
    accept: '.pptx,.pdf',
    ayuda: 'PPTX o PDF hasta 100 MB',
    d: 'M2 3h12v8H2z M8 11v3 M5.5 14h5',
  },
  {
    tipo: 'enlace',
    texto: 'Enlace',
    tono: 'bg-neutro-fondo text-neutro',
    accept: '',
    ayuda: '',
    d: 'M6.5 9.5l3-3 M7 4.5l1-1a2.5 2.5 0 013.5 3.5l-1 1 M9 11.5l-1 1A2.5 2.5 0 014.5 9l1-1',
  },
];
export const tipoMaterial = (t: Material['tipo']) => TIPOS_MATERIAL.find((x) => x.tipo === t)!;

export function IconoMaterial({ tipo, className }: { tipo: Material['tipo']; className?: string }) {
  const t = tipoMaterial(tipo);
  return (
    <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-[8px]', t.tono, className)}>
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
        <path d={t.d} stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

type Publicacion = 'ahora' | 'programar' | 'borrador';

/** Figma "Subir material" (también edita). */
export function ModalMaterial({
  abierto,
  onCerrar,
  material,
  unidadInicial,
  unidades,
}: {
  abierto: boolean;
  onCerrar: () => void;
  material?: Material;
  unidadInicial?: number;
  unidades: MaterialCurso['unidades'];
}) {
  const curso = useCursoActual();
  const guardar = useGuardarMaterial(curso._id);
  const aviso = useAvisoCurso();
  const tablero = useTablero();
  const subida = useSubida('material', curso._id);
  const [tipo, setTipo] = useState<Material['tipo']>('video');
  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [enlace, setEnlace] = useState('');
  const [unidad, setUnidad] = useState('');
  const [grupos, setGrupos] = useState<string[]>([curso._id]);
  const [pub, setPub] = useState<Publicacion>('ahora');
  const [fecha, setFecha] = useState('');
  const [hora, setHora] = useState('08:00');
  const [avance, setAvance] = useState(true);
  const [descarga, setDescarga] = useState(true);
  const [avisarAl, setAvisarAl] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!abierto) return;
    subida.reiniciar();
    setError('');
    setTipo(material?.tipo ?? 'video');
    setTitulo(material?.titulo ?? '');
    setDescripcion(material?.descripcion ?? '');
    setEnlace(material?.tipo === 'enlace' ? material.url : '');
    setUnidad(String(material?.unidad ?? unidadInicial ?? unidades[unidades.length - 1]?.numero ?? ''));
    setGrupos([curso._id]);
    setPub(material ? (material.estado === 'publicado' ? 'ahora' : material.estado === 'programado' ? 'programar' : 'borrador') : 'ahora');
    const f = material?.fecha_publicacion ? new Date(material.fecha_publicacion) : new Date(Date.now() + 864e5);
    setFecha(`${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`);
    setHora(material?.fecha_publicacion ? `${String(f.getHours()).padStart(2, '0')}:${String(f.getMinutes()).padStart(2, '0')}` : '08:00');
    setAvance(material?.cuenta_para_avance ?? true);
    setDescarga(material?.permitir_descarga ?? true);
    setAvisarAl(!material);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto, material]);

  const t = tipoMaterial(tipo);
  const otrosGrupos = (tablero.data?.cursos ?? []).filter((c) => c.materia_id._id === curso.materia_id._id);
  const subiendo = subida.estado.progreso !== undefined && !subida.estado.listo && !subida.estado.error;
  const archivo = subida.resultado;

  function elegirArchivo(f: File) {
    if (!titulo) setTitulo(f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    subida.subir(f);
  }

  async function enviar() {
    setError('');
    if (titulo.trim().length < 2) return setError('Escribe el título');
    let url = material?.url;
    if (tipo === 'enlace') {
      const u = enlace.trim();
      if (!/^https?:\/\/\S+\.\S+/.test(u)) return setError('Escribe un enlace válido (https://…)');
      url = u;
    } else if (archivo) url = archivo.ref;
    if (!url || (material && material.tipo === 'enlace' && tipo !== 'enlace' && !archivo)) return setError('Sube el archivo');
    const fechaPub = pub === 'programar' ? new Date(`${fecha}T${hora}`) : pub === 'ahora' ? new Date() : undefined;
    if (pub === 'programar' && (!fechaPub || isNaN(+fechaPub) || fechaPub <= new Date())) return setError('La publicación programada debe ser en el futuro');

    const datos = {
      tipo,
      titulo: titulo.trim(),
      descripcion: descripcion.trim() || undefined,
      url,
      unidad: unidad ? Number(unidad) : undefined,
      tamano: archivo ? `${(archivo.tamano / 1048576).toFixed(1)} MB` : material?.tamano,
      permitir_descarga: descarga,
      cuenta_para_avance: avance,
      estado: (pub === 'ahora' ? 'publicado' : pub === 'programar' ? 'programado' : 'borrador') as Material['estado'],
      fecha_publicacion: fechaPub?.toISOString(),
    };
    try {
      if (material) await guardar.mutateAsync({ id: material._id, datos });
      else for (const g of tipo === 'enlace' ? grupos : [curso._id]) await guardar.mutateAsync({ curso: g, datos });
      if (avisarAl && pub === 'ahora') {
        await aviso
          .mutateAsync({
            cursoIds: material || tipo !== 'enlace' ? [curso._id] : grupos,
            titulo: `Nuevo material: ${titulo.trim()}`,
            mensaje: descripcion.trim() || `Ya está disponible en ${curso.materia_id.nombre}.`,
          })
          .catch(() => undefined);
      }
      avisar.exito(pub === 'ahora' ? 'Material publicado' : pub === 'programar' ? 'Material programado' : 'Borrador guardado');
      onCerrar();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      separado
      ancho={524}
      titulo={material ? 'Editar material' : 'Subir material'}
      descripcion={`${curso.materia_id.nombre} · Grupo ${curso.grupo_id.nombre}`}
      pie={
        <>
          <Button variante="secundario" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button onClick={enviar} cargando={guardar.isPending} disabled={subiendo}>
            {pub === 'ahora' ? (material ? 'Guardar y publicar' : 'Publicar material') : pub === 'programar' ? 'Programar material' : 'Guardar borrador'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error && <Alerta tipo="peligro">{error}</Alerta>}
        <div className="flex flex-col gap-2">
          <p className="text-cuerpo-fuerte text-texto">Tipo de material</p>
          <div className="grid grid-cols-4 gap-2">
            {TIPOS_MATERIAL.map((x) => (
              <button
                key={x.tipo}
                type="button"
                aria-pressed={tipo === x.tipo}
                onClick={() => (setTipo(x.tipo), subida.reiniciar())}
                className={cn(
                  'flex h-[42px] items-center justify-center gap-2 rounded-control border text-cuerpo transition-colors',
                  tipo === x.tipo ? 'border-marca bg-exito-fondo font-semibold text-texto' : 'border-borde bg-superficie text-texto hover:border-marca'
                )}
              >
                <IconoMaterial tipo={x.tipo} className="size-7" />
                {x.texto}
              </button>
            ))}
          </div>
        </div>
        {tipo === 'enlace' ? (
          <Campo etiqueta="Enlace">{(id) => <Input id={id} type="url" value={enlace} onChange={(e) => setEnlace(e.target.value)} placeholder="https://www.geogebra.org/…" />}</Campo>
        ) : (
          <ZonaArchivo
            onArchivo={elegirArchivo}
            estado={subida.estado}
            accept={t.accept}
            maxMb={tipo === 'video' ? 2048 : 100}
            texto={material && !archivo ? `Reemplazar archivo (actual: ${material.titulo})` : 'Arrastra o elige el archivo'}
            ayuda={`Mientras se sube puedes llenar los datos. ${t.ayuda}.`}
          />
        )}
        <Campo etiqueta="Título">
          {(id) => <Input id={id} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Clase 9 · Introducción a funciones exponenciales" maxLength={200} />}
        </Campo>
        <Campo etiqueta="Descripción para los alumnos" opcional>
          {(id) => <Textarea id={id} rows={2} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="Qué deben hacer con este material" />}
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="Unidad">
            {(id) => (
              <Select id={id} value={unidad} onChange={(e) => setUnidad(e.target.value)}>
                <option value="">Sin unidad</option>
                {unidades.map((u) => (
                  <option key={u.numero} value={u.numero}>
                    Unidad {u.numero}
                    {u.titulo ? ` · ${u.titulo}` : ''}
                  </option>
                ))}
              </Select>
            )}
          </Campo>
          {!material && tipo === 'enlace' && otrosGrupos.length > 1 ? (
            <div className="flex flex-col gap-2">
              <span className="text-cuerpo-fuerte text-texto">Grupos</span>
              <div className="flex flex-wrap gap-1.5">
                {otrosGrupos.map((c) => {
                  const activo = grupos.includes(c._id);
                  return (
                    <button
                      key={c._id}
                      type="button"
                      aria-pressed={activo}
                      onClick={() => setGrupos((g) => (activo ? (g.length > 1 ? g.filter((x) => x !== c._id) : g) : [...g, c._id]))}
                      className={cn('h-8 rounded-full border px-3 text-pequeno', activo ? 'border-marca bg-exito-fondo font-semibold text-exito' : 'border-borde-fuerte text-texto')}
                    >
                      {c.grupo_id.nombre}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
        <div className="flex flex-col gap-2.5">
          <p className="text-cuerpo-fuerte text-texto">Publicación</p>
          <div className="flex gap-5">
            <Radio marcado={pub === 'ahora'} onElegir={() => setPub('ahora')}>
              Publicar ahora
            </Radio>
            <Radio marcado={pub === 'programar'} onElegir={() => setPub('programar')}>
              Programar
            </Radio>
            <Radio marcado={pub === 'borrador'} onElegir={() => setPub('borrador')}>
              Guardar como borrador
            </Radio>
          </div>
          {pub === 'programar' && (
            <div className="grid grid-cols-2 gap-3">
              <Input aria-label="Fecha de publicación" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
              <Input aria-label="Hora de publicación" type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2.5">
          <Interruptor activo={avance} onCambio={setAvance} etiqueta="Cuenta para el avance del alumno" />
          {tipo !== 'enlace' && <Interruptor activo={descarga} onCambio={setDescarga} etiqueta="Permitir descarga" />}
          {pub === 'ahora' && <Interruptor activo={avisarAl} onCambio={setAvisarAl} etiqueta="Avisar a los alumnos al publicar" />}
        </div>
      </div>
    </Modal>
  );
}

/** "+ Nueva unidad" */
export function ModalUnidad({
  abierto,
  onCerrar,
  unidades,
  onGuardar,
  guardando,
}: {
  abierto: boolean;
  onCerrar: () => void;
  unidades: MaterialCurso['unidades'];
  onGuardar: (u: MaterialCurso['unidades']) => Promise<void>;
  guardando: boolean;
}) {
  const siguiente = Math.max(0, ...unidades.map((u) => u.numero)) + 1;
  const [titulo, setTitulo] = useState('');
  const [inicio, setInicio] = useState('');
  const [fin, setFin] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (abierto) {
      setTitulo('');
      setInicio('');
      setFin('');
      setError('');
    }
  }, [abierto]);
  async function enviar() {
    if (titulo.trim().length < 2) return setError('Escribe el nombre de la unidad');
    if (inicio && fin && fin < inicio) return setError('La fecha final debe ser posterior');
    try {
      await onGuardar([
        ...unidades,
        {
          numero: siguiente,
          titulo: titulo.trim(),
          fecha_inicio: inicio || undefined,
          fecha_fin: fin || undefined,
        },
      ]);
      onCerrar();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={`Nueva unidad · Unidad ${siguiente}`}
      descripcion="Las unidades ordenan el material y calculan el avance del temario."
      pie={
        <>
          <Button variante="secundario" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button onClick={enviar} cargando={guardando}>
            Crear unidad
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Campo etiqueta="Nombre" error={error || undefined}>
          {(id) => <Input id={id} value={titulo} onChange={(e) => (setTitulo(e.target.value), setError(''))} placeholder="Funciones exponenciales y logarítmicas" error={!!error} />}
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="Empieza" opcional>
            {(id) => <Input id={id} type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />}
          </Campo>
          <Campo etiqueta="Termina" opcional>
            {(id) => <Input id={id} type="date" value={fin} onChange={(e) => setFin(e.target.value)} />}
          </Campo>
        </div>
      </div>
    </Modal>
  );
}
