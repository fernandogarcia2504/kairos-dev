import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Alerta, Button, Card, Chip, aparecer, cn } from '@kairos/ui';
import { useEnviarSolicitud } from '../api';
import { usePaso, errorAlGuardar } from '../contexto';
import { Acciones, Progreso, TituloPaso } from '../components/Formulario';
import { estadoDocumento } from '../components/TarjetaDocumento';
import { DOCUMENTO, enviada, type RutaPaso } from '../pasos';
import { ESCUELA } from '@/shared/config';

const fechaNum = (f?: string) => {
  if (!f) return '—';
  const [a, m, d] = f.slice(0, 10).split('-');
  return `${d} / ${m} / ${a}`;
};

function Resumen({ titulo, editar, completo, children }: { titulo: string; editar: RutaPaso; completo: boolean; children: ReactNode }) {
  return (
    <Card variants={aparecer} padding="p-5" className="flex flex-col self-start">
      <div className="flex items-center gap-2.5 border-b border-borde pb-3">
        <span className={cn('flex size-[22px] items-center justify-center rounded-full', completo ? 'bg-exito-fondo' : 'bg-advertencia-fondo')}>
          {completo ? (
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
              <path d="M2.5 6.3l2.2 2.2L9.5 3.7" stroke="#155F45" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <span className="text-[12px] font-bold text-advertencia">!</span>
          )}
        </span>
        <h2 className="flex-1 text-subtitulo text-texto">{titulo}</h2>
        <Link to={`/registro/${editar}`} className="text-cuerpo-fuerte text-marca-fuerte underline underline-offset-2 hover:text-marca">
          Editar
        </Link>
      </div>
      {children}
    </Card>
  );
}

function Fila({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-borde py-3 last:border-0 last:pb-0">
      <span className="shrink-0 text-pequeno text-texto-2">{etiqueta}</span>
      <span className="min-w-0 truncate text-right text-pequeno text-texto">{children || <span className="text-peligro">Falta</span>}</span>
    </div>
  );
}

function Casilla({ marcada, onCambio, children }: { marcada: boolean; onCambio: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" checked={marcada} onChange={(e) => onCambio(e.target.checked)} className="mt-0.5 size-[18px] shrink-0 accent-marca-fuerte" />
      <span className="text-cuerpo text-texto">{children}</span>
    </label>
  );
}

