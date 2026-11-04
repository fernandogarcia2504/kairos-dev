import { useEffect, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { ApiError } from '@kairos/api';
import { Alerta, Button, Input, Modal, Select, SelectorOpciones, avisar } from '@kairos/ui';
import { useActualizarAlumno, type Ficha } from '../api';

type Seccion = 'personales' | 'contacto';

/** Edición del expediente por Control Escolar. Todo cambio queda en la bitácora con su motivo. */
export function ModalEditarExpediente({ abierto, onCerrar, seccion, alumno }: { abierto: boolean; onCerrar: () => void; seccion: Seccion; alumno: Ficha['alumno'] }) {
  const actualizar = useActualizarAlumno(alumno._id);
  const [f, setF] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!abierto) return;
    setError(null);
    const e = alumno.expediente ?? {};
    const d = e.domicilio ?? {};
    setF({
      nombre_completo: alumno.nombre_completo,
      fecha_nacimiento: e.fecha_nacimiento?.slice(0, 10) ?? '',
      sexo: e.sexo ?? '',
      lugar_nacimiento: e.lugar_nacimiento ?? '',
      calle: d.calle ?? '',
      numero_exterior: d.numero_exterior ?? '',
      numero_interior: d.numero_interior ?? '',
      colonia: d.colonia ?? '',
      municipio: d.municipio ?? '',
      ciudad: d.ciudad ?? '',
      codigo_postal: d.codigo_postal ?? '',
      telefono: alumno.medios_contacto?.telefono ?? '',
      email: alumno.medios_contacto?.email ?? '',
      ce_nombre: alumno.contacto_emergencia?.nombre_completo ?? '',
      ce_parentesco: alumno.contacto_emergencia?.parentesco ?? '',
      ce_celular: alumno.contacto_emergencia?.celular ?? '',
      motivo: '',
    });
  }, [abierto, alumno]);

  const campo = (k: string, etiqueta: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="flex flex-col gap-1.5">
      <span className="text-[12px] font-semibold text-texto">{etiqueta}</span>
      <Input value={f[k] ?? ''} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))} {...props} />
    </label>
  );

  async function guardar() {
    setError(null);
    if ((f.motivo ?? '').trim().length < 3) return setError('Escribe el motivo del cambio; queda en el historial del alumno.');
    if (f.codigo_postal && !/^\d{5}$/.test(f.codigo_postal)) return setError('El código postal debe tener 5 dígitos.');
    const datos =
      seccion === 'personales'
        ? {
            nombre_completo: f.nombre_completo.trim(),
            expediente: {
              fecha_nacimiento: f.fecha_nacimiento ? `${f.fecha_nacimiento}T12:00:00.000Z` : undefined,
              sexo: (f.sexo || undefined) as 'hombre' | 'mujer' | undefined,
              lugar_nacimiento: f.lugar_nacimiento.trim() || undefined,
              domicilio: {
                calle: f.calle.trim() || undefined,
                numero_exterior: f.numero_exterior.trim() || undefined,
                numero_interior: f.numero_interior.trim() || undefined,
                colonia: f.colonia.trim() || undefined,
                municipio: f.municipio.trim() || undefined,
                ciudad: f.ciudad.trim() || undefined,
                codigo_postal: f.codigo_postal.trim() || undefined,
              },
            },
          }
        : {
            medios_contacto: { telefono: f.telefono.trim() || undefined, email: f.email.trim() || undefined },
            contacto_emergencia: { nombre_completo: f.ce_nombre.trim() || undefined, parentesco: f.ce_parentesco.trim() || undefined, celular: f.ce_celular.trim() || undefined },
          };
    try {
      await actualizar.mutateAsync({ ...datos, motivo: f.motivo.trim() });
      avisar.exito('Expediente actualizado', 'El cambio quedó registrado en la bitácora.');
      onCerrar();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'No se pudo guardar.');
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={seccion === 'personales' ? 'Editar datos personales' : 'Editar medios de contacto'}
      descripcion="Los cambios quedan registrados en el historial del alumno."
      ancho={640}
      separado
      pie={
        <>
          <Button variante="secundario" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button cargando={actualizar.isPending} onClick={guardar}>
            Guardar cambios
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <AnimatePresence>{error && <Alerta tipo="peligro">{error}</Alerta>}</AnimatePresence>
        {seccion === 'personales' ? (
          <>
            {campo('nombre_completo', 'Nombre completo')}
            <div className="grid grid-cols-3 gap-3">
              {campo('fecha_nacimiento', 'Fecha de nacimiento', { type: 'date' })}
              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] font-semibold text-texto">Sexo</span>
                <SelectorOpciones valor={(f.sexo || null) as 'hombre' | 'mujer' | null} onCambio={(v) => setF((x) => ({ ...x, sexo: v }))} opciones={[{ valor: 'hombre', texto: 'Hombre' }, { valor: 'mujer', texto: 'Mujer' }]} />
              </label>
              {campo('lugar_nacimiento', 'Lugar de nacimiento')}
            </div>
            <div className="grid grid-cols-[1fr_110px_110px] gap-3">
              {campo('calle', 'Calle')}
              {campo('numero_exterior', 'Núm. ext.')}
              {campo('numero_interior', 'Núm. int.')}
            </div>
            <div className="grid grid-cols-[1fr_1fr_1fr_110px] gap-3">
              {campo('colonia', 'Colonia')}
              {campo('municipio', 'Municipio')}
              {campo('ciudad', 'Ciudad')}
              {campo('codigo_postal', 'C. P.', { inputMode: 'numeric', maxLength: 5 })}
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              {campo('telefono', 'Teléfono del alumno', { inputMode: 'tel' })}
              {campo('email', 'Correo electrónico', { type: 'email' })}
            </div>
            <p className="pt-1 text-cuerpo-fuerte text-texto">Contacto de emergencia</p>
            <div className="grid grid-cols-[1.4fr_1fr_1fr] gap-3">
              {campo('ce_nombre', 'Nombre completo')}
              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] font-semibold text-texto">Parentesco</span>
                <Select value={['Madre', 'Padre', 'Tutor legal'].includes(f.ce_parentesco) || !f.ce_parentesco ? f.ce_parentesco : 'otro'} onChange={(e) => setF((x) => ({ ...x, ce_parentesco: e.target.value === 'otro' ? '' : e.target.value }))}>
                  <option value="">Elige…</option>
                  <option>Madre</option>
                  <option>Padre</option>
                  <option>Tutor legal</option>
                  <option value="otro">{['Madre', 'Padre', 'Tutor legal', ''].includes(f.ce_parentesco) ? 'Otro' : f.ce_parentesco}</option>
                </Select>
              </label>
              {campo('ce_celular', 'Celular', { inputMode: 'tel' })}
            </div>
          </>
        )}
        {campo('motivo', 'Motivo del cambio', { placeholder: 'Ej. Corrección solicitada por el tutor con acta de nacimiento' })}
      </div>
    </Modal>
  );
}
