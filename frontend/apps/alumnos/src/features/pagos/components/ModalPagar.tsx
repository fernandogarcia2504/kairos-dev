import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { loadStripe, type StripeCardNumberElementChangeEvent, type StripeElementStyle } from '@stripe/stripe-js';
import { CardCvcElement, CardExpiryElement, CardNumberElement, Elements, useElements, useStripe } from '@stripe/react-stripe-js';
import { ApiError, type Cargo } from '@kairos/api';
import { Alerta, Button, Input, Modal, Select, cn } from '@kairos/ui';
import { STRIPE_PK } from '@/shared/config';
import { useSesion } from '@/features/auth/hooks';
import { useExpediente } from '@/features/expediente/api';
import { useCheckout } from '../api';
import { partesCargo, pesos, saldoDe, venceCorto } from '../util';

const stripePromise = STRIPE_PK ? loadStripe(STRIPE_PK, { locale: 'es-419' }) : null;

const PAISES: [string, string][] = [
  ['MX', 'México'],
  ['US', 'Estados Unidos'],
  ['CA', 'Canadá'],
  ['ES', 'España'],
  ['CO', 'Colombia'],
  ['AR', 'Argentina'],
  ['CL', 'Chile'],
  ['PE', 'Perú'],
  ['GT', 'Guatemala'],
];

// Estilo interno de los campos de Stripe (viven en un iframe) para que se vean como nuestros inputs.
const ESTILO_STRIPE: StripeElementStyle = {
  base: { fontSize: '14px', color: '#1F2421', fontFamily: 'Geist, "Geist Variable", system-ui, sans-serif', '::placeholder': { color: '#5C625E' }, iconColor: '#5C625E' },
  invalid: { color: '#9A2F1C', iconColor: '#9A2F1C' },
};

type Props = { abierto: boolean; onCerrar: () => void; cargos: Cargo[]; preseleccion: string[] };

export function ModalPagar(props: Props) {
  return (
    <Elements stripe={stripePromise}>
      <Contenido {...props} />
    </Elements>
  );
}

function Etiqueta({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="text-[13px] leading-[1.4] font-semibold text-texto">
      {children}
    </label>
  );
}

/** Contenedor con la misma apariencia que <Input/> para los campos de Stripe. */
function CajaStripe({ enfocado, error, children, className }: { enfocado: boolean; error?: boolean; children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'flex h-11 w-full items-center gap-2 rounded-control border bg-superficie px-3.5 transition-[border-color,box-shadow] duration-150',
        error ? 'border-peligro' : enfocado ? 'border-marca shadow-[0_0_0_3px_rgb(21_154_114/0.15)]' : 'border-borde',
        className
      )}
    >
      {children}
    </div>
  );
}

function Marcas({ activa }: { activa?: string }) {
  const marcas: [string, string][] = [
    ['visa', 'VISA'],
    ['mastercard', 'MC'],
    ['amex', 'AMEX'],
  ];
  return (
    <div className="flex shrink-0 gap-1.5">
      {marcas.map(([k, t]) => (
        <span
          key={k}
          className={cn(
            'rounded-[5px] border border-borde px-1.5 py-0.5 text-[11px] leading-[1.3] font-semibold text-texto-2 transition-opacity',
            activa && activa !== 'unknown' && activa !== k && 'opacity-30',
            activa === k && 'border-marca text-marca-fuerte'
          )}
        >
          {t}
        </span>
      ))}
    </div>
  );
}

type Errores = Partial<Record<'cargos' | 'tarjeta' | 'vencimiento' | 'cvc' | 'email' | 'calle' | 'numero' | 'ciudad' | 'titular', string>>;

