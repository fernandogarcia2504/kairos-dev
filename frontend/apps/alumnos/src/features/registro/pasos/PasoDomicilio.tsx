import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, Input } from '@kairos/ui';
import { useGuardarDatos } from '../api';
import { usePaso, errorAlGuardar } from '../contexto';
import { Acciones, CampoR, Fila, Progreso, Seccion, TituloPaso } from '../components/Formulario';

const req = (m: string) => z.string().trim().min(1, m);
const esquema = z.object({
  codigo_postal: z.string().trim().regex(/^\d{5}$/, '5 dígitos'),
  ciudad: req('Escribe tu ciudad'),
  municipio: req('Escribe tu municipio o alcaldía'),
  colonia: req('Escribe tu colonia'),
  calle: req('Escribe tu calle'),
  numero_exterior: req('Requerido').max(20),
  numero_interior: z.string().trim().max(20),
  email: z.string().trim().email('Correo inválido'),
  telefono: z
    .string()
    .trim()
    .transform((t) => t.replace(/[\s-]/g, ''))
    .refine((t) => /^\+?\d{10,13}$/.test(t), 'Escribe 10 dígitos'),
});
type Datos = z.input<typeof esquema>;

export default function PasoDomicilio() {
  const { solicitud, numero, siguiente, anterior } = usePaso('domicilio');
  const guardar = useGuardarDatos();
  const d = solicitud.expediente?.domicilio ?? {};
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Datos, unknown, z.output<typeof esquema>>({
    resolver: zodResolver(esquema),
    defaultValues: {
      codigo_postal: d.codigo_postal ?? '',
      ciudad: d.ciudad ?? '',
      municipio: d.municipio ?? '',
      colonia: d.colonia ?? '',
      calle: d.calle ?? '',
      numero_exterior: d.numero_exterior ?? '',
      numero_interior: d.numero_interior ?? '',
      email: solicitud.medios_contacto?.email ?? '',
      telefono: solicitud.medios_contacto?.telefono ?? '',
    },
  });

  const enviar = handleSubmit(async ({ email, telefono, numero_interior, ...dom }) => {
    try {
      await guardar.mutateAsync({
        expediente: { ...solicitud.expediente, domicilio: { ...dom, ...(numero_interior ? { numero_interior } : {}) } },
        medios_contacto: { email, telefono },
      });
      siguiente();
    } catch (e) {
      errorAlGuardar(e);
    }
  });

  const campo = (k: keyof Datos, etiqueta: string, extra: { ayuda?: string; opcional?: boolean; auto?: string; inputMode?: 'numeric' | 'email' | 'tel'; className?: string } = {}) => (
    <CampoR etiqueta={etiqueta} htmlFor={k} ayuda={extra.ayuda} opcional={extra.opcional} error={errors[k]?.message} className={extra.className}>
      <Input id={k} autoComplete={extra.auto} inputMode={extra.inputMode} error={!!errors[k]} {...register(k)} />
    </CampoR>
  );

  return (
    <form onSubmit={enviar} noValidate className="flex w-full flex-col gap-7">
      <Progreso paso={numero} />
      <TituloPaso titulo="Domicilio y contacto" />
      <Seccion titulo="Domicilio actual">
        <Fila>
          {campo('codigo_postal', 'Código postal', { ayuda: '5 dígitos', auto: 'postal-code', inputMode: 'numeric', className: 'max-w-[136px]' })}
          {campo('ciudad', 'Ciudad', { auto: 'address-level2' })}
          {campo('municipio', 'Municipio o alcaldía')}
        </Fila>
        <Fila>
          {campo('colonia', 'Colonia', { auto: 'address-level3' })}
          {campo('calle', 'Calle', { auto: 'address-line1' })}
        </Fila>
        <Fila>
          {campo('numero_exterior', 'Número exterior', { className: 'max-w-[136px]' })}
          {campo('numero_interior', 'Número interior', { opcional: true, className: 'max-w-[260px]' })}
        </Fila>
      </Seccion>
      <Seccion titulo="Contacto del aspirante" descripcion="Aquí te avisaremos sobre el estatus de tus documentos.">
        <Fila>
          {campo('email', 'Correo electrónico', { ayuda: 'Aquí recibirás avisos de Control Escolar', auto: 'email', inputMode: 'email' })}
          {campo('telefono', 'Celular', { ayuda: 'El número de teléfono tiene que contar con WhatsApp', auto: 'tel', inputMode: 'tel' })}
        </Fila>
      </Seccion>
      <Acciones>
        <Button variante="secundario" onClick={anterior}>
          Regresar
        </Button>
        <Button type="submit" cargando={guardar.isPending}>
          Continuar a contacto de emergencia →
        </Button>
      </Acciones>
    </form>
  );
}
