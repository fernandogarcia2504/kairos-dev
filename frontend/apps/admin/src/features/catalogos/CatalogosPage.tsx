import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { ApiError, formato } from '@kairos/api';
import { Alerta, Buscador, Button, Card, Chip, EncabezadoPagina, EncabezadoTabla, EstadoError, EstadoVacio, Input, Interruptor, MenuAcciones, Modal, Pagina, Segmentado, Select, Skeleton, avisar } from '@kairos/ui';
import { api } from '@/shared/api';
import { Migas } from '@/shared/Migas';
import { nombreNivel } from '@/shared/escolar';
import type { Pagina as P } from '@/shared/catalogos';
import { EstadosAdmision } from './EstadosAdmision';
import { AccionesPeriodos, accionesFilaPeriodo, useAccionPeriodo } from './Periodos';
import { useSearchParams } from 'react-router';

type Fila = Record<string, unknown> & { _id: string };
type Campo = { k: string; etiqueta: string; tipo: 'texto' | 'numero' | 'fecha' | 'select' | 'bool' | 'correo'; opciones?: [string, string][]; soloAlCrear?: boolean; requerido?: boolean };
interface Catalogo {
  clave: string;
  titulo: string;
  singular: string;
  ruta: string;
  columnas: { titulo: string; ancho?: string; valor: (f: Fila) => React.ReactNode }[];
  campos: Campo[];
  buscar: (f: Fila) => string;
}

const NUEVO: Record<string, string> = { personal: 'Agregar persona', materias: 'Nueva materia', grupos: 'Nuevo grupo', periodos: 'Nuevo periodo', conceptos: 'Nuevo concepto', estados: 'Nuevo estado' };
const NIVELES: [string, string][] = [1, 2, 3, 4, 5, 6].map((n) => [String(n), nombreNivel(n)]);
const nombre = (x: unknown) => (x && typeof x === 'object' && 'nombre' in x ? String((x as { nombre: string }).nombre) : '—');

function usePeriodosOpc() {
  const q = useQuery({ queryKey: ['periodos'], queryFn: () => api.get<P<Fila>>('/periodos', { limit: 100 }).then((r) => r.datos) });
  return (q.data ?? []).map((p) => [p._id, String(p.nombre)] as [string, string]);
}

