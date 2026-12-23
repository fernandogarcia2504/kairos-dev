import { Link } from 'react-router';
import { motion } from 'motion/react';
import { formato } from '@kairos/api';
import { Alerta, Button, Card, aparecer, cn } from '@kairos/ui';
import { usePaso, errorAlGuardar } from '../contexto';
import { TituloPaso } from '../components/Formulario';
import { TarjetaDocumento } from '../components/TarjetaDocumento';
import { useAceptarCondiciones, type Solicitud } from '../api';
import { useMisAvisos } from '@/features/avisos/api';
import { ESCUELA } from '@/shared/config';

const ETAPAS = ['Solicitud enviada', 'Revisión de documentos', 'Documentos aceptados', 'Inscripción'];

type Info = { titulo: string; texto: string; etapa: number; tipo: 'info' | 'exito' | 'advertencia' | 'peligro' };

const INFO: Record<string, Info> = {
  registrada: { titulo: 'Recibimos tu solicitud', texto: 'Control Escolar revisará tus documentos en los próximos días hábiles.', etapa: 1, tipo: 'info' },
  en_revision: { titulo: 'Tu solicitud está en revisión', texto: 'Control Escolar está revisando tus documentos. Te avisaremos por correo cualquier cambio.', etapa: 1, tipo: 'info' },
  con_observaciones: { titulo: 'Hay documentos por corregir', texto: 'Revisa los comentarios de Control Escolar y sube de nuevo los documentos marcados.', etapa: 1, tipo: 'advertencia' },
  lista: { titulo: '¡Tus documentos fueron aceptados!', texto: 'Muy pronto Control Escolar te contactará por WhatsApp para terminar tu inscripción.', etapa: 2, tipo: 'exito' },
  aceptada: { titulo: '¡Bienvenido!', texto: 'Tu inscripción está lista. Vuelve a iniciar sesión con tu matrícula.', etapa: 4, tipo: 'exito' },
  rechazada: { titulo: 'Tu solicitud no fue aceptada', texto: 'Comunícate con Control Escolar si tienes dudas.', etapa: 1, tipo: 'peligro' },
};

const TIPO_POR_COLOR: Record<string, Info['tipo']> = { exito: 'exito', advertencia: 'advertencia', peligro: 'peligro', info: 'info', neutro: 'info' };

/**
 * Texto del estado. Los estados "en espera" y los configurables por Control Escolar (RF07) usan el nombre y
 * el mensaje que vienen del servidor; los conocidos conservan su texto. La etapa depende de los documentos.
 */
function infoDe(s: Solicitud): Info {
  const base = INFO[s.solicitud.estado];
  const e = s.estado_info;
  if (base && !['en_espera'].includes(s.solicitud.estado)) return { ...base, texto: e?.mensaje && s.solicitud.estado !== 'aceptada' ? e.mensaje : base.texto };
  const docsAceptados = s.documentos.length > 0 && s.documentos.every((d) => d.estado === 'aceptado');
  return {
    titulo: e ? `Tu solicitud: ${e.nombre}` : 'Tu solicitud está en proceso',
    texto: e?.mensaje || 'Control Escolar está dando seguimiento a tu solicitud.',
    etapa: docsAceptados ? 2 : 1,
    tipo: TIPO_POR_COLOR[e?.color ?? 'info'] ?? 'info',
  };
}