function Contenido({ abierto, onCerrar, cargos, preseleccion }: Props) {
  const stripe = useStripe();
  const elements = useElements();
  const sesion = useSesion();
  const expediente = useExpediente();
  const checkout = useCheckout();

  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  const [form, setForm] = useState({ email: '', calle: '', numero: '', pais: 'MX', ciudad: '', titular: '' });
  const [completo, setCompleto] = useState({ tarjeta: false, vencimiento: false, cvc: false });
  const [enfoque, setEnfoque] = useState<string | null>(null);
  const [marca, setMarca] = useState<string>();
  const [errores, setErrores] = useState<Errores>({});
  const [fase, setFase] = useState<'formulario' | 'procesando' | 'exito'>('formulario');
  const [errorPago, setErrorPago] = useState<string | null>(null);

  // Al abrir: preselecciona y llena con los datos del expediente
  useEffect(() => {
    if (!abierto) return;
    setSeleccion(new Set(preseleccion));
    setFase('formulario');
    setErrorPago(null);
    setErrores({});
    const e = expediente.data;
    setForm((f) => ({
      ...f,
      email: f.email || e?.medios_contacto?.email || '',
      calle: f.calle || e?.expediente?.domicilio?.calle || '',
      numero: f.numero || e?.expediente?.domicilio?.numero_exterior || '',
      ciudad: f.ciudad || e?.expediente?.domicilio?.ciudad || '',
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto, preseleccion.join(), expediente.data]);

  const total = useMemo(() => cargos.filter((c) => seleccion.has(c._id)).reduce((s, c) => s + saldoDe(c), 0), [cargos, seleccion]);
  const campo = (k: keyof typeof form) => ({
    value: form[k],
    onChange: (e: { target: { value: string } }) => {
      setForm((f) => ({ ...f, [k]: e.target.value }));
      setErrores((x) => ({ ...x, [k]: undefined }));
    },
  });

  const sinStripe = !stripePromise;
  const grupo = expediente.data?.academico?.grupo_actual_id?.nombre;
  const descripcion = [sesion.data?.nombre_completo, grupo?.replace(/^(\d)(\D)/, '$1 $2')].filter(Boolean).join(' · ');

  function validar() {
    const e: Errores = {};
    if (!seleccion.size) e.cargos = 'Elige al menos un concepto';
    if (!completo.tarjeta) e.tarjeta = 'Número de tarjeta incompleto';
    if (!completo.vencimiento) e.vencimiento = 'Fecha incompleta';
    if (!completo.cvc) e.cvc = 'CVC incompleto';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) e.email = 'Correo inválido';
    if (!form.calle.trim()) e.calle = 'Requerido';
    if (!form.numero.trim()) e.numero = 'Requerido';
    if (!form.ciudad.trim()) e.ciudad = 'Requerido';
    if (form.titular.trim().length < 3) e.titular = 'Escribe el nombre como aparece en la tarjeta';
    setErrores(e);
    return Object.keys(e).length === 0;
  }

  async function pagar() {
    setErrorPago(null);
    if (!stripe || !elements || !validar()) return;
    setFase('procesando');
    try {
      const { client_secret } = await checkout.mutateAsync([...seleccion]);
      const tarjeta = elements.getElement(CardNumberElement);
      if (!tarjeta) throw new Error('No se pudo leer la tarjeta');
      const r = await stripe.confirmCardPayment(client_secret, {
        payment_method: {
          card: tarjeta,
          billing_details: {
            name: form.titular.trim(),
            email: form.email.trim(),
            address: { line1: `${form.calle.trim()} ${form.numero.trim()}`, city: form.ciudad.trim(), country: form.pais },
          },
        },
        receipt_email: form.email.trim(),
      });
      if (r.error) throw new Error(r.error.message ?? 'El banco rechazó el pago');
      setFase('exito');
    } catch (e) {
      setFase('formulario');
      setErrorPago(e instanceof ApiError && e.status === 503 ? 'El pago en línea no está disponible por ahora. Usa transferencia o efectivo.' : (e as Error).message);
    }
  }

  const procesando = fase === 'procesando';
  const pendientes = cargos;

  return (
    <Modal
      abierto={abierto}
      onCerrar={procesando ? () => {} : onCerrar}
      titulo="Pagar en línea"
      descripcion={descripcion || undefined}
      ancho={520}
      separado
      pieClassName="flex-col items-stretch gap-4 bg-sutil px-6 pt-5 pb-6"
      pie={
        fase === 'exito' ? (
          <Button onClick={onCerrar} className="self-start">
            Listo
          </Button>
        ) : (
          <>
            <div className="flex items-baseline justify-between">
              <span className="text-cuerpo text-texto-2">Total · MXN</span>
              <motion.span key={total} initial={{ opacity: 0.4, y: -3 }} animate={{ opacity: 1, y: 0 }} className="text-[23px] leading-[1.2] font-bold text-texto">
                {pesos(total)}
              </motion.span>
            </div>
            <Button variante="primario" tamano="lg" className="self-start" cargando={procesando} disabled={sinStripe || !total || !stripe} onClick={pagar}>
              {procesando ? 'Procesando pago…' : `Pagar ${pesos(total)}`}
            </Button>
          </>
        )
      }
    >
      <AnimatePresence mode="wait" initial={false}>
        {fase === 'exito' ? (
          <motion.div key="ok" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center gap-3 py-8 text-center">
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.05 }} className="flex size-16 items-center justify-center rounded-full bg-exito-fondo">
              <svg width="30" height="30" viewBox="0 0 30 30" fill="none" aria-hidden>
                <motion.path d="M8 15.5l5 5 9-11" stroke="#155F45" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.25, duration: 0.4 }} />
              </svg>
            </motion.div>
            <p className="text-titulo-tarjeta text-texto">¡Pago recibido!</p>
            <p className="max-w-80 text-cuerpo text-texto-2">
              Pagaste {pesos(total)}. En unos momentos verás el concepto como pagado y te enviaremos el comprobante a {form.email}.
            </p>
          </motion.div>
        ) : (
          <motion.fieldset key="form" disabled={procesando} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col gap-4">
            {sinStripe && <Alerta tipo="advertencia">El pago con tarjeta aún no está configurado en este portal. Mientras tanto, paga por transferencia o en caja.</Alerta>}
            <AnimatePresence>
              {errorPago && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                  <Alerta tipo="peligro">{errorPago}</Alerta>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex flex-col gap-2">
              <Etiqueta>¿Qué vas a pagar?</Etiqueta>
              {pendientes.length === 0 && <p className="text-pequeno text-texto-2">No tienes conceptos por pagar.</p>}
              {pendientes.map((c) => {
                const sel = seleccion.has(c._id);
                const { titulo } = partesCargo(c);
                return (
                  <motion.label
                    key={c._id}
                    whileTap={{ scale: 0.99 }}
                    className={cn(
                      'flex cursor-pointer items-center gap-3 rounded-[12px] border px-4 py-3.5 transition-colors',
                      sel ? 'border-marca bg-exito-fondo/40' : 'border-borde bg-superficie hover:bg-sutil'
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={sel}
                      onChange={() => {
                        setSeleccion((s) => {
                          const n = new Set(s);
                          if (n.has(c._id)) n.delete(c._id);
                          else n.add(c._id);
                          return n;
                        });
                        setErrores((x) => ({ ...x, cargos: undefined }));
                      }}
                      className="size-[18px] shrink-0 accent-marca-fuerte"
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-cuerpo-fuerte text-texto">{titulo}</span>
                      <span className={cn('text-pequeno', c.estado === 'vencido' ? 'text-peligro' : 'text-texto-2')}>
                        {c.estado === 'vencido' ? 'Venció' : 'Vence'} {venceCorto(c.fecha_vencimiento)}
                      </span>
                    </div>
                    <span className="text-cuerpo-fuerte text-texto">{pesos(saldoDe(c))}</span>
                  </motion.label>
                );
              })}
              {errores.cargos && <p className="text-etiqueta text-peligro">{errores.cargos}</p>}
            </div>

            <div className="flex flex-col gap-3.5 rounded-tarjeta border border-borde bg-sutil p-4">
              <div className="flex flex-col gap-2">
                <Etiqueta>Número de tarjeta</Etiqueta>
                <CajaStripe enfocado={enfoque === 'tarjeta'} error={!!errores.tarjeta}>
                  <div className="min-w-0 flex-1">
                    {sinStripe ? (
                      <span className="text-cuerpo text-texto-2">1234 1234 1234 1234</span>
                    ) : (
                      <CardNumberElement
                        options={{ style: ESTILO_STRIPE, placeholder: '1234 1234 1234 1234', showIcon: false }}
                        onFocus={() => setEnfoque('tarjeta')}
                        onBlur={() => setEnfoque(null)}
                        onChange={(e: StripeCardNumberElementChangeEvent) => {
                          setMarca(e.brand);
                          setCompleto((c) => ({ ...c, tarjeta: e.complete }));
                          setErrores((x) => ({ ...x, tarjeta: e.error?.message }));
                        }}
                      />
                    )}
                  </div>
                  <Marcas activa={marca} />
                </CajaStripe>
                {errores.tarjeta && <p className="text-etiqueta text-peligro">{errores.tarjeta}</p>}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-2">
                  <Etiqueta>Vencimiento</Etiqueta>
                  <CajaStripe enfocado={enfoque === 'venc'} error={!!errores.vencimiento}>
                    <div className="flex-1">
                      {sinStripe ? (
                        <span className="text-cuerpo text-texto-2">MM / AA</span>
                      ) : (
                        <CardExpiryElement
                          options={{ style: ESTILO_STRIPE, placeholder: 'MM / AA' }}
                          onFocus={() => setEnfoque('venc')}
                          onBlur={() => setEnfoque(null)}
                          onChange={(e) => {
                            setCompleto((c) => ({ ...c, vencimiento: e.complete }));
                            setErrores((x) => ({ ...x, vencimiento: e.error?.message }));
                          }}
                        />
                      )}
                    </div>
                  </CajaStripe>
                  {errores.vencimiento && <p className="text-etiqueta text-peligro">{errores.vencimiento}</p>}
                </div>
                <div className="flex flex-col gap-2">
                  <Etiqueta>CVC</Etiqueta>
                  <CajaStripe enfocado={enfoque === 'cvc'} error={!!errores.cvc}>
                    <div className="flex-1">
                      {sinStripe ? (
                        <span className="text-cuerpo text-texto-2">3 o 4 dígitos</span>
                      ) : (
                        <CardCvcElement
                          options={{ style: ESTILO_STRIPE, placeholder: '3 o 4 dígitos' }}
                          onFocus={() => setEnfoque('cvc')}
                          onBlur={() => setEnfoque(null)}
                          onChange={(e) => {
                            setCompleto((c) => ({ ...c, cvc: e.complete }));
                            setErrores((x) => ({ ...x, cvc: e.error?.message }));
                          }}
                        />
                      )}
                    </div>
                  </CajaStripe>
                  {errores.cvc && <p className="text-etiqueta text-peligro">{errores.cvc}</p>}
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <Etiqueta htmlFor="pago-email">Correo electrónico</Etiqueta>
                <Input id="pago-email" type="email" autoComplete="email" placeholder="ejemplo@ejemplo.com" error={!!errores.email} {...campo('email')} />
                {errores.email && <p className="text-etiqueta text-peligro">{errores.email}</p>}
              </div>
              <div className="flex flex-col gap-2">
                <Etiqueta>Dirección de facturación</Etiqueta>
                <div className="grid grid-cols-2 gap-3">
                  <Input aria-label="Calle" placeholder="Calle" autoComplete="address-line1" error={!!errores.calle} {...campo('calle')} />
                  <Input aria-label="Número" placeholder="Número" error={!!errores.numero} {...campo('numero')} />
                  <Select aria-label="País" {...campo('pais')}>
                    {PAISES.map(([k, n]) => (
                      <option key={k} value={k}>
                        {n}
                      </option>
                    ))}
                  </Select>
                  <Input aria-label="Ciudad" placeholder="Ciudad" autoComplete="address-level2" error={!!errores.ciudad} {...campo('ciudad')} />
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Etiqueta htmlFor="pago-titular">Nombre del titular</Etiqueta>
              <Input id="pago-titular" autoComplete="cc-name" placeholder="Como aparece en la tarjeta" error={!!errores.titular} {...campo('titular')} />
              {errores.titular && <p className="text-etiqueta text-peligro">{errores.titular}</p>}
            </div>
          </motion.fieldset>
        )}
      </AnimatePresence>
    </Modal>
  );
}
