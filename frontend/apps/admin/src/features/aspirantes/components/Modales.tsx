import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { ApiError, formato, type TipoDocumento } from '@kairos/api';
import { Alerta, Button, Casilla, Input, Interruptor, Modal, Radio, Select, Textarea, avisar } from '@kairos/ui';
import { useGrupos, usePeriodos } from '@/shared/catalogos';
import { nombreNivel } from '@/shared/escolar';
import { useTablero } from '@/features/cursos/api';
import { DOCUMENTO, MOTIVOS, esEstadoManual, useAceptarAspirante, useCambiarEstadoSolicitud, useConceptoInscripcion, useCredenciales, useEstadosAsignables, useOcupacion, useRechazarSolicitud, useRevisarDocumento, type AspiranteDetalle } from '../api';

const sumar = (d: number) => new Date(Date.now() + d * 864e5);
const PLAZO = 5;

/** Figma "Rechazar documento": motivo, mensaje, vista previa de la notificación y plazo para corregir. */
export function ModalRechazarDocumento({ abierto, onCerrar, aspirante, tipo }: { abierto: boolean; onCerrar: () => void; aspirante: AspiranteDetalle; tipo: TipoDocumento }) {
  const revisar = useRevisarDocumento(aspirante._id);
  const [motivo, setMotivo] = useState(MOTIVOS[0]);
  const [otro, setOtro] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [permitir, setPermitir] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (abierto) (setMotivo(MOTIVOS[0]), setOtro(''), setMensaje(''), setPermitir(true), setError(null));
  }, [abierto, tipo]);
  const limite = formato.fecha(sumar(PLAZO));

  async function enviar() {
    const m = motivo === 'Otro' ? otro.trim() : motivo;
    if (m.length < 3) return setError('Escribe el motivo.');
    try {
      await revisar.mutateAsync({ tipo, estado: 'rechazado', motivo_rechazo: m, mensaje_para_aspirante: mensaje.trim() || undefined, dias_correccion: permitir ? PLAZO : 0 });
      avisar.info(`${DOCUMENTO[tipo]} rechazado`, 'Se avisó al aspirante por correo y WhatsApp.');
      onCerrar();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'No se pudo rechazar.');
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Rechazar documento"
      descripcion={`${DOCUMENTO[tipo]} · ${aspirante.nombre_completo}`}
      ancho={540}
      separado
      pie={
        <>
          <Button variante="secundario" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button cargando={revisar.isPending} onClick={enviar}>
            Rechazar y notificar
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <AnimatePresence>{error && <Alerta tipo="peligro">{error}</Alerta>}</AnimatePresence>
        <div className="flex flex-col gap-2.5">
          <p className="text-cuerpo-fuerte text-texto">Motivo</p>
          {MOTIVOS.map((m) => (
            <Radio key={m} marcado={motivo === m} onElegir={() => setMotivo(m)}>
              {m}
            </Radio>
          ))}
          <AnimatePresence>
            {motivo === 'Otro' && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                <Input autoFocus placeholder="Describe el motivo" value={otro} onChange={(e) => setOtro(e.target.value)} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <label className="flex flex-col gap-2">
          <span className="text-cuerpo-fuerte text-texto">Mensaje para el aspirante</span>
          <Textarea rows={3} maxLength={500} placeholder="Ej. El comprobante está a nombre de otra persona. Sube uno a tu nombre o al de tu tutor." value={mensaje} onChange={(e) => setMensaje(e.target.value)} />
        </label>
        <div className="rounded-control border border-borde bg-sutil px-4 py-3">
          <p className="flex items-center gap-2 text-etiqueta text-texto-2">✉ Se enviará por correo y WhatsApp</p>
          <p className="mt-1 text-pequeno text-texto">
            “Tu {DOCUMENTO[tipo]} necesita corrección.{mensaje.trim() && ` ${mensaje.trim()}`} {permitir ? `Tienes hasta el ${limite} para subirlo de nuevo desde tu solicitud` : 'Comunícate con Control Escolar'} (folio {aspirante.folio}).”
          </p>
        </div>
        <Interruptor activo={permitir} onCambio={setPermitir} etiqueta={`Permitir volver a subirlo · plazo de ${PLAZO} días`} />
      </div>
    </Modal>
  );
}

/** Figma "Aceptar aspirante": matrícula, fecha de inicio, semestre, grupo con cupo, cargo de inscripción y acciones. */
export function ModalAceptar({ abierto, onCerrar, aspirante }: { abierto: boolean; onCerrar: () => void; aspirante: AspiranteDetalle }) {
  const navegar = useNavigate();
  const periodos = usePeriodos();
  const grupos = useGrupos();
  const tablero = useTablero();
  const concepto = useConceptoInscripcion();
  const aceptar = useAceptarAspirante(aspirante._id);
  const nivel = 1; // RN11: todo estudiante nuevo inicia en 1.er semestre
  const [grupo, setGrupo] = useState('');
  const [inicio, setInicio] = useState('');
  const [vence, setVence] = useState(sumar(10).toISOString().slice(0, 10));
  const [confirmo, setConfirmo] = useState([true, true, true]);
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<{ matricula: string; password_temporal: string; cursos_inscritos: number } | null>(null);
  const ocupacion = useOcupacion(grupo || undefined);
  const activo = periodos.data?.find((p) => p.estado === 'activo');

  useEffect(() => {
    if (!abierto) return;
    setError(null);
    setResultado(null);
    setInicio((activo?.fecha_inicio && new Date(activo.fecha_inicio) > new Date() ? new Date(activo.fecha_inicio) : new Date()).toISOString().slice(0, 10));
  }, [abierto, activo]);

  const abiertos = useMemo(() => new Set((periodos.data ?? []).filter((p) => p.estado !== 'cerrado').map((p) => p._id)), [periodos.data]);
  // RN06: solo grupos de periodos abiertos
  const opciones = useMemo(() => (grupos.data ?? []).filter((g) => g.nivel === nivel && abiertos.has(typeof g.periodo_id === 'string' ? g.periodo_id : g.periodo_id._id)), [grupos.data, nivel, abiertos]);
  useEffect(() => setGrupo((g) => (opciones.some((o) => o._id === g) ? g : (opciones[0]?._id ?? ''))), [opciones]);
  const titular = (gid: string) => tablero.data?.cursos.find((c) => c.grupo_id._id === gid && c.docente_id)?.docente_id?.nombre_completo;
  const docsOk = aspirante.documentos.filter((d) => d.estado === 'aceptado').length;
  const listo = aspirante.solicitud.estado === 'lista';
  const lleno = ocupacion.data ? ocupacion.data.disponibles <= 0 : false;

  async function confirmar() {
    setError(null);
    if (!grupo) return setError('Elige el grupo.');
    try {
      const r = await aceptar.mutateAsync({ grupo_id: grupo, fecha_inicio: `${inicio}T12:00:00.000Z`, fecha_vencimiento_inscripcion: `${vence}T23:59:59.000Z` });
      setResultado(r);
      avisar.exito('¡Aspirante aceptado!', `Matrícula ${r.matricula}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'No se pudo aceptar.');
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={resultado ? '¡Bienvenido a Kairos!' : 'Aceptar aspirante'}
      descripcion={`${aspirante.nombre_completo} · Folio ${aspirante.folio}`}
      ancho={600}
      separado
      pie={
        resultado ? (
          <>
            <Button variante="secundario" onClick={onCerrar}>
              Cerrar
            </Button>
            <Button onClick={() => (onCerrar(), navegar(`/estudiantes/${aspirante._id}`))}>Ver ficha del estudiante</Button>
          </>
        ) : (
          <>
            <Button variante="secundario" onClick={onCerrar}>
              Cancelar
            </Button>
            <Button cargando={aceptar.isPending} disabled={!listo || lleno || !confirmo[0]} onClick={confirmar}>
              Aceptar e inscribir
            </Button>
          </>
        )
      }
    >
      <AnimatePresence mode="wait" initial={false}>
        {resultado ? (
          <motion.div key="ok" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center gap-4 py-4 text-center">
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 15 }} className="flex size-16 items-center justify-center rounded-full bg-exito-fondo text-[28px] text-exito">
              ✓
            </motion.div>
            <p className="max-w-sm text-cuerpo text-texto-2">
              Quedó inscrito en {resultado.cursos_inscritos} materia{resultado.cursos_inscritos !== 1 && 's'}. Se le envió su acceso por correo y WhatsApp.
            </p>
            <div className="grid w-full grid-cols-2 gap-3 text-left">
              <div className="rounded-control border border-borde bg-sutil px-4 py-3">
                <p className="text-etiqueta text-texto-2">Matrícula (usuario)</p>
                <p className="text-subtitulo tracking-[0.06em] text-texto">{resultado.matricula}</p>
              </div>
              <div className="rounded-control border border-borde bg-sutil px-4 py-3">
                <p className="text-etiqueta text-texto-2">Contraseña temporal</p>
                <p className="font-mono text-subtitulo text-texto select-all">{resultado.password_temporal}</p>
              </div>
            </div>
            <Alerta tipo="advertencia">La contraseña solo se muestra esta vez. Al entrar, el alumno deberá cambiarla.</Alerta>
          </motion.div>
        ) : (
          <motion.div key="f" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col gap-4">
            <AnimatePresence>{error && <Alerta tipo="peligro">{error}</Alerta>}</AnimatePresence>
            <Alerta tipo={listo ? 'exito' : 'advertencia'}>
              {listo ? `${docsOk} de ${aspirante.documentos.length} documentos aceptados · datos completos` : `Faltan documentos por aceptar (${docsOk} de ${aspirante.documentos.length}). Revisa todos antes de aceptar.`}
            </Alerta>
            <div className="grid grid-cols-2 gap-4">
              <label className="flex flex-col gap-2">
                <span className="text-cuerpo-fuerte text-texto">Matrícula asignada</span>
                <div className="flex h-11 items-center rounded-control border border-borde bg-sutil px-3.5 text-cuerpo text-texto-2">Se asigna al aceptar</div>
                <span className="text-etiqueta text-texto-2">Se genera automáticamente</span>
              </label>
              <label className="flex flex-col gap-2">
                <span className="text-cuerpo-fuerte text-texto">Fecha de inicio</span>
                <Input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
              </label>
              <label className="flex flex-col gap-2">
                <span className="text-cuerpo-fuerte text-texto">Semestre de ingreso</span>
                <Input value={nombreNivel(nivel)} disabled readOnly />
                <span className="text-etiqueta text-texto-2">Por ahora no hay ingresos a semestres posteriores.</span>
              </label>
              <label className="flex flex-col gap-2">
                <span className="text-cuerpo-fuerte text-texto">Grupo</span>
                <Select value={grupo} onChange={(e) => setGrupo(e.target.value)}>
                  {!opciones.length && <option value="">No hay grupos de 1.er semestre (créalo en Catálogos)</option>}
                  {opciones.map((g) => (
                    <option key={g._id} value={g._id}>
                      {g.nombre}
                      {titular(g._id) ? ` · ${titular(g._id)}` : ''}
                    </option>
                  ))}
                </Select>
                <span className={lleno ? 'text-etiqueta font-semibold text-peligro' : 'text-etiqueta text-texto-2'}>
                  {ocupacion.data ? `${ocupacion.data.ocupados} / ${ocupacion.data.cupo_maximo} lugares ocupados${lleno ? ' · grupo lleno' : ''}` : ' '}
                </span>
              </label>
            </div>
            <div className="flex flex-col gap-2">
              <p className="text-cuerpo-fuerte text-texto">Pago de inscripción</p>
              {concepto.data ? (
                <div className="flex items-center justify-between gap-3 rounded-control border border-borde px-4 py-3">
                  <div>
                    <p className="text-cuerpo-fuerte text-texto">
                      {concepto.data.nombre} · {formato.dinero(concepto.data.monto, { centavos: true })} MXN
                    </p>
                    <p className="flex items-center gap-1.5 text-etiqueta text-texto-2">
                      Se crea en Pagos con vencimiento al
                      <input type="date" value={vence} onChange={(e) => setVence(e.target.value)} className="rounded-[6px] border border-borde px-1.5 py-0.5 text-etiqueta" />
                    </p>
                  </div>
                  <span className="rounded-full bg-advertencia-fondo px-2.5 py-1 text-chip text-advertencia">Pendiente</span>
                </div>
              ) : (
                <p className="rounded-control bg-sutil px-4 py-3 text-pequeno text-texto-2">No hay un concepto de inscripción activo; no se creará cargo. Configúralo en Catálogos.</p>
              )}
            </div>
            <div className="flex flex-col gap-2.5">
              <p className="text-cuerpo-fuerte text-texto">Al aceptar</p>
              {['Crear su cuenta de estudiante y enviar acceso por correo', 'Avisar por WhatsApp al aspirante y a su contacto', 'Inscribirlo en todas las materias del grupo'].map((t, i) => (
                <Casilla key={t} marcada={confirmo[i]} onCambio={(v) => setConfirmo((c) => c.map((x, j) => (j === i ? v : x)))} etiqueta={t} />
              ))}
              {!confirmo[0] && <p className="text-etiqueta text-peligro">La cuenta de estudiante es necesaria para inscribirlo.</p>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Modal>
  );
}

/** Claves de acceso del aspirante (se muestran una sola vez). */
export function ModalCredenciales({ abierto, onCerrar, aspirante }: { abierto: boolean; onCerrar: () => void; aspirante: AspiranteDetalle }) {
  const gen = useCredenciales(aspirante._id);
  const [r, setR] = useState<{ username: string; password: string; expira_en: string } | null>(null);
  useEffect(() => {
    if (abierto) (setR(null), gen.reset());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);
  const tel = (aspirante.medios_contacto?.telefono ?? '').replace(/\D/g, '');
  const texto = r ? `Hola ${aspirante.nombre_completo.split(' ')[0]}, ya puedes continuar tu registro en Instituto Kairos. Folio ${aspirante.folio}. Usuario: ${r.username} · Contraseña temporal: ${r.password}` : '';
  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Claves de acceso del aspirante"
      descripcion="Con ellas entra al portal para llenar su solicitud y subir documentos."
      ancho={520}
      pie={
        r ? (
          <>
            <Button variante="secundario" onClick={() => navigator.clipboard.writeText(texto).then(() => avisar.exito('Mensaje copiado'))}>
              Copiar mensaje
            </Button>
            {tel && (
              <a href={`https://wa.me/${tel.length === 10 ? `52${tel}` : tel}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer" className="flex h-10 items-center rounded-control bg-marca-fuerte px-4 text-boton text-white">
                Enviar por WhatsApp
              </a>
            )}
          </>
        ) : (
          <>
            <Button variante="secundario" onClick={onCerrar}>
              Cancelar
            </Button>
            <Button cargando={gen.isPending} onClick={() => gen.mutate(undefined, { onSuccess: setR, onError: (e) => avisar.error('No se pudieron generar', (e as Error).message) })}>
              {aspirante.tiene_claves ? 'Generar nuevas claves' : 'Generar claves'}
            </Button>
          </>
        )
      }
    >
      {r ? (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-control border border-borde bg-sutil px-4 py-3">
              <p className="text-etiqueta text-texto-2">Usuario</p>
              <p className="font-mono text-subtitulo text-texto select-all">{r.username}</p>
            </div>
            <div className="rounded-control border border-borde bg-sutil px-4 py-3">
              <p className="text-etiqueta text-texto-2">Contraseña temporal</p>
              <p className="font-mono text-subtitulo text-texto select-all">{r.password}</p>
            </div>
          </div>
          <Alerta tipo="advertencia">Solo se muestran esta vez. Vencen el {formato.fechaLarga(r.expira_en)}.</Alerta>
        </motion.div>
      ) : (
        <p className="text-cuerpo text-texto-2">
          {aspirante.tiene_claves ? 'Este aspirante ya tiene claves. Si generas nuevas, las anteriores dejan de funcionar.' : 'Se generan un usuario y una contraseña temporal. Las podrás enviar por WhatsApp desde aquí.'}
        </p>
      )}
    </Modal>
  );
}