export default function EstadoSolicitud() {
  const { solicitud: s } = usePaso('revision');
  const avisos = useMisAvisos();
  const aceptarCondiciones = useAceptarCondiciones();
  const info = infoDe(s);
  const final = ['aceptada', 'rechazada'].includes(s.solicitud.estado);
  const faltanCondiciones = !final && s.condiciones && !s.condiciones.aceptadas;
  const rechazados = s.documentos.filter((d) => d.estado === 'rechazado');
  const ordenados = [...rechazados, ...s.documentos.filter((d) => d.estado !== 'rechazado')];

  return (
    <div className="flex w-full flex-col gap-7">
      <TituloPaso titulo={info.titulo} descripcion={info.texto} />

      <Card padding="p-6" className="flex w-full flex-col gap-6">
        <div className="flex items-center justify-between">
          <div className="flex flex-col gap-0.5">
            <p className="text-pequeno text-texto-2">Folio de registro</p>
            <p className="text-titulo-tarjeta tracking-[0.06em] text-texto">{s.folio}</p>
          </div>
          {s.solicitud.fecha_envio && <p className="text-pequeno text-texto-2">Enviada el {formato.fechaLarga(s.solicitud.fecha_envio)}</p>}
        </div>
        {/* Línea de tiempo de la solicitud */}
        <ol className="flex w-full items-start">
          {ETAPAS.map((e, i) => {
            const hecha = i < info.etapa || (i === info.etapa && info.etapa === ETAPAS.length);
            const actual = i === info.etapa;
            const alerta = actual && info.tipo === 'advertencia';
            return (
              <li key={e} className="relative flex flex-1 flex-col items-center gap-2 text-center">
                {i > 0 && (
                  <div className="absolute top-[11px] right-1/2 h-0.5 w-full bg-pista">
                    <motion.div className="h-full origin-left bg-marca" initial={{ scaleX: 0 }} animate={{ scaleX: i <= info.etapa ? 1 : 0 }} transition={{ delay: 0.15 * i, duration: 0.4 }} />
                  </div>
                )}
                <motion.span
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.15 * i }}
                  className={cn(
                    'relative z-10 flex size-6 items-center justify-center rounded-full border-2 text-[11px] font-bold',
                    hecha ? 'border-marca bg-marca text-white' : alerta ? 'border-advertencia bg-advertencia-fondo text-advertencia' : actual ? 'border-marca bg-superficie text-marca' : 'border-pista bg-superficie text-texto-2'
                  )}
                >
                  {hecha ? '✓' : alerta ? '!' : i + 1}
                </motion.span>
                <span className={cn('text-pequeno', actual || hecha ? 'font-semibold text-texto' : 'text-texto-2')}>{e}</span>
                {actual && !hecha && (
                  <motion.span className="absolute top-0 size-6 rounded-full border-2 border-marca" animate={{ scale: [1, 1.6], opacity: [0.6, 0] }} transition={{ repeat: Infinity, duration: 1.6 }} />
                )}
              </li>
            );
          })}
        </ol>
      </Card>

      {!!avisos.data?.length && (
        <div className="flex w-full flex-col gap-3">
          <h2 className="text-titulo-tarjeta text-texto">Avisos de Control Escolar</h2>
          {avisos.data.slice(0, 3).map((a) => (
            <motion.div key={a._id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="rounded-tarjeta border border-borde bg-superficie p-5 shadow-tarjeta">
              <div className="flex items-center justify-between gap-3">
                <p className="text-subtitulo text-texto">{a.titulo}</p>
                <span className="text-etiqueta text-texto-2">{formato.relativo(a.fecha_publicacion ?? a.createdAt)}</span>
              </div>
              <p className="mt-1.5 text-cuerpo whitespace-pre-line text-texto-2">{a.mensaje}</p>
            </motion.div>
          ))}
        </div>
      )}

      {s.solicitud.estado === 'rechazada' && s.solicitud.motivo_rechazo && (
        <Alerta tipo="peligro">
          <strong>Motivo:</strong> {s.solicitud.motivo_rechazo}
          {s.solicitud.fecha_rechazo && <> · {formato.fechaLarga(s.solicitud.fecha_rechazo)}</>}
        </Alerta>
      )}

      {!final && s.solicitud.motivo_estado && !INFO[s.solicitud.estado] && <Alerta tipo={info.tipo}>{s.solicitud.motivo_estado}</Alerta>}

      {faltanCondiciones && (
        <Card padding="p-5" className="flex w-full items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <p className="text-subtitulo text-texto">Acepta las condiciones de inscripción</p>
            <p className="text-cuerpo text-texto-2">
              Para que Control Escolar pueda aceptarte necesitamos que aceptes las{' '}
              {ESCUELA.condicionesInscripcion ? (
                <a href={ESCUELA.condicionesInscripcion} target="_blank" rel="noreferrer" className="text-marca-fuerte underline underline-offset-2">
                  condiciones de inscripción
                </a>
              ) : (
                'condiciones de inscripción'
              )}{' '}
              vigentes.
            </p>
          </div>
          <Button cargando={aceptarCondiciones.isPending} onClick={() => aceptarCondiciones.mutate(undefined, { onError: errorAlGuardar })}>
            Acepto las condiciones
          </Button>
        </Card>
      )}

      <div className="flex w-full items-end justify-between">
        <h2 className="text-titulo-tarjeta text-texto">Tus documentos</h2>
        <Link to="/registro/revision" className="text-cuerpo-fuerte text-marca-fuerte hover:underline">
          Ver mis datos
        </Link>
      </div>
      <motion.div initial="inicial" animate="visible" variants={{ visible: { transition: { staggerChildren: 0.05 } } }} className="grid w-full grid-cols-2 gap-4">
        {ordenados.map((d) => (
          <motion.div key={d.tipo} variants={aparecer} layout>
            <TarjetaDocumento doc={d} enviada className="h-full" />
          </motion.div>
        ))}
      </motion.div>
    </div>
  );
}
