import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { formato } from '@kairos/api';
import { Buscador, Button, Card, Chip, EncabezadoPagina, EncabezadoTabla, EstadoError, EstadoVacio, Pagina, Segmentado, Select, Skeleton, type EstadoChip, escalonado } from '@kairos/ui';
import { useCargos, usePagos, usePorValidar, type CargoAdmin, type PagoAdmin } from './api';
import { TarjetaPorValidar } from './components/TarjetaPorValidar';
import { ModalRegistrarPago } from './components/ModalRegistrarPago';

type Pestana = 'todos' | 'validado' | 'por_validar' | 'vencidos';
const METODO: Record<PagoAdmin['metodo'], string> = { en_linea: 'Plataforma', transferencia: 'Transferencia', efectivo: 'Efectivo' };
const ESTADO: Record<PagoAdmin['estado'], { t: string; c: EstadoChip }> = {
  validado: { t: 'Pagado', c: 'exito' },
  por_validar: { t: 'Por validar', c: 'info' },
  pendiente: { t: 'En proceso', c: 'contorno' },
  rechazado: { t: 'Rechazado', c: 'peligro' },
};
const pesos = (n: number) => `${formato.dinero(n, { centavos: true })} MXN`;

function useDebounce<T>(v: T, ms = 300) {
  const [x, setX] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setX(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return x;
}

const meses = () => {
  const hoy = new Date();
  return Array.from({ length: 12 }, (_, i) => new Date(hoy.getFullYear(), hoy.getMonth() - i, 1));
};
const etiquetaMes = (d: Date) => {
  const s = d.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' }).replace(' de ', ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

function FilaPago({ p }: { p: PagoAdmin }) {
  const navegar = useNavigate();
  const est = ESTADO[p.estado];
  const concepto = p.cargos.map((c) => c.cargo_id?.descripcion?.split(' · ')[0]).filter(Boolean);
  return (
    <motion.div layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => navegar(`/estudiantes/${p.alumno_id._id}?tab=pagos`)} className="flex cursor-pointer items-center gap-4 border-b border-borde px-5 py-3.5 transition-colors last:border-0 hover:bg-sutil/70">
      <p className="w-[170px] shrink-0 truncate text-cuerpo-fuerte text-texto">{p.alumno_id.nombre_completo}</p>
      <div className="min-w-0 flex-1">
        <p className="truncate text-cuerpo text-texto">{concepto.length > 1 ? `${concepto[0]} y ${concepto.length - 1} más` : (concepto[0] ?? 'Pago')}</p>
        <p className="text-etiqueta text-texto-2">{formato.fechaLarga(p.fecha_pago).replace(/ de /g, ' ')}</p>
      </div>
      <p className="w-[110px] shrink-0 text-cuerpo text-texto">{METODO[p.metodo]}</p>
      <p className="w-[140px] shrink-0 text-cuerpo text-texto">{pesos(p.monto)}</p>
      <div className="flex w-[100px] shrink-0 justify-end">
        <Chip estado={est.c}>{est.t}</Chip>
      </div>
    </motion.div>
  );
}

function FilaVencido({ c, onCobrar }: { c: CargoAdmin; onCobrar: () => void }) {
  const dias = Math.floor((Date.now() - +new Date(c.fecha_vencimiento)) / 864e5);
  const saldo = Math.max(0, c.monto - (c.descuento ?? 0) - (c.monto_pagado ?? 0));
  return (
    <motion.div layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-4 border-b border-borde px-5 py-3.5 last:border-0">
      <p className="w-[170px] shrink-0 truncate text-cuerpo-fuerte text-texto">{c.alumno_id.nombre_completo}</p>
      <div className="min-w-0 flex-1">
        <p className="truncate text-cuerpo text-texto">{c.descripcion.split(' · ')[0]}</p>
        <p className="text-etiqueta text-peligro">Venció hace {dias} día{dias !== 1 && 's'}</p>
      </div>
      <p className="w-[110px] shrink-0 text-cuerpo text-texto-2">—</p>
      <p className="w-[140px] shrink-0 text-cuerpo-fuerte text-texto">{pesos(saldo)}</p>
      <div className="flex w-[100px] shrink-0 justify-end">
        <Button variante="secundario" tamano="sm" onClick={onCobrar}>
          Cobrar
        </Button>
      </div>
    </motion.div>
  );
}

export default function PagosPage() {
  const [params] = useSearchParams();
  const lista = useMemo(meses, []);
  const [pestana, setPestana] = useState<Pestana>(params.get('estado') === 'por_validar' ? 'por_validar' : params.get('filtro') === 'vencidos' ? 'vencidos' : 'todos');
  const [mes, setMes] = useState(params.get('estado') || params.get('filtro') ? '' : '0');
  const [metodo, setMetodo] = useState('');
  const [texto, setTexto] = useState('');
  const [page, setPage] = useState(1);
  const [registrar, setRegistrar] = useState<{ alumno?: { _id: string; nombre_completo: string; matricula?: string } } | null>(null);
  const q = useDebounce(texto.trim());

  useEffect(() => setPage(1), [pestana, mes, metodo, q]);

  const rango = useMemo(() => {
    if (mes === '') return {};
    const d = lista[Number(mes)];
    return { desde: d.toISOString(), hasta: new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59).toISOString() };
  }, [mes, lista]);

  const pagos = usePagos({ ...rango, ...(metodo && { metodo }), ...(q && { q }), ...(pestana !== 'todos' && pestana !== 'vencidos' && { estado: pestana }), page });
  const vencidos = useCargos({ estado: 'vencido', ...(q && { q }), page }, pestana === 'vencidos');
  const porValidar = usePorValidar();
  const activa = pestana === 'vencidos' ? vencidos : pagos;
  const datos = activa.data;

  return (
    <Pagina>
      <EncabezadoPagina titulo="Pagos" />
      <div className="flex items-center gap-3">
        <Button tamano="lg" onClick={() => setRegistrar({})}>
          Registrar pago
        </Button>
        <span className="flex-1" />
        <Buscador className="h-11 w-[280px]" placeholder="Alumno, matrícula o folio…" value={texto} onChange={(e) => setTexto(e.target.value)} />
        <div className="relative w-[200px]">
          <svg className="pointer-events-none absolute top-1/2 left-3.5 z-10 -translate-y-1/2" width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
            <rect x="2" y="3" width="12" height="11" rx="2" stroke="#1F2421" strokeWidth="1.3" />
            <path d="M2 6.5h12M5.5 1.8v2.4M10.5 1.8v2.4" stroke="#1F2421" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
          <Select aria-label="Mes" value={mes} onChange={(e) => setMes(e.target.value)} className="pl-10" disabled={pestana === 'vencidos'}>
            <option value="">Todo el historial</option>
            {lista.map((d, i) => (
              <option key={i} value={String(i)}>
                {etiquetaMes(d)}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-[190px]">
          <Select aria-label="Método" value={metodo} onChange={(e) => setMetodo(e.target.value)} disabled={pestana === 'vencidos'}>
            <option value="">Todos los métodos</option>
            <option value="en_linea">Plataforma</option>
            <option value="transferencia">Transferencia</option>
            <option value="efectivo">Efectivo</option>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_358px] items-start gap-4">
        <Card padding="" className="overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4">
            <h2 className="text-titulo-tarjeta text-texto">Movimientos</h2>
            <Segmentado
              id="mov"
              tamano="sm"
              valor={pestana}
              onCambio={setPestana}
              opciones={[
                { valor: 'todos', texto: 'Todos' },
                { valor: 'validado', texto: 'Pagados' },
                { valor: 'por_validar', texto: 'Por validar' },
                { valor: 'vencidos', texto: 'Vencidos' },
              ]}
            />
          </div>
          <EncabezadoTabla>
            <p className="w-[170px]">Alumno</p>
            <p className="flex-1">Concepto</p>
            <p className="w-[110px]">Método</p>
            <p className="w-[140px]">Monto</p>
            <p className="w-[100px] text-right">Estado</p>
          </EncabezadoTabla>
          {activa.isPending ? (
            Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 border-b border-borde px-5 py-4">
                <Skeleton className="h-4 w-[150px]" />
                <Skeleton className="h-4 flex-1" />
                <Skeleton className="h-4 w-[100px]" />
                <Skeleton className="h-6 w-[80px] rounded-full" />
              </div>
            ))
          ) : activa.isError ? (
            <EstadoError className="m-5" onReintentar={() => activa.refetch()} />
          ) : !datos?.datos.length ? (
            <EstadoVacio className="py-12" titulo={pestana === 'vencidos' ? 'No hay cargos vencidos' : 'Sin movimientos con estos filtros'} descripcion={pestana === 'vencidos' ? 'Todos están al corriente. 🎉' : 'Prueba con otro mes, método o búsqueda.'} />
          ) : (
            <motion.div initial="inicial" animate="visible" variants={escalonado} style={{ opacity: activa.isFetching ? 0.6 : 1, transition: 'opacity 0.2s' }}>
              <AnimatePresence initial={false} mode="popLayout">
                {pestana === 'vencidos'
                  ? (datos.datos as CargoAdmin[]).map((c) => <FilaVencido key={c._id} c={c} onCobrar={() => setRegistrar({ alumno: c.alumno_id })} />)
                  : (datos.datos as PagoAdmin[]).map((p) => <FilaPago key={p._id} p={p} />)}
              </AnimatePresence>
            </motion.div>
          )}
          {datos && datos.paginas > 1 && (
            <div className="flex items-center justify-between border-t border-borde px-5 py-3 text-pequeno text-texto-2">
              <span>
                {datos.total} movimientos · página {datos.page} de {datos.paginas}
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

        <Card padding="p-5" className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-titulo-tarjeta text-texto">Transferencias por validar</h2>
            <AnimatePresence mode="wait">
              <motion.span key={porValidar.data?.total ?? 0} initial={{ scale: 0.6 }} animate={{ scale: 1 }} className="min-w-6 rounded-full bg-advertencia-fondo px-2 py-0.5 text-center text-chip text-advertencia">
                {porValidar.data?.total ?? 0}
              </motion.span>
            </AnimatePresence>
          </div>
          {porValidar.isPending ? (
            <Skeleton className="h-56 rounded-tarjeta" />
          ) : porValidar.isError ? (
            <EstadoError onReintentar={() => porValidar.refetch()} />
          ) : porValidar.data.datos.length === 0 ? (
            <p className="rounded-tarjeta bg-sutil px-4 py-8 text-center text-pequeno text-texto-2">No hay transferencias pendientes. Cuando un alumno o tú registren una, aparecerá aquí.</p>
          ) : (
            <div className="flex max-h-[calc(100vh-260px)] flex-col gap-3 overflow-y-auto">
              <AnimatePresence initial={false}>
                {porValidar.data.datos.map((p) => (
                  <TarjetaPorValidar key={p._id} pago={p} />
                ))}
              </AnimatePresence>
            </div>
          )}
        </Card>
      </div>
      <ModalRegistrarPago abierto={!!registrar} onCerrar={() => setRegistrar(null)} alumnoInicial={registrar?.alumno} />
    </Pagina>
  );
}
