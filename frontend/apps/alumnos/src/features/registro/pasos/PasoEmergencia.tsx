import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AnimatePresence, motion } from 'motion/react';
import { Button, Input, SelectorOpciones } from '@kairos/ui';
import { useGuardarDatos } from '../api';
import { usePaso, errorAlGuardar } from '../contexto';
import { Acciones, CampoR, Fila, Progreso, Seccion, TituloPaso } from '../components/Formulario';

const PARENTESCOS = ['Madre', 'Padre', 'Tutor legal'] as const;
const esquema = z
  .object({
    nombre_completo: z.string().trim().min(5, 'Escribe nombre y apellidos'),
    tipo: z.enum([...PARENTESCOS, 'Otro']),
    otro: z.string().trim(),
    celular: z
      .string()
      .trim()
      .transform((t) => t.replace(/[\s-]/g, ''))
      .refine((t) => /^\+?\d{10,13}$/.test(t), 'Escribe 10 dígitos'),
  })
  .refine((d) => d.tipo !== 'Otro' || d.otro.length >= 3, { path: ['otro'], message: 'Indica el parentesco' });
type Datos = z.input<typeof esquema>;

export default function PasoEmergencia() {
  const { solicitud, numero, siguiente, anterior } = usePaso('emergencia');
  const guardar = useGuardarDatos();
  const c = solicitud.contacto_emergencia ?? {};
  const conocido = PARENTESCOS.find((p) => p === c.parentesco);
  const {
    register,
    control,
    watch,
    handleSubmit,
    formState: { errors },
  } = useForm<Datos, unknown, z.output<typeof esquema>>({
    resolver: zodResolver(esquema),
    defaultValues: {
      nombre_completo: c.nombre_completo ?? '',
      tipo: conocido ?? (c.parentesco ? 'Otro' : 'Madre'),
      otro: conocido ? '' : (c.parentesco ?? ''),
      celular: c.celular ?? '',
    },
  });
  const otro = watch('tipo') === 'Otro';

  const enviar = handleSubmit(async (d) => {
    try {
      await guardar.mutateAsync({ contacto_emergencia: { nombre_completo: d.nombre_completo, parentesco: d.tipo === 'Otro' ? d.otro : d.tipo, celular: d.celular } });
      siguiente();
    } catch (e) {
      errorAlGuardar(e);
    }
  });

  return (
    <form onSubmit={enviar} noValidate className="flex w-full flex-col gap-7">
      <Progreso paso={numero} />
      <TituloPaso titulo="Contacto de emergencia" descripcion="La persona a la que llamaremos si no podemos localizarte. Debe ser mayor de edad." />
      <Seccion titulo="Contacto de emergencia">
        <CampoR etiqueta="Parentesco">
          <Controller
            control={control}
            name="tipo"
            render={({ field }) => (
              <SelectorOpciones valor={field.value} onCambio={field.onChange} opciones={[...PARENTESCOS, 'Otro'].map((p) => ({ valor: p as Datos['tipo'], texto: p }))} />
            )}
          />
        </CampoR>
        <AnimatePresence initial={false}>
          {otro && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="w-full overflow-hidden">
              <CampoR etiqueta="¿Qué parentesco tiene contigo?" htmlFor="otro" error={errors.otro?.message} className="max-w-[420px]">
                <Input id="otro" placeholder="Ej. Abuela, tío, hermana" error={!!errors.otro} {...register('otro')} />
              </CampoR>
            </motion.div>
          )}
        </AnimatePresence>
        <Fila>
          <CampoR etiqueta="Nombre completo" htmlFor="nombre_completo" error={errors.nombre_completo?.message} className="flex-[2]">
            <Input id="nombre_completo" error={!!errors.nombre_completo} {...register('nombre_completo')} />
          </CampoR>
          <CampoR etiqueta="Celular" htmlFor="celular" error={errors.celular?.message}>
            <Input id="celular" inputMode="tel" autoComplete="off" error={!!errors.celular} {...register('celular')} />
          </CampoR>
        </Fila>
      </Seccion>
      <Acciones>
        <Button variante="secundario" onClick={anterior}>
          Regresar
        </Button>
        <Button type="submit" cargando={guardar.isPending}>
          Continuar a documentos →
        </Button>
      </Acciones>
    </form>
  );
}
