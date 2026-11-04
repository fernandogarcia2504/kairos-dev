import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, Input, Select, SelectorOpciones } from '@kairos/ui';
import { useGuardarDatos } from '../api';
import { usePaso, errorAlGuardar } from '../contexto';
import { Acciones, CampoR, Fila, Progreso, Seccion, TituloPaso } from '../components/Formulario';
import { ENTIDADES, dividirLugar, dividirNombre } from '../pasos';

const hoy = new Date();
const esquema = z
  .object({
    primer: z.string().trim().min(2, 'Escribe tu primer apellido'),
    segundo: z.string().trim(),
    nombres: z.string().trim().min(2, 'Escribe tu nombre'),
    fecha: z
      .string()
      .min(1, 'Elige tu fecha de nacimiento')
      .refine((f) => {
        const edad = (hoy.getTime() - new Date(f).getTime()) / (365.25 * 864e5);
        return edad >= 11 && edad <= 90;
      }, 'Revisa la fecha'),
    sexo: z.enum(['hombre', 'mujer'], { required_error: 'Elige una opción', invalid_type_error: 'Elige una opción' }),
    nacionalidad: z.enum(['mexicana', 'extranjera']),
    lugar: z.string().trim().min(2, 'Indica dónde naciste'),
  })
  .strict();
type Datos = z.infer<typeof esquema>;

export default function PasoDatos() {
  const { solicitud, numero, siguiente } = usePaso('datos');
  const guardar = useGuardarDatos();
  const n = dividirNombre(solicitud.nombre_completo);
  const l = dividirLugar(solicitud.expediente?.lugar_nacimiento);
  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<Datos>({
    resolver: zodResolver(esquema),
    defaultValues: {
      ...n,
      fecha: solicitud.expediente?.fecha_nacimiento?.slice(0, 10) ?? '',
      sexo: solicitud.expediente?.sexo,
      nacionalidad: l.nacionalidad,
      lugar: l.lugar,
    },
  });
  const extranjera = watch('nacionalidad') === 'extranjera';

  const enviar = handleSubmit(async (d) => {
    try {
      await guardar.mutateAsync({
        nombre_completo: [d.nombres, d.primer, d.segundo].filter(Boolean).join(' '),
        expediente: {
          ...solicitud.expediente,
          fecha_nacimiento: `${d.fecha}T12:00:00.000Z`,
          sexo: d.sexo,
          lugar_nacimiento: d.nacionalidad === 'mexicana' ? `${d.lugar}, México` : d.lugar,
        },
      });
      siguiente();
    } catch (e) {
      errorAlGuardar(e);
    }
  });

  return (
    <form onSubmit={enviar} noValidate className="flex w-full flex-col gap-7">
      <Progreso paso={numero} />
      <TituloPaso titulo="Datos del aspirante" descripcion="Escríbelos exactamente como aparecen en tu acta de nacimiento, ya que estos datos serán comparados." />
      <Seccion>
        <Fila>
          <CampoR etiqueta="Primer apellido" htmlFor="primer" error={errors.primer?.message}>
            <Input id="primer" autoComplete="family-name" error={!!errors.primer} {...register('primer')} />
          </CampoR>
          <CampoR etiqueta="Segundo apellido" htmlFor="segundo" error={errors.segundo?.message}>
            <Input id="segundo" error={!!errors.segundo} {...register('segundo')} />
          </CampoR>
          <CampoR etiqueta="Nombre(s)" htmlFor="nombres" error={errors.nombres?.message}>
            <Input id="nombres" autoComplete="given-name" error={!!errors.nombres} {...register('nombres')} />
          </CampoR>
        </Fila>
        <Fila>
          <CampoR etiqueta="Fecha de nacimiento" htmlFor="fecha" error={errors.fecha?.message}>
            <Input id="fecha" type="date" max={hoy.toISOString().slice(0, 10)} error={!!errors.fecha} {...register('fecha')} />
          </CampoR>
          <CampoR etiqueta="Sexo" error={errors.sexo?.message}>
            <Controller
              control={control}
              name="sexo"
              render={({ field }) => (
                <SelectorOpciones
                  valor={field.value}
                  onCambio={field.onChange}
                  error={!!errors.sexo}
                  opciones={[
                    { valor: 'hombre', texto: 'Hombre' },
                    { valor: 'mujer', texto: 'Mujer' },
                  ]}
                />
              )}
            />
          </CampoR>
          <CampoR etiqueta={extranjera ? 'País de nacimiento' : 'Entidad de nacimiento'} htmlFor="lugar" error={errors.lugar?.message}>
            {extranjera ? (
              <Input id="lugar" placeholder="Ej. Guatemala" error={!!errors.lugar} {...register('lugar')} />
            ) : (
              <Select id="lugar" error={!!errors.lugar} {...register('lugar')}>
                <option value="">Elige…</option>
                {ENTIDADES.map((e) => (
                  <option key={e}>{e}</option>
                ))}
              </Select>
            )}
          </CampoR>
          <CampoR etiqueta="Nacionalidad" htmlFor="nacionalidad">
            <Select
              id="nacionalidad"
              {...register('nacionalidad', {
                onChange: () => setValue('lugar', ''),
              })}
            >
              <option value="mexicana">Mexicana</option>
              <option value="extranjera">Otra</option>
            </Select>
          </CampoR>
        </Fila>
      </Seccion>
      <Acciones>
        <Button type="submit" cargando={guardar.isPending}>
          Continuar a domicilio y contacto →
        </Button>
      </Acciones>
    </form>
  );
}