export function ModalRechazarSolicitud({ abierto, onCerrar, aspirante }: { abierto: boolean; onCerrar: () => void; aspirante: AspiranteDetalle }) {
  const rechazar = useRechazarSolicitud(aspirante._id);
  const [motivo, setMotivo] = useState('');
  useEffect(() => {
    if (abierto) setMotivo('');
  }, [abierto]);
  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Rechazar solicitud"
      descripcion="El aspirante podrá entrar a su portal para consultar el resultado y el motivo, pero ya no podrá modificar su solicitud. Esta acción queda en la bitácora."
      ancho={480}
      pie={
        <>
          <Button variante="secundario" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button
            variante="peligro"
            cargando={rechazar.isPending}
            disabled={motivo.trim().length < 3}
            onClick={() =>
              rechazar.mutate(motivo.trim(), {
                onSuccess: () => (avisar.info('Solicitud rechazada'), onCerrar()),
                onError: (e) => avisar.error('No se pudo rechazar', (e as Error).message),
              })
            }
          >
            Rechazar solicitud
          </Button>
        </>
      }
    >
      <label className="flex flex-col gap-2">
        <span className="text-cuerpo-fuerte text-texto">Motivo</span>
        <Textarea rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. No cumple con el certificado de secundaria" />
      </label>
    </Modal>
  );
}