export default function PasoRevision() {
  const { solicitud: s, completos, numero, anterior } = usePaso('revision');
  const enviar = useEnviarSolicitud();
  const navegar = useNavigate();
  const [veracidad, setVeracidad] = useState(false);
  const [privacidad, setPrivacidad] = useState(false);
  const [condiciones, setCondiciones] = useState(false);
  const [intento, setIntento] = useState(false);
  const e = s.expediente;
  const d = e?.domicilio;
  const listo = completos.slice(0, 4).every(Boolean);
  const yaEnviada = enviada(s);

  async function confirmar() {
    setIntento(true);
    if (!veracidad || !privacidad || !condiciones || !listo) return;
    try {
      await enviar.mutateAsync({ acepto_condiciones: true });
      navegar('/registro/estado', { replace: true });
    } catch (err) {
      errorAlGuardar(err);
    }
  }

  return (
    <div className="flex w-full flex-col gap-7">
      <Progreso paso={numero} />
      <TituloPaso titulo="Revisión y envío" descripcion="Revisa que todo esté correcto antes de enviar a Control Escolar." />
      <motion.div initial="inicial" animate="visible" variants={{ visible: { transition: { staggerChildren: 0.06 } } }} className="grid w-full grid-cols-2 gap-4">
        <Resumen titulo="Datos del aspirante" editar="datos" completo={completos[0]}>
          <Fila etiqueta="Nombre">{s.nombre_completo}</Fila>
          <Fila etiqueta="Nacimiento">{e?.fecha_nacimiento && `${fechaNum(e.fecha_nacimiento)} ${e.lugar_nacimiento?.replace(/, México$/, '') ?? ''}`}</Fila>
          <Fila etiqueta="Sexo">{e?.sexo && (e.sexo === 'hombre' ? 'Hombre' : 'Mujer')}</Fila>
        </Resumen>
        <Resumen titulo="Domicilio y contacto" editar="domicilio" completo={completos[1]}>
          <Fila etiqueta="Domicilio">{d?.calle && [d.calle, d.numero_exterior, d.numero_interior && `int. ${d.numero_interior}`, d.colonia].filter(Boolean).join(' ')}</Fila>
          <Fila etiqueta="Código postal / Alcaldía">{d?.codigo_postal && `${d.codigo_postal}, ${d.municipio ?? ''}`}</Fila>
          <Fila etiqueta="Correo electrónico">{s.medios_contacto?.email}</Fila>
          <Fila etiqueta="Celular">{s.medios_contacto?.telefono}</Fila>
        </Resumen>
        <Resumen titulo="Contacto de emergencia" editar="emergencia" completo={completos[2]}>
          <Fila etiqueta="Nombre">{s.contacto_emergencia?.nombre_completo}</Fila>
          <Fila etiqueta="Parentesco">{s.contacto_emergencia?.parentesco}</Fila>
          <Fila etiqueta="Celular">{s.contacto_emergencia?.celular}</Fila>
        </Resumen>
        <Resumen titulo="Documentos" editar="documentos" completo={completos[3]}>
          {s.documentos.map((doc) => {
            const est = estadoDocumento(doc, yaEnviada);
            return (
              <div key={doc.tipo} className="flex items-center justify-between border-b border-borde py-3 last:border-0 last:pb-0">
                <span className="text-pequeno text-texto-2">{DOCUMENTO[doc.tipo].titulo}</span>
                {est ? <Chip estado={est.chip}>{est.texto}</Chip> : <span className="text-pequeno text-peligro">Falta</span>}
              </div>
            );
          })}
        </Resumen>
      </motion.div>

      {!yaEnviada && (
        <Card padding="p-5" className="flex w-full flex-col gap-3">
          <h2 className="text-subtitulo text-texto">Antes de enviar</h2>
          <Casilla marcada={veracidad} onCambio={setVeracidad}>
            Declaro, bajo protesta de decir verdad, que la información y los documentos proporcionados son auténticos.
          </Casilla>
          <Casilla marcada={privacidad} onCambio={setPrivacidad}>
            He leído y acepto el{' '}
            <a href={ESCUELA.avisoPrivacidad} target="_blank" rel="noreferrer" className="text-marca-fuerte underline underline-offset-2" onClick={(ev) => ev.stopPropagation()}>
              Aviso de privacidad
            </a>{' '}
            para el tratamiento de mis datos personales.
          </Casilla>
          <Casilla marcada={condiciones} onCambio={setCondiciones}>
            Acepto las{' '}
            {ESCUELA.condicionesInscripcion ? (
              <a href={ESCUELA.condicionesInscripcion} target="_blank" rel="noreferrer" className="text-marca-fuerte underline underline-offset-2" onClick={(ev) => ev.stopPropagation()}>
                condiciones de inscripción
              </a>
            ) : (
              'condiciones de inscripción'
            )}{' '}
            de {ESCUELA.nombre} y confirmo mi intención de ingresar.
          </Casilla>
          <AnimatePresence>
            {intento && (!veracidad || !privacidad || !condiciones) && (
              <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-etiqueta text-peligro">
                Marca las tres casillas para poder enviar tu solicitud.
              </motion.p>
            )}
          </AnimatePresence>
        </Card>
      )}

      {!listo ? (
        <Alerta tipo="advertencia">Completa los pasos marcados con “!” antes de enviar.</Alerta>
      ) : (
        <Alerta tipo="exito">
          Tu folio de registro es <strong>{s.folio}</strong>. Al enviar te avisaremos por correo, y cuando todo esté aceptado te contactaremos por WhatsApp.
        </Alerta>
      )}

      <Acciones>
        <Button variante="secundario" onClick={anterior}>
          Regresar
        </Button>
        {yaEnviada ? (
          <Button onClick={() => navegar('/registro/estado')}>Ver estado de mi solicitud</Button>
        ) : (
          <Button onClick={confirmar} cargando={enviar.isPending} disabled={!listo}>
            Enviar solicitud
          </Button>
        )}
      </Acciones>
    </div>
  );
}