function catalogos(periodos: [string, string][]): Catalogo[] {
  return [
    {
      clave: 'personal',
      titulo: 'Docentes y personal',
      singular: 'persona',
      ruta: '/personal',
      columnas: [
        { titulo: 'Nombre', valor: (f) => <span className="text-cuerpo-fuerte text-texto">{String(f.nombre_completo)}</span> },
        { titulo: 'Correo', ancho: 'w-[260px]', valor: (f) => String(f.email) },
        { titulo: 'Rol', ancho: 'w-[120px]', valor: (f) => <Chip estado={f.rol === 'admin' ? 'info' : 'neutro'}>{f.rol === 'admin' ? 'Control Escolar' : 'Docente'}</Chip> },
        { titulo: 'Estado', ancho: 'w-[100px]', valor: (f) => <Chip estado={f.activo ? 'exito' : 'neutro'}>{f.activo ? 'Activo' : 'Inactivo'}</Chip> },
      ],
      campos: [
        { k: 'nombre_completo', etiqueta: 'Nombre completo (con trato, ej. Mtra. Laura Méndez)', tipo: 'texto', requerido: true },
        { k: 'email', etiqueta: 'Correo (será su usuario)', tipo: 'correo', soloAlCrear: true, requerido: true },
        { k: 'telefono', etiqueta: 'Teléfono', tipo: 'texto' },
        { k: 'rol', etiqueta: 'Rol', tipo: 'select', opciones: [['docente', 'Docente'], ['admin', 'Control Escolar (admin)']], requerido: true },
        { k: 'activo', etiqueta: 'Cuenta activa', tipo: 'bool' },
      ],
      buscar: (f) => `${f.nombre_completo} ${f.email}`,
    },
    {
      clave: 'materias',
      titulo: 'Materias',
      singular: 'materia',
      ruta: '/materias',
      columnas: [
        { titulo: 'Materia', valor: (f) => <span className="text-cuerpo-fuerte text-texto">{String(f.nombre)}</span> },
        { titulo: 'Clave', ancho: 'w-[140px]', valor: (f) => String(f.clave) },
        { titulo: 'Semestre', ancho: 'w-[160px]', valor: (f) => nombreNivel(Number(f.nivel)) },
        { titulo: 'Estado', ancho: 'w-[100px]', valor: (f) => <Chip estado={f.activa ? 'exito' : 'neutro'}>{f.activa ? 'Activa' : 'Inactiva'}</Chip> },
      ],
      campos: [
        { k: 'nombre', etiqueta: 'Nombre', tipo: 'texto', requerido: true },
        { k: 'clave', etiqueta: 'Clave (ej. PM-III)', tipo: 'texto', requerido: true },
        { k: 'nivel', etiqueta: 'Semestre', tipo: 'select', opciones: NIVELES, requerido: true },
        { k: 'descripcion', etiqueta: 'Descripción', tipo: 'texto' },
        { k: 'activa', etiqueta: 'Activa', tipo: 'bool' },
      ],
      buscar: (f) => `${f.nombre} ${f.clave}`,
    },
    {
      clave: 'grupos',
      titulo: 'Grupos',
      singular: 'grupo',
      ruta: '/grupos',
      columnas: [
        { titulo: 'Grupo', valor: (f) => <span className="text-cuerpo-fuerte text-texto">{String(f.nombre)}</span> },
        { titulo: 'Semestre', ancho: 'w-[160px]', valor: (f) => nombreNivel(Number(f.nivel)) },
        { titulo: 'Periodo', ancho: 'w-[280px]', valor: (f) => periodos.find(([id]) => id === (typeof f.periodo_id === 'string' ? f.periodo_id : (f.periodo_id as Fila)?._id))?.[1] ?? nombre(f.periodo_id) },
        { titulo: 'Cupo', ancho: 'w-[80px]', valor: (f) => String(f.cupo_maximo) },
      ],
      campos: [
        { k: 'nombre', etiqueta: 'Nombre (ej. 3A)', tipo: 'texto', requerido: true },
        { k: 'nivel', etiqueta: 'Semestre', tipo: 'select', opciones: NIVELES, requerido: true },
        { k: 'periodo_id', etiqueta: 'Periodo', tipo: 'select', opciones: periodos, requerido: true },
        { k: 'cupo_maximo', etiqueta: 'Cupo máximo', tipo: 'numero', requerido: true },
      ],
      buscar: (f) => String(f.nombre),
    },
    {
      clave: 'periodos',
      titulo: 'Periodos',
      singular: 'periodo',
      ruta: '/periodos',
      columnas: [
        { titulo: 'Periodo', valor: (f) => <span className="text-cuerpo-fuerte text-texto">{String(f.nombre)}</span> },
        { titulo: 'Ciclo', ancho: 'w-[120px]', valor: (f) => String(f.ciclo) },
        { titulo: 'Fechas', ancho: 'w-[240px]', valor: (f) => `${formato.fecha(String(f.fecha_inicio))} – ${formato.fecha(String(f.fecha_fin))} ${new Date(String(f.fecha_fin)).getFullYear()}` },
        { titulo: 'Estado', ancho: 'w-[100px]', valor: (f) => <Chip estado={f.estado === 'activo' ? 'exito' : f.estado === 'cerrado' ? 'neutro' : 'info'}>{String(f.estado)}</Chip> },
      ],
      campos: [
        { k: 'nombre', etiqueta: 'Nombre (ej. 1.er semestre · Ago–Dic 2026)', tipo: 'texto', requerido: true },
        { k: 'ciclo', etiqueta: 'Ciclo (ej. 2026–2027)', tipo: 'texto', requerido: true },
        { k: 'fecha_inicio', etiqueta: 'Inicio', tipo: 'fecha', requerido: true },
        { k: 'fecha_fin', etiqueta: 'Fin', tipo: 'fecha', requerido: true },
        { k: 'estado', etiqueta: 'Estado (para cerrar usa "Cerrar periodo")', tipo: 'select', opciones: [['planeado', 'Planeado'], ['activo', 'Activo']] },
      ],
      buscar: (f) => `${f.nombre} ${f.ciclo}`,
    },
    {
      clave: 'conceptos',
      titulo: 'Conceptos de pago',
      singular: 'concepto',
      ruta: '/conceptos-pago',
      columnas: [
        { titulo: 'Concepto', valor: (f) => <span className="text-cuerpo-fuerte text-texto">{String(f.nombre)}</span> },
        { titulo: 'Tipo', ancho: 'w-[140px]', valor: (f) => String(f.tipo) },
        { titulo: 'Monto', ancho: 'w-[140px]', valor: (f) => formato.dinero(Number(f.monto), { centavos: true }) },
        { titulo: 'Recurrente', ancho: 'w-[160px]', valor: (f) => (f.recurrente ? `${f.num_mensualidades ?? '—'} mensualidades · día ${f.dia_vencimiento ?? '—'}` : 'Pago único') },
        { titulo: 'Estado', ancho: 'w-[100px]', valor: (f) => <Chip estado={f.activo ? 'exito' : 'neutro'}>{f.activo ? 'Activo' : 'Inactivo'}</Chip> },
      ],
      campos: [
        { k: 'nombre', etiqueta: 'Nombre (ej. Colegiatura)', tipo: 'texto', requerido: true },
        { k: 'tipo', etiqueta: 'Tipo', tipo: 'select', opciones: [['inscripcion', 'Inscripción'], ['reinscripcion', 'Reinscripción'], ['colegiatura', 'Colegiatura'], ['otro', 'Otro']], requerido: true },
        { k: 'monto', etiqueta: 'Monto (MXN)', tipo: 'numero', requerido: true },
        { k: 'recurrente', etiqueta: 'Se cobra cada mes', tipo: 'bool' },
        { k: 'num_mensualidades', etiqueta: 'Número de mensualidades', tipo: 'numero' },
        { k: 'dia_vencimiento', etiqueta: 'Día de vencimiento (1–28)', tipo: 'numero' },
        { k: 'activo', etiqueta: 'Activo', tipo: 'bool' },
      ],
      buscar: (f) => String(f.nombre),
    },
  ];
}