/** RF07: poner la solicitud "en espera" o en un estado configurable, o regresarla al estado que dictan los documentos. */
export function ModalCambiarEstado({ abierto, onCerrar, aspirante }: { abierto: boolean; onCerrar: () => void; aspirante: AspiranteDetalle }) {
  const asignables = useEstadosAsignables();
  const cambiar = useCambiarEstadoSolicitud(aspirante._id);
  const manual = esEstadoManual(aspirante.solicitud.estado);
  const [estado, setEstado] = useState('');
  const [motivo, setMotivo] = useState('');
  useEffect(() => {
    if (abierto) (setEstado(''), setMotivo(''));
  }, [abierto]);
  const opciones = (asignables.data ?? []).filter((e) => e.clave !== aspirante.solicitud.estado);
  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Cambiar estado de la solicitud"
      descripcion="El aspirante verá el nuevo estado y su mensaje en su portal. El cambio queda en la bitácora."
      ancho={480}
      pie={
        <>
          <Button variante="secundario" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button
            cargando={cambiar.isPending}
            disabled={!estado || motivo.trim().length < 3}
            onClick={() =>
              cambiar.mutate(
                { estado, motivo: motivo.trim() },
                { onSuccess: () => (avisar.exito('Estado actualizado'), onCerrar()), onError: (e) => avisar.error('No se pudo cambiar el estado', (e as Error).message) }
              )
            }
          >
            Guardar
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-2">
          <span className="text-cuerpo-fuerte text-texto">Nuevo estado</span>
          <Select value={estado} onChange={(e) => setEstado(e.target.value)}>
            <option value="">Elige un estado</option>
            {manual && <option value="automatico">Volver al estado según sus documentos</option>}
            {opciones.map((e) => (
              <option key={e.clave} value={e.clave}>
                {e.nombre}
              </option>
            ))}
          </Select>
          <span className="text-etiqueta text-texto-2">Los estados personalizados se administran en Catálogos → Estados de admisión.</span>
        </label>
        <label className="flex flex-col gap-2">
          <span className="text-cuerpo-fuerte text-texto">Motivo</span>
          <Textarea rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. Sin lugares en el grupo; se le avisará en cuanto se libere uno" />
        </label>
      </div>
    </Modal>
  );
}
