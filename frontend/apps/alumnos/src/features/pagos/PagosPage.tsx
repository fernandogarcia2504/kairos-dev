import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { useQueryClient } from '@tanstack/react-query';
import type { Cargo } from '@kairos/api';
import { Button, Card, Chip, EncabezadoPagina, Escalonado, EstadoError, EstadoVacio, Pagina, Segmentado, Skeleton, aparecer, cn } from '@kairos/ui';
import { ESCUELA } from '@/shared/config';
import { useMisCargos, useMisPagos } from './api';
import { ModalPagar } from './components/ModalPagar';
import { ESTADO_CARGO, METODO, pagoPorCargo, partesCargo, pesos, porPagar, saldoDe, venceCorto, venceLargo } from './util';

type Filtro = 'todos' | 'por_pagar' | 'pagados';

// Íconos de "Métodos de pago aceptados" (20 px, mismo trazo que el diseño)
const Icono = {
  tarjeta: (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
      <rect x="2.5" y="4.5" width="15" height="11" rx="2" stroke="#155F45" strokeWidth="1.5" />
      <path d="M2.5 8h15M5.5 12h3" stroke="#155F45" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  ),
  transferencia: (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
      <path d="M4 7h12m0 0-3-3m3 3-3 3M16 13H4m0 0 3-3m-3 3 3 3" stroke="#264C8F" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  efectivo: (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
      <rect x="2.5" y="5.5" width="15" height="9" rx="1.5" stroke="#7A4F08" strokeWidth="1.5" />
      <circle cx="10" cy="10" r="2" stroke="#7A4F08" strokeWidth="1.5" />
    </svg>
  ),
};

function Metodo({ icono, fondo, titulo, subtitulo, nota, notaColor, pie }: { icono: ReactNode; fondo: string; titulo: string; subtitulo: string; nota?: string; notaColor?: string; pie?: ReactNode }) {
  return (
    <Card padding="p-5" className="flex min-w-0 flex-1 flex-col gap-3.5 self-stretch">
      <div className="flex items-center gap-3">
        <div className={cn('flex size-11 shrink-0 items-center justify-center rounded-[12px]', fondo)}>{icono}</div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-subtitulo text-texto">{titulo}</p>
          <p className="text-pequeno text-texto-2">{subtitulo}</p>
        </div>
      </div>
      {nota && <p className={cn('text-pequeno', notaColor)}>{nota}</p>}
      {pie && <div className="w-full border-t border-borde pt-3 text-cuerpo text-texto">{pie}</div>}
    </Card>
  );
}

const COLS = 'flex items-center gap-3 px-5';

export default function PagosPage({ pagar = false }: { pagar?: boolean }) {
  const navegar = useNavigate();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const cargos = useMisCargos();
  const pagos = useMisPagos();

  const lista = cargos.data ?? [];
  const pendientes = useMemo(() => lista.filter(porPagar).sort((a, b) => +new Date(a.fecha_vencimiento) - +new Date(b.fecha_vencimiento)), [lista]);
  const proximo = pendientes[0];
  const porCargo = useMemo(() => pagoPorCargo(pagos.data ?? []), [pagos.data]);

  const filas = useMemo(() => {
    const orden = [...lista].sort((a, b) => {
      // Primero lo que se debe (por fecha de vencimiento), luego lo pagado (más reciente primero)
      const pa = porPagar(a) ? 0 : 1;
      const pb = porPagar(b) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return pa === 0 ? +new Date(a.fecha_vencimiento) - +new Date(b.fecha_vencimiento) : +new Date(b.fecha_vencimiento) - +new Date(a.fecha_vencimiento);
    });
    if (filtro === 'por_pagar') return orden.filter(porPagar);
    if (filtro === 'pagados') return orden.filter((c) => c.estado === 'pagado' || c.estado === 'por_validar');
    return orden;
  }, [lista, filtro]);

  const preseleccion = useMemo(() => {
    const id = params.get('cargo');
    return id ? [id] : proximo ? [proximo._id] : [];
  }, [params, proximo]);

  const abrirPago = (c?: Cargo) => navegar(`/pagos/pagar${c ? `?cargo=${c._id}` : ''}`);
  const cerrarPago = () => {
    navegar('/pagos', { replace: true });
    // El webhook de Stripe confirma unos segundos después; refrescamos para reflejarlo.
    for (const ms of [1500, 5000]) setTimeout(() => qc.invalidateQueries({ queryKey: ['mis-cargos'] }), ms);
  };

  return (
    <Pagina>
      <EncabezadoPagina titulo="Pagos" />

      {/* Tu próximo pago */}
      {cargos.isPending ? (
        <Card padding="p-6" className="flex w-full flex-col gap-3">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-9 w-72" />
          <Skeleton className="mt-1 h-10 w-36" />
        </Card>
      ) : cargos.isError ? (
        <EstadoError onReintentar={() => cargos.refetch()} />
      ) : proximo ? (
        <Card padding="p-6" className="flex w-full flex-col gap-2.5">
          <p className="text-subtitulo text-marca-fuerte">Tu próximo pago</p>
          <div className="flex flex-wrap items-baseline gap-3.5">
            <p className="text-[32px] leading-[1.2] font-bold text-texto">{pesos(saldoDe(proximo))}</p>
            <p className={cn('text-cuerpo', proximo.estado === 'vencido' ? 'text-peligro' : 'text-texto-2')}>
              {proximo.descripcion.split(' · ')[0]} · {proximo.estado === 'vencido' ? `venció el ${venceCorto(proximo.fecha_vencimiento)}` : venceLargo(proximo.fecha_vencimiento)}
              {pendientes.length > 1 && ` · ${pendientes.length - 1} concepto${pendientes.length > 2 ? 's' : ''} más por pagar`}
            </p>
          </div>
          <div className="pt-1.5">
            <Button onClick={() => abrirPago(proximo)}>Pagar en línea</Button>
          </div>
        </Card>
      ) : (
        <Card padding="p-6" className="flex w-full items-center gap-4">
          <div className="flex size-11 items-center justify-center rounded-[12px] bg-exito-fondo">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
              <path d="M5 10.5l3.5 3.5L15 7" stroke="#155F45" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div>
            <p className="text-subtitulo text-marca-fuerte">Estás al corriente</p>
            <p className="text-cuerpo text-texto-2">No tienes pagos pendientes por ahora.</p>
          </div>
        </Card>
      )}

      {/* Métodos de pago aceptados */}
      <section className="flex w-full flex-col gap-4">
        <h2 className="text-titulo-tarjeta text-texto">Métodos de pago aceptados</h2>
        <Escalonado className="flex w-full gap-4">
          <Metodo icono={Icono.tarjeta} fondo="bg-exito-fondo" titulo="Nuestra plataforma" subtitulo="Tarjeta en línea desde nuestro portal." nota="Se confirma automáticamente." notaColor="text-exito" />
          <Metodo
            icono={Icono.transferencia}
            fondo="bg-info-fondo"
            titulo="Transferencia"
            subtitulo="Referencia: Matrícula + Mes pagado"
            nota="Sube tu comprobante por WhatsApp y Control Escolar lo valida."
            notaColor="text-info"
            pie={<span className="select-all">CLABE: {ESCUELA.pagos.clabe}</span>}
          />
          <Metodo icono={Icono.efectivo} fondo="bg-advertencia-fondo" titulo="Efectivo" subtitulo="Directamente en caja." pie={`Horario en caja: ${ESCUELA.pagos.horarioCaja}`} />
        </Escalonado>
      </section>

      {/* Estado de cuenta */}
      <Card padding="" className="w-full overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4">
          <h2 className="text-titulo-tarjeta text-texto">Estado de cuenta</h2>
          <Segmentado
            id="filtro-pagos"
            valor={filtro}
            onCambio={(v) => setFiltro(v as Filtro)}
            opciones={[
              { valor: 'todos', texto: 'Todos' },
              { valor: 'por_pagar', texto: 'Por pagar' },
              { valor: 'pagados', texto: 'Pagados' },
            ]}
          />
        </div>
        <div className={cn(COLS, 'bg-sutil py-2.5 text-encabezado-tabla text-texto-2')}>
          <p className="min-w-0 flex-1">Concepto</p>
          <p className="w-[180px] shrink-0">Fecha</p>
          <p className="w-[150px] shrink-0">Método</p>
          <p className="w-[110px] shrink-0">Monto</p>
          <p className="w-[120px] shrink-0">Estado</p>
          <p className="w-24 shrink-0" />
        </div>
        {cargos.isPending ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className={cn(COLS, 'border-t border-borde py-[18px]')}>
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-3.5 w-32" />
              </div>
              <Skeleton className="h-4 w-[180px]" />
              <Skeleton className="h-4 w-[150px]" />
              <Skeleton className="h-4 w-[110px]" />
              <Skeleton className="h-6 w-[120px] rounded-full" />
              <div className="w-24" />
            </div>
          ))
        ) : cargos.isError ? (
          <EstadoError className="m-5" onReintentar={() => cargos.refetch()} />
        ) : filas.length === 0 ? (
          <EstadoVacio
            className="border-t border-borde py-12"
            titulo={filtro === 'por_pagar' ? 'No tienes pagos pendientes' : filtro === 'pagados' ? 'Aún no hay pagos registrados' : 'Tu estado de cuenta está vacío'}
            descripcion="Aquí aparecerán tus colegiaturas, inscripciones y otros conceptos."
          />
        ) : (
          <motion.div initial="inicial" animate="visible" variants={{ visible: { transition: { staggerChildren: 0.035 } } }}>
            <AnimatePresence initial={false} mode="popLayout">
              {filas.map((c) => {
                const { titulo, detalle } = partesCargo(c);
                const pago = porCargo.get(c._id);
                const est = ESTADO_CARGO[c.estado];
                const debe = porPagar(c);
                return (
                  <motion.div
                    key={c._id}
                    layout
                    variants={aparecer}
                    exit={{ opacity: 0, transition: { duration: 0.12 } }}
                    className={cn(COLS, 'border-t border-borde py-3.5 transition-colors hover:bg-sutil/60')}
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <p className="truncate text-cuerpo-fuerte text-texto">{titulo}</p>
                      <p className="truncate text-pequeno text-texto-2">{detalle || (c.origen === 'admin' ? 'Cargo de Control Escolar' : '—')}</p>
                    </div>
                    <p className={cn('w-[180px] shrink-0 text-cuerpo', c.estado === 'vencido' ? 'text-peligro' : 'text-texto-2')}>
                      {debe ? `${c.estado === 'vencido' ? 'Venció' : 'Vence'} ${venceCorto(c.fecha_vencimiento)}` : pago ? `Pagado ${venceCorto(pago.fecha_pago)}` : venceCorto(c.fecha_vencimiento)}
                    </p>
                    <p className="w-[150px] shrink-0 text-cuerpo text-texto">{pago ? METODO[pago.metodo] : '—'}</p>
                    <p className="w-[110px] shrink-0 text-cuerpo-fuerte text-texto">{pesos(debe ? saldoDe(c) : c.monto - (c.descuento ?? 0))}</p>
                    <div className="w-[120px] shrink-0">
                      <Chip estado={est.chip}>{est.texto}</Chip>
                    </div>
                    <div className="flex w-24 shrink-0 justify-end">
                      {debe && (
                        <Button variante="secundario" onClick={() => abrirPago(c)}>
                          Pagar
                        </Button>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </motion.div>
        )}
      </Card>

      <ModalPagar abierto={pagar} onCerrar={cerrarPago} cargos={pendientes} preseleccion={preseleccion} />
    </Pagina>
  );
}
