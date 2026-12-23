import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { ApiError, formato, type TipoDocumento } from '@kairos/api';
import { Alerta, Button, Card, Chip, EncabezadoPagina, EstadoError, MenuAcciones, Pagina, Skeleton, cn, type EstadoChip } from '@kairos/ui';
import { Migas } from '@/shared/Migas';
import { nombreNivel } from '@/shared/escolar';
import { domicilio, fechaNacimiento, telefono } from '@/features/estudiantes/components/Piezas';
import { DOCUMENTO, chipEstado, esEstadoManual, useAspirante, useHistorial, type AspiranteDetalle } from './api';
import { VisorDocumento } from './components/VisorDocumento';
import { ModalAceptar, ModalCambiarEstado, ModalCredenciales, ModalRechazarDocumento, ModalRechazarSolicitud } from './components/Modales';

const CHIP_DOC: Record<string, { t: string; c: EstadoChip }> = { aceptado: { t: 'Aceptado', c: 'exito' }, rechazado: { t: 'Rechazado', c: 'peligro' }, pendiente: { t: 'Por revisar', c: 'advertencia' }, falta: { t: 'Sin subir', c: 'contorno' } };

function estadoVisible(a: AspiranteDetalle) {
  const s = a.solicitud.estado;
  if (['aceptada', 'rechazada', 'lista', 'con_observaciones'].includes(s) || esEstadoManual(s)) return s;
  return a.documentos.some((d) => d.url && d.estado === 'pendiente') ? 'por_revisar' : 'incompleto';
}

const ACCION_COLOR: Record<string, string> = { documento_rechazado: 'bg-peligro', documento_aceptado: 'bg-marca', aspirante_aceptado: 'bg-marca', aspirante_rechazado: 'bg-peligro', credenciales_generadas: 'bg-info', solicitud_estado_cambiado: 'bg-advertencia', condiciones_aceptadas: 'bg-info' };

function Dato({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-pequeno text-texto-2">{etiqueta}</p>
      <p className="text-cuerpo-fuerte break-words text-texto">{children || '—'}</p>
    </div>
  );
}

