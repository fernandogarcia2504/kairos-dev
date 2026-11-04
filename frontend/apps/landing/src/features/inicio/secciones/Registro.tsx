import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { ApiError } from '@kairos/api';
import { Alerta, Button, Campo, Input, Select, avisar } from '@kairos/ui';
import { api } from '@/shared/api';
import { ESCUELA } from '@/shared/config';

const esquema = z.object({
  nombre_completo: z
    .string()
    .trim()
    .min(5, 'Escribe tu nombre y apellidos')
    .max(150)
    .refine((n) => n.split(/\s+/).length >= 2, 'Escribe tu nombre y al menos un apellido'),
  telefono: z
    .string()
    .trim()
    .transform((t) => t.replace(/[\s()-]/g, ''))
    .refine((t) => /^\+?\d{10,13}$/.test(t), 'Escribe tu WhatsApp a 10 dígitos'),
  email: z.union([z.literal(''), z.string().trim().email('Correo inválido')]),
  nivel_solicitado: z.coerce.number().int().min(1).max(6),
  acepto: z.literal(true, { errorMap: () => ({ message: 'Necesitamos tu autorización para contactarte' }) }),
});
type Entrada = z.input<typeof esquema>;
type Salida = z.output<typeof esquema>;

export function Registro() {
  const [folio, setFolio] = useState<string | null>(null);
  const registrar = useMutation({
    mutationFn: ({ acepto: _a, email, ...d }: Salida) => api.post<{ folio: string }>('/publico/aspirantes', { ...d, ...(email ? { email } : {}) }),
  });
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<Entrada, unknown, Salida>({ resolver: zodResolver(esquema), defaultValues: { nombre_completo: '', telefono: '', email: '', nivel_solicitado: 1 } });

  const enviar = handleSubmit(async (d) => {
    try {
      const r = await registrar.mutateAsync(d);
      setFolio(r.folio);
      reset();
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.status === 429) return avisar.error('Demasiados intentos', 'Espera unos minutos y vuelve a intentarlo.');
        let marcados = 0;
        for (const k of ['telefono', 'email', 'nombre_completo'] as const) {
          const m = e.campo(k);
          if (m) (setError(k, { message: m }), marcados++);
        }
        if (!marcados) avisar.error('No pudimos registrarte', e.message);
        return;
      }
      avisar.error('Sin conexión', 'Revisa tu internet e inténtalo de nuevo.');
    }
  });

  return (
    <section id="registro" className="scroll-mt-20 py-20 sm:py-28">
      <div className="mx-auto grid max-w-[1200px] gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_520px] lg:items-start">
        <div className="flex flex-col gap-5 lg:sticky lg:top-28">
          <p className="text-cuerpo-fuerte text-marca-fuerte">Pre-registro</p>
          <h2 className="text-[32px] leading-[1.2] font-semibold text-texto sm:text-[40px]">
            Empieza tu <span className="text-marca">proceso.</span>
          </h2>
          <p className="max-w-[460px] text-[16px] leading-[1.55] text-texto-2">
            Te toma un minuto. Con tu folio, Control Escolar te contactará por WhatsApp para darte acceso al portal y continuar tu inscripción.
          </p>
          <ul className="flex flex-col gap-3 pt-2">
            {['Sin costo y sin compromiso', 'Respuesta por WhatsApp en horario de oficina', 'Ten a la mano tu acta de nacimiento y CURP'].map((t) => (
              <li key={t} className="flex items-center gap-3 text-cuerpo text-texto">
                <span className="flex size-5 items-center justify-center rounded-full bg-exito-fondo">
                  <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden>
                    <path d="M2.5 6.3l2.2 2.2L9.5 3.7" stroke="#155F45" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                {t}
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-[18px] border border-borde bg-superficie p-6 shadow-tarjeta sm:p-8">
          <AnimatePresence mode="wait" initial={false}>
            {folio ? (
              <motion.div key="ok" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center gap-4 py-6 text-center">
                <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 15 }} className="flex size-16 items-center justify-center rounded-full bg-exito-fondo">
                  <svg width="30" height="30" viewBox="0 0 30 30" fill="none" aria-hidden>
                    <motion.path d="M8 15.5l5 5 9-11" stroke="#155F45" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.2, duration: 0.4 }} />
                  </svg>
                </motion.div>
                <h3 className="text-titulo-tarjeta text-texto">¡Listo, ya estás registrado!</h3>
                <div className="rounded-control border border-borde bg-sutil px-5 py-3">
                  <p className="text-etiqueta text-texto-2">Tu folio de registro</p>
                  <p className="text-[22px] leading-[1.3] font-semibold tracking-[0.06em] text-texto">{folio}</p>
                </div>
                <p className="max-w-[360px] text-cuerpo text-texto-2">Guárdalo. Control Escolar te escribirá por WhatsApp con tu usuario y contraseña para entrar al portal.</p>
                <Button variante="secundario" onClick={() => setFolio(null)}>
                  Registrar a otra persona
                </Button>
              </motion.div>
            ) : (
              <motion.form key="form" onSubmit={enviar} noValidate initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col gap-5">
                <Campo etiqueta="Nombre completo" error={errors.nombre_completo?.message}>
                  {(id) => <Input id={id} autoComplete="name" placeholder="Nombre(s) y apellidos" error={!!errors.nombre_completo} {...register('nombre_completo')} />}
                </Campo>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Campo etiqueta="WhatsApp" ayuda="A 10 dígitos" error={errors.telefono?.message}>
                    {(id) => <Input id={id} type="tel" inputMode="tel" autoComplete="tel" placeholder="55 1234 5678" error={!!errors.telefono} {...register('telefono')} />}
                  </Campo>
                  <Campo etiqueta="Correo electrónico" opcional error={errors.email?.message}>
                    {(id) => <Input id={id} type="email" inputMode="email" autoComplete="email" placeholder="tucorreo@ejemplo.com" error={!!errors.email} {...register('email')} />}
                  </Campo>
                </div>
                <Campo etiqueta="¿A qué cuatrimestre quieres entrar?" ayuda="Si ya cursaste parte de la prepa en otra escuela, elige el que sigue.">
                  {(id) => (
                    <Select id={id} {...register('nivel_solicitado')}>
                      <option value={1}>1.er cuatrimestre · nuevo ingreso</option>
                      {[2, 3, 4, 5, 6].map((n) => (
                        <option key={n} value={n}>
                          {n}.º cuatrimestre · revalidación
                        </option>
                      ))}
                    </Select>
                  )}
                </Campo>
                <label className="flex cursor-pointer items-start gap-3">
                  <input type="checkbox" className="mt-0.5 size-[18px] shrink-0 accent-marca-fuerte" {...register('acepto')} />
                  <span className="text-pequeno text-texto-2">
                    Acepto que {ESCUELA.nombre} me contacte por WhatsApp y correo, y he leído el{' '}
                    <a href="/aviso-de-privacidad" target="_blank" className="text-marca-fuerte underline underline-offset-2">
                      Aviso de privacidad
                    </a>
                    .
                  </span>
                </label>
                {errors.acepto && <Alerta tipo="peligro">{errors.acepto.message}</Alerta>}
                <Button type="submit" tamano="lg" cargando={registrar.isPending} className="w-full">
                  Obtener mi folio
                </Button>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
