// RF07: catálogo de estados del proceso de admisión. Los del sistema solo cambian textos y color; los personalizados se crean, editan, desactivan o borran.
import { useEffect, useState } from 'react';
import type { EstadoAdmision } from '@kairos/api';
import { Button, Card, Chip, EncabezadoTabla, EstadoError, Input, Interruptor, MenuAcciones, Modal, Select, Skeleton, Textarea, avisar } from '@kairos/ui';
import { useActualizarEstadoAdmision, useCrearEstadoAdmision, useEliminarEstadoAdmision, useEstadosAdmision } from '@/features/aspirantes/api';

const COLORES: [EstadoAdmision['color'], string][] = [
  ['neutro', 'Gris'],
  ['info', 'Azul'],
  ['advertencia', 'Amarillo'],
  ['exito', 'Verde'],
  ['peligro', 'Rojo'],
];

type Form = { clave: string; nombre: string; descripcion: string; mensaje_aspirante: string; color: EstadoAdmision['color']; orden: string; activo: boolean };
const vacio: Form = { clave: '', nombre: '', descripcion: '', mensaje_aspirante: '', color: 'advertencia', orden: '60', activo: true };

function ModalEstado({ estado, abierto, onCerrar }: { estado?: EstadoAdmision; abierto: boolean; onCerrar: () => void }) {
  const crear = useCrearEstadoAdmision();
  const actualizar = useActualizarEstadoAdmision();
  const [f, setF] = useState<Form>(vacio);
  useEffect(() => {
    if (!abierto) return;
    setF(
      estado
        ? { clave: estado.clave, nombre: estado.nombre, descripcion: estado.descripcion ?? '', mensaje_aspirante: estado.mensaje_aspirante ?? '', color: estado.color, orden: String(estado.orden ?? ''), activo: estado.activo }
        : vacio
    );
  }, [abierto, estado]);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));

  async function guardar() {
    const datos = {
      nombre: f.nombre.trim(),
      descripcion: f.descripcion.trim() || undefined,
      mensaje_aspirante: f.mensaje_aspirante.trim() || undefined,
      color: f.color,
      ...(f.orden !== '' && { orden: Number(f.orden) }),
    };
    try {
      if (estado) await actualizar.mutateAsync({ clave: estado.clave, ...datos, ...(!estado.sistema && { activo: f.activo }) });
      else await crear.mutateAsync({ clave: f.clave.trim().toLowerCase(), ...datos });
      avisar.exito('Estado guardado');
      onCerrar();
    } catch (e) {
      avisar.error('No se pudo guardar', (e as Error).message);
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={estado ? `Editar "${estado.nombre}"` : 'Nuevo estado de admisión'}
      descripcion={estado?.sistema ? 'Estado del sistema: puedes cambiar sus textos y color, no su clave ni su comportamiento.' : 'Se asigna a mano desde la ficha del aspirante.'}
      ancho={520}
      pie={
        <>
          <Button variante="secundario" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button cargando={crear.isPending || actualizar.isPending} disabled={f.nombre.trim().length < 2 || (!estado && !/^[a-z][a-z0-9_]{1,39}$/.test(f.clave.trim().toLowerCase()))} onClick={guardar}>
            Guardar
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {!estado && (
          <label className="flex flex-col gap-1.5">
            <span className="text-cuerpo-fuerte text-texto">Clave (minúsculas y guion bajo, ej. lista_espera_2027)</span>
            <Input value={f.clave} onChange={(e) => set('clave', e.target.value)} maxLength={40} />
          </label>
        )}
        <label className="flex flex-col gap-1.5">
          <span className="text-cuerpo-fuerte text-texto">Nombre</span>
          <Input value={f.nombre} onChange={(e) => set('nombre', e.target.value)} maxLength={60} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-cuerpo-fuerte text-texto">Descripción interna</span>
          <Input value={f.descripcion} onChange={(e) => set('descripcion', e.target.value)} maxLength={300} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-cuerpo-fuerte text-texto">Mensaje que ve el aspirante</span>
          <Textarea rows={3} value={f.mensaje_aspirante} onChange={(e) => set('mensaje_aspirante', e.target.value)} maxLength={500} />
        </label>
        <div className="grid grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-cuerpo-fuerte text-texto">Color</span>
            <Select value={f.color} onChange={(e) => set('color', e.target.value as Form['color'])}>
              {COLORES.map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-cuerpo-fuerte text-texto">Orden</span>
            <Input type="number" min={0} max={1000} value={f.orden} onChange={(e) => set('orden', e.target.value)} />
          </label>
        </div>
        {estado && !estado.sistema && (
          <Interruptor activo={f.activo} onCambio={(v) => set('activo', v)} etiqueta="Activo (se puede asignar)" />
        )}
      </div>
    </Modal>
  );
}

export function EstadosAdmision({ nuevo, onCerrarNuevo }: { nuevo: boolean; onCerrarNuevo: () => void }) {
  const q = useEstadosAdmision(true);
  const eliminar = useEliminarEstadoAdmision();
  const [editando, setEditando] = useState<EstadoAdmision | undefined>();

  return (
    <>
      <Card padding="" className="overflow-hidden">
        <EncabezadoTabla>
          <p className="flex-1">Estado</p>
          <p className="w-[220px]">Clave</p>
          <p className="w-[160px]">Tipo</p>
          <p className="w-[100px]">Activo</p>
          <p className="w-8" />
        </EncabezadoTabla>
        {q.isPending ? (
          <Skeleton className="m-5 h-40" />
        ) : q.isError ? (
          <EstadoError className="m-5" onReintentar={() => q.refetch()} />
        ) : (
          q.data.map((e) => (
            <div key={e.clave} onClick={() => setEditando(e)} className="flex cursor-pointer items-center gap-4 border-b border-borde px-5 py-3 text-cuerpo text-texto transition-colors last:border-0 hover:bg-sutil/70">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <Chip estado={e.color} className="self-start">
                  {e.nombre}
                </Chip>
                {e.mensaje_aspirante && <span className="truncate text-etiqueta text-texto-2">{e.mensaje_aspirante}</span>}
              </div>
              <p className="w-[220px] truncate font-mono text-pequeno">{e.clave}</p>
              <p className="w-[160px]">{e.sistema ? (e.automatico ? 'Sistema · automático' : 'Sistema · manual') : 'Personalizado'}</p>
              <p className="w-[100px]">{e.activo ? 'Sí' : 'No'}</p>
              <div className="w-8" onClick={(ev) => ev.stopPropagation()}>
                <MenuAcciones
                  opciones={[
                    { texto: 'Editar', onClick: () => setEditando(e) },
                    ...(!e.sistema
                      ? [
                          {
                            texto: 'Eliminar',
                            peligro: true,
                            onClick: () => eliminar.mutate(e.clave, { onSuccess: () => avisar.exito('Estado eliminado'), onError: (err) => avisar.error('No se pudo eliminar', (err as Error).message) }),
                          },
                        ]
                      : []),
                  ]}
                />
              </div>
            </div>
          ))
        )}
      </Card>
      <ModalEstado abierto={nuevo || !!editando} estado={editando} onCerrar={() => (onCerrarNuevo(), setEditando(undefined))} />
    </>
  );
}
