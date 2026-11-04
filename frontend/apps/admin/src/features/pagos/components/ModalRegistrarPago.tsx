import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { ApiError, formato } from '@kairos/api';
import { Alerta, Avatar, Buscador, Button, Casilla, Input, Modal, SelectorOpciones, Skeleton, ZonaArchivo, avisar, cn } from '@kairos/ui';
import { useSubida } from '@/shared/archivos';
import { buscarAlumnos, useCargos, useRegistrarPago } from '../api';

type AlumnoSel = { _id: string; nombre_completo: string; matricula?: string; grupo?: string };
const pesos = (n: number) => formato.dinero(n, { centavos: true });
const saldo = (c: { monto: number; descuento?: number; monto_pagado?: number }) => Math.max(0, c.monto - (c.descuento ?? 0) - (c.monto_pagado ?? 0));

function useDebounce<T>(v: T, ms = 300) {
  const [x, setX] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setX(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return x;
}

/** Registrar un pago recibido por transferencia o en caja. Efectivo se valida al momento; transferencia queda "por validar". */
export function ModalRegistrarPago({ abierto, onCerrar, alumnoInicial }: { abierto: boolean; onCerrar: () => void; alumnoInicial?: AlumnoSel }) {
  const [texto, setTexto] = useState('');
  const q = useDebounce(texto.trim());
  const [alumno, setAlumno] = useState<AlumnoSel | null>(null);
  const [montos, setMontos] = useState<Record<string, string>>({});
  const [metodo, setMetodo] = useState<'transferencia' | 'efectivo'>('efectivo');
  const [referencia, setReferencia] = useState('');
  const [fecha, setFecha] = useState(new Date().toISOString().slice(0, 10));
  const [error, setError] = useState<string | null>(null);
  const registrar = useRegistrarPago();
  const subida = useSubida('comprobante', alumno?._id ?? '');

  useEffect(() => {
    if (!abierto) return;
    setTexto('');
    setAlumno(alumnoInicial ?? null);
    setMontos({});
    setMetodo('efectivo');
    setReferencia('');
    setError(null);
    subida.reiniciar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto, alumnoInicial]);

  const resultados = useQuery({ queryKey: ['buscar-alumnos', q], queryFn: () => buscarAlumnos(q), enabled: abierto && !alumno && q.length >= 2 });
  const cargos = useCargos({ alumno_id: alumno?._id }, !!alumno);
  const pendientes = useMemo(() => (cargos.data?.datos ?? []).filter((c) => ['pendiente', 'vencido'].includes(c.estado)).sort((a, b) => +new Date(a.fecha_vencimiento) - +new Date(b.fecha_vencimiento)), [cargos.data]);
  const total = Object.values(montos).reduce((s, m) => s + (Number(m) || 0), 0);

  async function guardar() {
    setError(null);
    if (!alumno) return setError('Busca y elige al alumno.');
    const aplicados = Object.entries(montos)
      .map(([cargo_id, m]) => ({ cargo_id, monto_aplicado: Math.round(Number(m) * 100) / 100 }))
      .filter((a) => a.monto_aplicado > 0);
    if (!aplicados.length) return setError('Marca al menos un concepto a pagar.');
    for (const a of aplicados) {
      const c = pendientes.find((x) => x._id === a.cargo_id);
      if (c && a.monto_aplicado > saldo(c) + 0.001) return setError(`El monto para “${c.descripcion}” excede su saldo (${pesos(saldo(c))}).`);
    }
    if (metodo === 'transferencia' && !referencia.trim() && !subida.resultado) return setError('Para transferencias anota la referencia o sube el comprobante.');
    try {
      const p = await registrar.mutateAsync({
        alumno_id: alumno._id,
        cargos: aplicados,
        metodo,
        monto: Math.round(total * 100) / 100,
        referencia: referencia.trim() || undefined,
        comprobante_url: subida.resultado?.ref,
        fecha_pago: new Date(`${fecha}T12:00:00`).toISOString(),
      });
      avisar.exito(metodo === 'efectivo' ? 'Pago registrado y validado' : 'Transferencia registrada', metodo === 'efectivo' ? `Recibo ${p.folio_recibo ?? ''}` : 'Queda en “Por validar”.');
      onCerrar();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'No se pudo registrar el pago.');
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Registrar pago"
      descripcion="Pagos recibidos en caja o por transferencia. Los pagos con tarjeta se registran solos."
      ancho={620}
      separado
      pieClassName="justify-between bg-sutil px-7 py-5"
      pie={
        <>
          <div>
            <p className="text-pequeno text-texto-2">Total</p>
            <motion.p key={total} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} className="text-[22px] leading-[1.2] font-bold text-texto">
              {pesos(total)} MXN
            </motion.p>
          </div>
          <div className="flex gap-3">
            <Button variante="secundario" onClick={onCerrar}>
              Cancelar
            </Button>
            <Button onClick={guardar} cargando={registrar.isPending} disabled={!alumno || total <= 0}>
              Registrar pago
            </Button>
          </div>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <AnimatePresence>{error && <Alerta tipo="peligro">{error}</Alerta>}</AnimatePresence>
        <div className="flex flex-col gap-2">
          <p className="text-cuerpo-fuerte text-texto">Alumno</p>
          {alumno ? (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-3 rounded-control border border-marca bg-exito-fondo/40 px-3.5 py-2.5">
              <Avatar nombre={alumno.nombre_completo} />
              <div className="flex-1">
                <p className="text-cuerpo-fuerte text-texto">{alumno.nombre_completo}</p>
                <p className="text-etiqueta text-texto-2">{[alumno.matricula, alumno.grupo].filter(Boolean).join(' · ')}</p>
              </div>
              {!alumnoInicial && (
                <button type="button" className="text-pequeno font-semibold text-marca-fuerte hover:underline" onClick={() => (setAlumno(null), setMontos({}))}>
                  Cambiar
                </button>
              )}
            </motion.div>
          ) : (
            <div className="relative">
              <Buscador autoFocus placeholder="Nombre o matrícula…" value={texto} onChange={(e) => setTexto(e.target.value)} className="h-11" />
              <AnimatePresence>
                {q.length >= 2 && (
                  <motion.ul initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute inset-x-0 top-12 z-20 max-h-64 overflow-auto rounded-control border border-borde bg-superficie p-1 shadow-modal">
                    {resultados.isFetching && !resultados.data ? (
                      <li className="p-3">
                        <Skeleton className="h-4 w-48" />
                      </li>
                    ) : resultados.data?.length ? (
                      resultados.data.map((a) => (
                        <li key={a._id}>
                          <button
                            type="button"
                            onClick={() => setAlumno({ _id: a._id, nombre_completo: a.nombre_completo, matricula: a.matricula, grupo: a.academico?.grupo_actual_id?.nombre })}
                            className="flex w-full items-center gap-3 rounded-[7px] px-3 py-2 text-left hover:bg-pagina"
                          >
                            <Avatar nombre={a.nombre_completo} tamano={28} />
                            <span className="flex-1 text-cuerpo text-texto">{a.nombre_completo}</span>
                            <span className="text-etiqueta text-texto-2">{a.matricula}</span>
                          </button>
                        </li>
                      ))
                    ) : (
                      <li className="px-3 py-2.5 text-pequeno text-texto-2">Ningún alumno coincide.</li>
                    )}
                  </motion.ul>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>

        {alumno && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-2">
            <p className="text-cuerpo-fuerte text-texto">¿Qué está pagando?</p>
            {cargos.isPending ? (
              <Skeleton className="h-28 rounded-control" />
            ) : pendientes.length === 0 ? (
              <p className="rounded-control bg-sutil px-4 py-3 text-pequeno text-texto-2">Este alumno no tiene conceptos pendientes.</p>
            ) : (
              pendientes.map((c) => {
                const marcado = montos[c._id] !== undefined;
                return (
                  <div key={c._id} className={cn('flex items-center gap-3 rounded-control border px-3.5 py-2.5 transition-colors', marcado ? 'border-marca bg-exito-fondo/30' : 'border-borde')}>
                    <Casilla
                      marcada={marcado}
                      onCambio={(v) =>
                        setMontos((m) => {
                          const n = { ...m };
                          if (v) n[c._id] = String(saldo(c));
                          else delete n[c._id];
                          return n;
                        })
                      }
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-cuerpo-fuerte text-texto">{c.descripcion}</p>
                      <p className={cn('text-etiqueta', c.estado === 'vencido' ? 'text-peligro' : 'text-texto-2')}>
                        Saldo {pesos(saldo(c))} · {c.estado === 'vencido' ? 'venció' : 'vence'} {formato.fecha(c.fecha_vencimiento)}
                      </p>
                    </div>
                    <div className="relative w-32">
                      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-cuerpo text-texto-2">$</span>
                      <Input type="number" min={0} step="0.01" disabled={!marcado} value={montos[c._id] ?? ''} onChange={(e) => setMontos((m) => ({ ...m, [c._id]: e.target.value }))} className="h-10 pl-6 text-right" />
                    </div>
                  </div>
                );
              })
            )}
          </motion.div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-2">
            <p className="text-cuerpo-fuerte text-texto">Método</p>
            <SelectorOpciones
              valor={metodo}
              onCambio={setMetodo}
              opciones={[
                { valor: 'efectivo', texto: 'Efectivo' },
                { valor: 'transferencia', texto: 'Transferencia' },
              ]}
            />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="fecha-pago" className="text-cuerpo-fuerte text-texto">
              Fecha del pago
            </label>
            <Input id="fecha-pago" type="date" max={new Date().toISOString().slice(0, 10)} value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </div>
        </div>
        <AnimatePresence initial={false}>
          {metodo === 'transferencia' && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="flex flex-col gap-4 overflow-hidden">
              <div className="flex flex-col gap-2">
                <label htmlFor="ref" className="text-cuerpo-fuerte text-texto">
                  Referencia o clave de rastreo
                </label>
                <Input id="ref" placeholder="Ej. A01642285 OCT" value={referencia} onChange={(e) => setReferencia(e.target.value)} />
              </div>
              <div className="flex flex-col gap-2">
                <p className="text-cuerpo-fuerte text-texto">Comprobante</p>
                <ZonaArchivo centrada deshabilitado={!alumno} accept=".pdf,.jpg,.jpeg,.png,.heic,.webp" maxMb={15} estado={subida.estado} onArchivo={subida.subir} texto={alumno ? 'Arrastra o elige el comprobante' : 'Primero elige al alumno'} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {metodo === 'efectivo' && <Alerta tipo="info">Los pagos en efectivo se validan al registrarlos y generan su folio de recibo.</Alerta>}
      </div>
    </Modal>
  );
}