export default function AspirantePage() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const q = useAspirante(id);
  const historial = useHistorial(id);
  const a = q.data;
  const [sel, setSel] = useState<TipoDocumento | null>(null);
  const [rechazarDoc, setRechazarDoc] = useState(false);
  const [aceptar, setAceptar] = useState(params.get('aceptar') === '1');
  const [claves, setClaves] = useState(false);
  const [rechazarSol, setRechazarSol] = useState(false);
  const [cambiarEstado, setCambiarEstado] = useState(false);

  // Abre primero el documento que espera revisión
  useEffect(() => {
    if (!a || sel) return;
    const primero = a.documentos.find((d) => d.url && d.estado === 'pendiente') ?? a.documentos.find((d) => d.estado === 'rechazado') ?? a.documentos[0];
    if (primero) setSel(primero.tipo as TipoDocumento);
  }, [a, sel]);

  const doc = useMemo(() => a?.documentos.find((d) => d.tipo === sel), [a, sel]);
  const siguiente = () => {
    const pend = a?.documentos.find((d) => d.tipo !== sel && d.url && d.estado === 'pendiente');
    if (pend) setSel(pend.tipo as TipoDocumento);
  };

  if (q.isError) return <Pagina><EstadoError mensaje={(q.error as ApiError)?.status === 404 ? 'Este aspirante no existe o ya fue procesado.' : undefined} onReintentar={() => q.refetch()} /></Pagina>;
  const ok = a?.documentos.filter((d) => d.estado === 'aceptado').length ?? 0;
  const total = a?.documentos.length ?? 6;
  const est = a ? estadoVisible(a) : null;
  const procesado = a ? ['aceptada', 'rechazada'].includes(a.solicitud.estado) : false;

  return (
    <Pagina>
      <EncabezadoPagina
        migas={<Migas items={[{ texto: 'Aspirantes', to: '/aspirantes' }, { texto: a ? `Folio ${a.folio}` : '…' }]} />}
        titulo={a ? a.nombre_completo : <Skeleton className="h-7 w-72" />}
        acciones={
          a &&
          !procesado && (
            <>
              <Button variante="secundario" tamano="lg" disabled={!doc?.url} onClick={() => setRechazarDoc(true)}>
                Solicitar corrección
              </Button>
              <Button tamano="lg" onClick={() => setAceptar(true)}>
                Aceptar aspirante
              </Button>
              <MenuAcciones
                opciones={[
                  { texto: a.tiene_claves ? 'Regenerar claves de acceso' : 'Generar claves de acceso', onClick: () => setClaves(true) },
                  { texto: 'Cambiar estado (en espera…)', onClick: () => setCambiarEstado(true) },
                  { texto: 'Rechazar solicitud', peligro: true, onClick: () => setRechazarSol(true) },
                ]}
              />
            </>
          )
        }
      />
      {a && est && (
        <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="-mt-2 flex flex-wrap gap-2">
          <Chip estado={chipEstado(est, null, a.estado_info).c}>{chipEstado(est, null, a.estado_info).t}</Chip>
          <Chip estado="neutro">{nombreNivel(1)} · nuevo ingreso</Chip>
          <Chip estado="contorno">Registro {formato.fecha(a.createdAt, { day: 'numeric', month: 'short', year: 'numeric' })}</Chip>
        </motion.div>
      )}
      {a && !a.tiene_claves && !procesado && (
        <Alerta tipo="advertencia">
          <span className="flex items-center justify-between gap-4">
            Este aspirante todavía no tiene claves para entrar al portal y llenar su solicitud.
            <button type="button" className="shrink-0 font-semibold underline" onClick={() => setClaves(true)}>
              Generar claves
            </button>
          </span>
        </Alerta>
      )}
      {a?.solicitud.estado === 'aceptada' && <Alerta tipo="exito">Aspirante aceptado el {formato.fechaLarga(a.solicitud.fecha_aceptacion!)}. Su expediente ya está en Estudiantes.</Alerta>}
      {a?.solicitud.estado === 'rechazada' && <Alerta tipo="peligro">Solicitud rechazada: {a.solicitud.motivo_rechazo}</Alerta>}
      {a && !procesado && esEstadoManual(a.solicitud.estado) && a.solicitud.motivo_estado && (
        <Alerta tipo="advertencia">
          {chipEstado(a.solicitud.estado, null, a.estado_info).t}: {a.solicitud.motivo_estado}
        </Alerta>
      )}
      {a && !procesado && a.condiciones_vigentes === false && (
        <Alerta tipo="info">El aspirante aún no acepta las condiciones de inscripción vigentes; no se podrá aceptar hasta que lo haga desde su portal.</Alerta>
      )}

      {!a ? (
        <div className="grid grid-cols-[358px_minmax(0,1fr)] gap-4">
          <Skeleton className="h-[440px] rounded-tarjeta" />
          <Skeleton className="h-[440px] rounded-tarjeta" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-[358px_minmax(0,1fr)] items-start gap-4">
            <Card padding="" className="overflow-hidden">
              <div className="flex flex-col gap-3 px-5 pt-5 pb-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-titulo-tarjeta text-texto">Documentos</h2>
                  <span className="text-pequeno text-texto-2">
                    {ok} de {total} aceptados
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-pista">
                  <motion.div className={cn('h-full rounded-full', ok === total ? 'bg-marca' : 'bg-[#D29A2E]')} animate={{ width: `${(ok / total) * 100}%` }} transition={{ duration: 0.5 }} />
                </div>
              </div>
              {a.documentos.map((d) => {
                const activo = d.tipo === sel;
                const chip = CHIP_DOC[d.url || d.estado !== 'pendiente' ? d.estado : 'falta'];
                return (
                  <button
                    key={d.tipo}
                    type="button"
                    onClick={() => setSel(d.tipo as TipoDocumento)}
                    className={cn('relative flex w-full items-center gap-3 border-t border-borde px-5 py-3 text-left transition-colors', activo ? 'bg-exito-fondo/60' : 'hover:bg-sutil')}
                  >
                    {activo && <motion.span layoutId="doc-activo" className="absolute inset-y-0 left-0 w-1 bg-marca" />}
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden className="shrink-0 text-texto-2">
                      <path d="M4 1.8h5L12.5 5.3v8.9H4z M9 1.8v3.5h3.5" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
                    </svg>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-cuerpo-fuerte text-texto">{DOCUMENTO[d.tipo as TipoDocumento]}</span>
                      <span className="block text-etiqueta text-texto-2">{d.url ? (d.url.split('.').pop() ?? '').toUpperCase() : 'Pendiente de subir'}</span>
                    </span>
                    <Chip estado={chip.c}>{chip.t}</Chip>
                  </button>
                );
              })}
            </Card>
            <AnimatePresence mode="wait">
              {doc && (
                <motion.div key={doc.tipo} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.18 }}>
                  <VisorDocumento aspirante={a} doc={doc} onRechazar={() => setRechazarDoc(true)} onSiguiente={siguiente} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_358px] items-start gap-4">
            <Card padding="p-6" className="flex flex-col gap-4">
              <h2 className="text-titulo-tarjeta text-texto">Datos de la solicitud</h2>
              <div className="grid grid-cols-3 gap-x-6 gap-y-4">
                <Dato etiqueta="Nombre">{a.nombre_completo}</Dato>
                <Dato etiqueta="Nacimiento">{a.expediente?.fecha_nacimiento ? `${fechaNacimiento(a.expediente.fecha_nacimiento)} · ${a.expediente.lugar_nacimiento ?? ''}` : null}</Dato>
                <Dato etiqueta="Sexo">{a.expediente?.sexo === 'hombre' ? 'Hombre' : a.expediente?.sexo === 'mujer' ? 'Mujer' : null}</Dato>
                <Dato etiqueta="Correo">{a.medios_contacto?.email}</Dato>
                <Dato etiqueta="Celular">{telefono(a.medios_contacto?.telefono)}</Dato>
                <Dato etiqueta="Contacto de emergencia">
                  {a.contacto_emergencia?.nombre_completo ? `${a.contacto_emergencia.nombre_completo} (${a.contacto_emergencia.parentesco ?? '—'}) · ${telefono(a.contacto_emergencia.celular)}` : null}
                </Dato>
                <div className="col-span-3">
                  <Dato etiqueta="Domicilio">{domicilio(a)}</Dato>
                </div>
              </div>
              {!a.solicitud.fecha_envio && <p className="text-etiqueta text-advertencia">El aspirante aún no envía su solicitud; algunos datos pueden estar incompletos.</p>}
            </Card>
            <Card padding="p-6" className="flex flex-col gap-3">
              <h2 className="text-titulo-tarjeta text-texto">Bitácora</h2>
              {historial.isPending ? (
                <Skeleton className="h-32" />
              ) : !historial.data?.length ? (
                <p className="text-pequeno text-texto-2">Sin movimientos todavía.</p>
              ) : (
                <ol className="flex max-h-[320px] flex-col gap-3 overflow-y-auto">
                  {historial.data.slice(0, 20).map((e, i) => (
                    <motion.li key={e._id} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }} className="flex gap-3">
                      <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', ACCION_COLOR[e.accion] ?? 'bg-borde-fuerte')} />
                      <div>
                        <p className="text-pequeno text-texto">
                          {e.descripcion ?? e.accion.replace(/_/g, ' ')}
                          {e.motivo && ` · ${e.motivo}`}
                        </p>
                        <p className="text-etiqueta text-texto-2">
                          {formato.relativo(e.fecha)} · {e.actor?.nombre ?? 'Sistema'}
                        </p>
                      </div>
                    </motion.li>
                  ))}
                </ol>
              )}
            </Card>
          </div>

          {sel && <ModalRechazarDocumento abierto={rechazarDoc} onCerrar={() => setRechazarDoc(false)} aspirante={a} tipo={sel} />}
          <ModalAceptar abierto={aceptar} onCerrar={() => (setAceptar(false), params.get('aceptar') && setParams({}, { replace: true }))} aspirante={a} />
          <ModalCredenciales abierto={claves} onCerrar={() => setClaves(false)} aspirante={a} />
          <ModalRechazarSolicitud abierto={rechazarSol} onCerrar={() => setRechazarSol(false)} aspirante={a} />
          <ModalCambiarEstado abierto={cambiarEstado} onCerrar={() => setCambiarEstado(false)} aspirante={a} />
        </>
      )}
    </Pagina>
  );
}