function ModalFila({ cat, fila, abierto, onCerrar }: { cat: Catalogo; fila?: Fila; abierto: boolean; onCerrar: () => void }) {
  const qc = useQueryClient();
  const [v, setV] = useState<Record<string, unknown>>({});
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState<string | null>(null);
  useEffect(() => {
    if (!abierto) return;
    setError(null);
    setPassword(null);
    const base: Record<string, unknown> = {};
    for (const c of cat.campos) {
      const x = fila?.[c.k];
      base[c.k] = c.tipo === 'fecha' && x ? String(x).slice(0, 10) : c.tipo === 'bool' ? (x ?? true) : typeof x === 'object' && x ? (x as Fila)._id : (x ?? '');
    }
    if (!fila && cat.clave === 'conceptos') base.recurrente = false;
    setV(base);
  }, [abierto, fila, cat]);
  const guardar = useMutation({
    mutationFn: (d: Record<string, unknown>) => (fila ? api.put<Fila>(`${cat.ruta}/${fila._id}`, d) : api.post<Fila & { password_temporal?: string }>(cat.ruta, d)),
    onSuccess: () => {
      [cat.clave, 'materias', 'grupos', 'periodos', 'docentes', 'conceptos'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    },
  });

  async function enviar() {
    setError(null);
    const d: Record<string, unknown> = {};
    for (const c of cat.campos) {
      if (fila && c.soloAlCrear) continue;
      const x = v[c.k];
      if (c.requerido && (x === '' || x == null)) return setError(`Falta “${c.etiqueta}”.`);
      if (x === '' || x == null) continue;
      d[c.k] = c.tipo === 'numero' || (c.tipo === 'select' && c.k === 'nivel') ? Number(x) : c.tipo === 'fecha' ? `${x}T12:00:00.000Z` : x;
    }
    try {
      const r = await guardar.mutateAsync(d);
      if (!fila && 'password_temporal' in r && r.password_temporal) {
        setPassword(String(r.password_temporal));
        return;
      }
      avisar.exito(fila ? 'Cambios guardados' : 'Registro creado');
      onCerrar();
    } catch (e) {
      setError(e instanceof ApiError ? (e.status === 409 || /duplicate|E11000/.test(e.message) ? 'Ya existe un registro con esos datos (clave o correo repetido).' : e.message) : 'No se pudo guardar.');
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={password ? 'Cuenta creada' : fila ? `Editar ${cat.singular}` : NUEVO[cat.clave]}
      ancho={560}
      separado
      pie={
        password ? (
          <Button onClick={onCerrar}>Listo</Button>
        ) : (
          <>
            <Button variante="secundario" onClick={onCerrar}>
              Cancelar
            </Button>
            <Button cargando={guardar.isPending} onClick={enviar}>
              Guardar
            </Button>
          </>
        )
      }
    >
      {password ? (
        <div className="flex flex-col gap-3">
          <p className="text-cuerpo text-texto-2">Comparte estos datos con {String(v.nombre_completo)}. Al entrar por primera vez deberá cambiar su contraseña.</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-control border border-borde bg-sutil px-4 py-3">
              <p className="text-etiqueta text-texto-2">Usuario</p>
              <p className="text-cuerpo-fuerte break-all text-texto">{String(v.email)}</p>
            </div>
            <div className="rounded-control border border-borde bg-sutil px-4 py-3">
              <p className="text-etiqueta text-texto-2">Contraseña temporal</p>
              <p className="font-mono text-subtitulo text-texto select-all">{password}</p>
            </div>
          </div>
          <Alerta tipo="advertencia">La contraseña solo se muestra esta vez.</Alerta>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <AnimatePresence>{error && <Alerta tipo="peligro">{error}</Alerta>}</AnimatePresence>
          {cat.campos
            .filter((c) => !(fila && c.soloAlCrear))
            .filter((c) => !(cat.clave === 'conceptos' && ['num_mensualidades', 'dia_vencimiento'].includes(c.k) && !v.recurrente))
            .map((c) =>
              c.tipo === 'bool' ? (
                <Interruptor key={c.k} activo={!!v[c.k]} onCambio={(x) => setV((s) => ({ ...s, [c.k]: x }))} etiqueta={c.etiqueta} />
              ) : (
                <label key={c.k} className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold text-texto">{c.etiqueta}</span>
                  {c.tipo === 'select' ? (
                    <Select value={String(v[c.k] ?? '')} onChange={(e) => setV((s) => ({ ...s, [c.k]: e.target.value }))}>
                      <option value="">Elige…</option>
                      {c.opciones?.map(([val, t]) => (
                        <option key={val} value={val}>
                          {t}
                        </option>
                      ))}
                    </Select>
                  ) : (
                    <Input
                      type={c.tipo === 'numero' ? 'number' : c.tipo === 'fecha' ? 'date' : c.tipo === 'correo' ? 'email' : 'text'}
                      value={String(v[c.k] ?? '')}
                      onChange={(e) => setV((s) => ({ ...s, [c.k]: e.target.value }))}
                    />
                  )}
                </label>
              )
            )}
        </div>
      )}
    </Modal>
  );
}

export default function CatalogosPage() {
  const periodos = usePeriodosOpc();
  const lista = useMemo(() => catalogos(periodos), [periodos]);
  const [params] = useSearchParams();
  const [clave, setClave] = useState(params.get('tab') || 'personal');
  const accionPeriodo = useAccionPeriodo();
  const estados = clave === 'estados';
  const cat = lista.find((c) => c.clave === clave) ?? lista[0];
  const qc = useQueryClient();
  const q = useQuery({ enabled: !estados, queryKey: [cat.clave === 'personal' ? 'personal-todo' : cat.clave, 'catalogo'], queryFn: () => api.get<P<Fila>>(cat.ruta, { limit: 100 }).then((r) => r.datos) });
  const [texto, setTexto] = useState('');
  const [editando, setEditando] = useState<Fila | undefined>();
  const [nuevo, setNuevo] = useState(false);
  const [borrar, setBorrar] = useState<Fila | null>(null);
  const [clave2, setClave2] = useState<string | null>(null);
  const eliminar = useMutation({ mutationFn: (id: string) => api.del(`${cat.ruta}/${id}`), onSuccess: () => qc.invalidateQueries() });
  const restablecer = useMutation({ mutationFn: (id: string) => api.post<{ password_temporal: string }>(`/personal/${id}/restablecer-password`) });
  const filas = (q.data ?? []).filter((f) => !texto.trim() || cat.buscar(f).toLowerCase().includes(texto.trim().toLowerCase()));

  return (
    <Pagina>
      <EncabezadoPagina
        migas={<Migas items={[{ texto: 'Cursos', to: '/cursos' }, { texto: 'Catálogos' }]} />}
        titulo="Catálogos"
        subtitulo="Docentes, materias, grupos, periodos, conceptos de pago y estados de admisión que usa toda la plataforma."
        acciones={<Button onClick={() => setNuevo(true)}>+ {NUEVO[clave]}</Button>}
      />
      <div className="flex items-center justify-between gap-3">
        <Segmentado id="cat" valor={clave} onCambio={(c) => (setClave(c), setTexto(''))} opciones={[...lista.map((c) => ({ valor: c.clave, texto: c.titulo })), { valor: 'estados', texto: 'Estados de admisión' }]} />
        {!estados && <Buscador className="w-[240px]" placeholder="Buscar…" value={texto} onChange={(e) => setTexto(e.target.value)} />}
      </div>
      {clave === 'periodos' && <AccionesPeriodos periodos={q.data ?? []} />}
      {estados ? (
        <EstadosAdmision nuevo={nuevo} onCerrarNuevo={() => setNuevo(false)} />
      ) : (
      <Card padding="" className="overflow-hidden">
        <EncabezadoTabla>
          {cat.columnas.map((c) => (
            <p key={c.titulo} className={c.ancho ?? 'flex-1'}>
              {c.titulo}
            </p>
          ))}
          <p className="w-8" />
        </EncabezadoTabla>
        {q.isPending ? (
          <Skeleton className="m-5 h-40" />
        ) : q.isError ? (
          <EstadoError className="m-5" onReintentar={() => q.refetch()} />
        ) : !filas.length ? (
          <EstadoVacio className="py-12" titulo={`Sin ${cat.titulo.toLowerCase()}`} accion={<Button onClick={() => setNuevo(true)}>+ {NUEVO[cat.clave]}</Button>} />
        ) : (
          <AnimatePresence initial={false} mode="popLayout">
            {filas.map((f) => (
              <motion.div key={f._id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => !(cat.clave === 'periodos' && f.estado === 'cerrado') && setEditando(f)} className="flex cursor-pointer items-center gap-4 border-b border-borde px-5 py-3 text-cuerpo text-texto transition-colors last:border-0 hover:bg-sutil/70">
                {cat.columnas.map((c) => (
                  <div key={c.titulo} className={`${c.ancho ?? 'min-w-0 flex-1'} truncate`}>
                    {c.valor(f)}
                  </div>
                ))}
                <div className="w-8" onClick={(e) => e.stopPropagation()}>
                  <MenuAcciones
                    opciones={[
                      ...(cat.clave === 'periodos' && f.estado === 'cerrado' ? [] : [{ texto: 'Editar', onClick: () => setEditando(f) }]),
                      ...(cat.clave === 'periodos' ? accionesFilaPeriodo(f, accionPeriodo) : []),
                      ...(cat.clave === 'personal'
                        ? [{ texto: 'Restablecer contraseña', onClick: () => restablecer.mutate(f._id, { onSuccess: (r) => setClave2(r.password_temporal), onError: (e) => avisar.error('No se pudo', (e as Error).message) }) }]
                        : []),
                      ...(cat.clave === 'periodos' && f.estado === 'cerrado' ? [] : [{ texto: 'Eliminar', peligro: true, onClick: () => setBorrar(f) }]),
                    ]}
                  />
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        )}
      </Card>
      )}
      {accionPeriodo.modal}
      <ModalFila cat={cat} abierto={!estados && (nuevo || !!editando)} fila={editando} onCerrar={() => (setNuevo(false), setEditando(undefined))} />
      <Modal
        abierto={!!borrar}
        onCerrar={() => setBorrar(null)}
        titulo={`¿Eliminar ${cat.singular}?`}
        descripcion="Si está en uso (cursos, cargos o alumnos), el sistema no lo permitirá; en ese caso desactívalo."
        ancho={460}
        pie={
          <>
            <Button variante="secundario" onClick={() => setBorrar(null)}>
              Cancelar
            </Button>
            <Button
              variante="peligro"
              cargando={eliminar.isPending}
              onClick={() => borrar && eliminar.mutate(borrar._id, { onSuccess: () => (avisar.exito('Eliminado'), setBorrar(null)), onError: (e) => (avisar.error('No se pudo eliminar', (e as Error).message), setBorrar(null)) })}
            >
              Eliminar
            </Button>
          </>
        }
      />
      <Modal abierto={!!clave2} onCerrar={() => setClave2(null)} titulo="Nueva contraseña temporal" descripcion="Las sesiones anteriores se cerraron. Compártela con la persona; deberá cambiarla al entrar." ancho={440} pie={<Button onClick={() => setClave2(null)}>Listo</Button>}>
        <p className="rounded-control border border-borde bg-sutil px-4 py-3 font-mono text-subtitulo text-texto select-all">{clave2}</p>
      </Modal>
    </Pagina>
  );
}
