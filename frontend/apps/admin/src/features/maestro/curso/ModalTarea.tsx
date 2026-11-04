import { useEffect, useState } from 'react';
import { ApiError, type Corte } from '@kairos/api';
import { Alerta, Button, Campo, Input, Interruptor, Modal, Select, Skeleton, Textarea, avisar, cn } from '@kairos/ui';
import { useCursoActual } from '../CursoMaestroPage';
import { CORTES, FORMATOS, useActividad, useActividadesCurso, useAvisoCurso, useGuardarActividad } from '../api';
import { Adjuntos, type Adjunto } from './Adjuntos';

interface Form {
  titulo: string;
  instrucciones: string;
  formatos: string[];
  fecha: string; // yyyy-mm-dd
  hora: string; // HH:mm
  valor: string;
  unidad: string;
  corte: Corte;
  tardias: boolean;
  avisar: boolean;
}

const hoyMas = (dias: number) => {
  const d = new Date(Date.now() + dias * 864e5);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const vacio = (unidad?: number, corte: Corte = 'parcial_1'): Form => ({
  titulo: '',
  instrucciones: '',
  formatos: ['pdf'],
  fecha: hoyMas(7),
  hora: '23:59',
  valor: '10',
  unidad: unidad ? String(unidad) : '',
  corte,
  tardias: false,
  avisar: true,
});

/** Figma "Nueva tarea" (crear y editar). */
export function ModalTarea({ abierto, onCerrar, actividadId }: { abierto: boolean; onCerrar: () => void; actividadId?: string }) {
  const curso = useCursoActual();
  const existente = useActividad(abierto ? actividadId : undefined);
  const delCurso = useActividadesCurso(curso._id);
  // Parcial sugerido: el de la actividad publicada más reciente del curso
  const corteSugerido = (delCurso.data?.datos ?? []).filter((a) => a.estado === 'publicada').sort((a, b) => +new Date(b.fecha_apertura) - +new Date(a.fecha_apertura))[0]?.corte;
  const guardar = useGuardarActividad();
  const aviso = useAvisoCurso();
  const [f, setF] = useState<Form>(vacio());
  const [adjuntos, setAdjuntos] = useState<Adjunto[]>([]);
  const [errores, setErrores] = useState<Partial<Record<keyof Form | 'general', string>>>({});
  const set = <K extends keyof Form>(k: K, v: Form[K]) => (setF((p) => ({ ...p, [k]: v })), setErrores((e) => ({ ...e, [k]: undefined })));

  useEffect(() => {
    if (!abierto) return;
    setErrores({});
    const a = existente.data;
    if (actividadId && a) {
      const lim = new Date(a.fecha_limite);
      setF({
        titulo: a.titulo,
        instrucciones: a.instrucciones ?? '',
        formatos: a.formatos_permitidos?.length ? a.formatos_permitidos : ['cualquiera'],
        fecha: `${lim.getFullYear()}-${String(lim.getMonth() + 1).padStart(2, '0')}-${String(lim.getDate()).padStart(2, '0')}`,
        hora: `${String(lim.getHours()).padStart(2, '0')}:${String(lim.getMinutes()).padStart(2, '0')}`,
        valor: String(a.valor_puntos),
        unidad: a.unidad ? String(a.unidad) : '',
        corte: a.corte,
        tardias: !!a.aceptar_tardias,
        avisar: false,
      });
      setAdjuntos((a.material_apoyo ?? []).map((m) => ({ nombre: m.nombre, url: m.url })));
    } else if (!actividadId) {
      setF(vacio(curso.unidades?.find((u) => u.fecha_inicio && new Date(u.fecha_inicio) <= new Date() && (!u.fecha_fin || new Date(u.fecha_fin) >= new Date()))?.numero, corteSugerido));
      setAdjuntos([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto, actividadId, existente.data, curso.unidades]);

  const subiendo = adjuntos.some((a) => a.progreso !== undefined);
  const yaPublicada = existente.data?.estado === 'publicada';

  function toggleFormato(v: string) {
    if (v === 'cualquiera') return set('formatos', ['cualquiera']);
    const sin = f.formatos.filter((x) => x !== 'cualquiera');
    const nuevo = sin.includes(v) ? sin.filter((x) => x !== v) : [...sin, v];
    set('formatos', nuevo.length ? nuevo : ['cualquiera']);
  }

  async function enviar(estado: 'borrador' | 'publicada') {
    const err: typeof errores = {};
    if (f.titulo.trim().length < 3) err.titulo = 'Escribe un título';
    const limite = new Date(`${f.fecha}T${f.hora || '23:59'}`);
    if (!f.fecha || isNaN(+limite)) err.fecha = 'Elige la fecha';
    else if (estado === 'publicada' && limite <= new Date() && !yaPublicada) err.fecha = 'Debe ser una fecha futura';
    const valor = Number(f.valor);
    if (!valor || valor <= 0) err.valor = 'Mayor a 0';
    if (Object.keys(err).length) return setErrores(err);

    const apertura = existente.data?.fecha_apertura && yaPublicada ? existente.data.fecha_apertura : new Date().toISOString();
    try {
      await guardar.mutateAsync({
        id: actividadId,
        datos: {
          ...(actividadId ? {} : { tipo: 'tarea' as const, curso_id: curso._id }),
          titulo: f.titulo.trim(),
          instrucciones: f.instrucciones.trim(),
          material_apoyo: adjuntos.filter((a) => a.url).map((a) => ({ nombre: a.nombre, url: a.url! })),
          formatos_permitidos: f.formatos,
          fecha_apertura: new Date(Math.min(+new Date(apertura), +limite - 60_000)).toISOString(),
          fecha_limite: limite.toISOString(),
          valor_puntos: valor,
          unidad: f.unidad ? Number(f.unidad) : undefined,
          corte: f.corte,
          categoria_ponderacion: 'tareas',
          aceptar_tardias: f.tardias,
          estado,
        },
      });
      if (estado === 'publicada' && f.avisar) {
        await aviso
          .mutateAsync({
            cursoIds: [curso._id],
            titulo: `Nueva tarea: ${f.titulo.trim()}`,
            mensaje: `Se publicó "${f.titulo.trim()}" en ${curso.materia_id.nombre}. Fecha límite: ${limite.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })}.`,
          })
          .catch(() => avisar.error('La tarea se publicó, pero no se pudo avisar a los alumnos'));
      }
      avisar.exito(estado === 'publicada' ? (actividadId ? 'Tarea actualizada' : 'Tarea publicada') : 'Borrador guardado');
      onCerrar();
    } catch (e) {
      const ap = e as ApiError;
      setErrores({ general: ap.message });
    }
  }

  const unidades = curso.unidades?.length ? curso.unidades : [1, 2, 3, 4].map((n) => ({ numero: n, titulo: '' }));

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={actividadId ? 'Editar tarea' : 'Nueva tarea'}
      descripcion={`${curso.materia_id.nombre} · Grupo ${curso.grupo_id.nombre}`}
      ancho={552}
      separado
      pie={
        <>
          {!yaPublicada && (
            <Button variante="secundario" onClick={() => enviar('borrador')} cargando={guardar.isPending && guardar.variables?.datos.estado === 'borrador'} disabled={subiendo || guardar.isPending}>
              Guardar borrador
            </Button>
          )}
          <Button onClick={() => enviar('publicada')} cargando={guardar.isPending && guardar.variables?.datos.estado === 'publicada'} disabled={subiendo || guardar.isPending}>
            {yaPublicada ? 'Guardar cambios' : 'Publicar tarea'}
          </Button>
        </>
      }
    >
      {actividadId && existente.isPending ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-10" />
          <Skeleton className="h-20" />
          <Skeleton className="h-10" />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {errores.general && <Alerta tipo="peligro">{errores.general}</Alerta>}
          <Campo etiqueta="Título" error={errores.titulo}>
            {(id) => <Input id={id} value={f.titulo} onChange={(e) => set('titulo', e.target.value)} placeholder="Problemario 5 · Funciones exponenciales" error={!!errores.titulo} maxLength={140} />}
          </Campo>
          <Campo etiqueta="Instrucciones">
            {(id) => <Textarea id={id} rows={3} value={f.instrucciones} onChange={(e) => set('instrucciones', e.target.value)} placeholder="Qué deben hacer y cómo entregarlo" />}
          </Campo>
          <div className="flex flex-col gap-2">
            <p className="text-cuerpo-fuerte text-texto">Material de apoyo</p>
            <Adjuntos valor={adjuntos} onCambio={setAdjuntos} proposito="apoyo" refArchivo={curso._id} />
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-cuerpo-fuerte text-texto">Formato de entrega permitido</p>
            <div className="flex flex-wrap gap-2">
              {FORMATOS.map((o) => {
                const activo = f.formatos.includes(o.valor);
                return (
                  <button
                    key={o.valor}
                    type="button"
                    aria-pressed={activo}
                    onClick={() => toggleFormato(o.valor)}
                    className={cn(
                      'flex h-8 items-center gap-1.5 rounded-full border px-3 text-pequeno transition-colors',
                      activo ? 'border-marca bg-exito-fondo font-semibold text-exito' : 'border-borde-fuerte bg-superficie text-texto hover:border-marca'
                    )}
                  >
                    {activo && <span aria-hidden>✓</span>}
                    {o.texto}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Fecha de entrega" error={errores.fecha}>
              {(id) => <Input id={id} type="date" value={f.fecha} onChange={(e) => set('fecha', e.target.value)} error={!!errores.fecha} />}
            </Campo>
            <Campo etiqueta="Hora límite">{(id) => <Input id={id} type="time" value={f.hora} onChange={(e) => set('hora', e.target.value)} />}</Campo>
            <Campo etiqueta="Valor" error={errores.valor}>
              {(id) => (
                <div className="relative">
                  <Input id={id} type="number" min={1} max={100} value={f.valor} onChange={(e) => set('valor', e.target.value)} error={!!errores.valor} className="pr-14" />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-pequeno text-texto-2">puntos</span>
                </div>
              )}
            </Campo>
            <Campo etiqueta="Unidad">
              {(id) => (
                <Select id={id} value={f.unidad} onChange={(e) => set('unidad', e.target.value)}>
                  <option value="">Sin unidad</option>
                  {unidades.map((u) => (
                    <option key={u.numero} value={u.numero}>
                      Unidad {u.numero}
                    </option>
                  ))}
                </Select>
              )}
            </Campo>
          </div>
          <Campo etiqueta="Cuenta para" ayuda={`Categoría tareas (${curso.ponderacion?.tareas ?? 40} % de la calificación del parcial)`}>
            {(id) => (
              <Select id={id} value={f.corte} onChange={(e) => set('corte', e.target.value as Corte)}>
                {CORTES.map((c) => (
                  <option key={c.valor} value={c.valor}>
                    {c.texto}
                  </option>
                ))}
              </Select>
            )}
          </Campo>
          <div className="flex flex-wrap gap-6">
            <Interruptor activo={f.tardias} onCambio={(v) => set('tardias', v)} etiqueta="Aceptar entregas tardías" />
            {!yaPublicada && <Interruptor activo={f.avisar} onCambio={(v) => set('avisar', v)} etiqueta="Avisar a los alumnos al publicar" />}
          </div>
        </div>
      )}
    </Modal>
  );
}
