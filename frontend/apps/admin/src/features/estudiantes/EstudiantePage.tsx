import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { motion } from 'motion/react';
import { ApiError, formato, type Corte } from '@kairos/api';
import { Alerta, Button, Card, Modal, Chip, EncabezadoPagina, EncabezadoTabla, EstadoError, MenuAcciones, Pagina, ProgressBar, Skeleton, avisar, cn, type EstadoChip } from '@kairos/ui';
import { nombreNivel } from '@/shared/escolar';
import { ModalRegistrarPago } from '@/features/pagos/components/ModalRegistrarPago';
import { useValidarPago } from '@/features/pagos/api';
import { ESTADO_ALUMNO, grupoHistorico, useFicha, useRestablecerPassword, type InscripcionFicha } from './api';
import { ModalCambiarGrupo } from './components/ModalCambiarGrupo';
import { ModalEgreso, ModalMovimiento } from './components/ModalMovimiento';
import { Caja, Dato, Foto, Identificador, domicilio, fechaNacimiento, telefono } from './components/Piezas';
import { ModalEditarExpediente } from './components/ModalEditarExpediente';
import { ModalAsignarGrupo } from './components/ModalAsignarGrupo';
import { imprimirKardex } from './kardex';

const DOC: Record<string, string> = { acta: 'Acta de nacimiento', curp: 'CURP impresa', certificado_secundaria: 'Certificado de secundaria', comprobante_domicilio: 'Comprobante de domicilio', fotografia: 'Fotografía', id_tutor: 'INE del tutor' };
const DOC_CHIP: Record<string, { t: string; c: EstadoChip }> = { aceptado: { t: 'Aceptado', c: 'exito' }, rechazado: { t: 'Rechazado', c: 'peligro' }, pendiente: { t: 'Pendiente', c: 'contorno' } };
const PAGO_CHIP: Record<string, { t: string; c: EstadoChip }> = { validado: { t: 'Pagado', c: 'exito' }, por_validar: { t: 'Por validar', c: 'info' }, rechazado: { t: 'Rechazado', c: 'peligro' }, pendiente: { t: 'En proceso', c: 'contorno' } };
const CORTES: Corte[] = ['parcial_1', 'parcial_2', 'parcial_3'];
const cal = (i: InscripcionFicha, c: Corte) => i.calificaciones.find((x) => x.corte === c && x.estado === 'publicada')?.calificacion ?? null;
const pesos = (n: number) => `${formato.dinero(n)} MXN`;

function estadoMateria(i: InscripcionFicha): { t: string; c: EstadoChip } {
  if (i.estado === 'aprobada') return { t: 'Aprobada', c: 'exito' };
  if (i.estado === 'reprobada') return { t: 'Reprobada', c: 'peligro' };
  if (i.estado === 'baja') return { t: 'Baja', c: 'neutro' };
  if (i.resumen?.riesgo === 'en_riesgo') return { t: 'En riesgo', c: 'peligro' };
  return i.calificaciones.some((x) => x.estado === 'publicada') ? { t: 'Aprobando', c: 'exito' } : { t: 'En curso', c: 'neutro' };
}

export default function EstudiantePage() {
  const { id = '' } = useParams();
  const navegar = useNavigate();
  const q = useFicha(id);
  const validar = useValidarPago();
  const [editar, setEditar] = useState<'personales' | 'contacto' | null>(null);
  const [pago, setPago] = useState(false);
  const [movimiento, setMovimiento] = useState(false);
  const [egreso, setEgreso] = useState(false);
  const [asignarGrupo, setAsignarGrupo] = useState(false);
  const [cambiarGrupo, setCambiarGrupo] = useState(false);
  const restablecer = useRestablecerPassword(id);
  const [claves, setClaves] = useState<{ username: string; password_temporal: string } | null>(null);
  const [confirmarClave, setConfirmarClave] = useState(false);

  const f = q.data;
  const a = f?.alumno;
  const periodoActual = a?.academico?.periodo_actual_id?._id;
  const actuales = useMemo(() => (f?.inscripciones ?? []).filter((i) => (periodoActual ? i.periodo_id?._id === periodoActual : i.estado === 'cursando')), [f, periodoActual]);
  const stats = useMemo(() => {
    const ins = f?.inscripciones ?? [];
    const proms = actuales.map((i) => i.resumen?.promedio_actual).filter((x): x is number => x != null);
    const asis = actuales.map((i) => i.resumen?.porcentaje_asistencia).filter((x): x is number => x != null);
    return {
      promedio: proms.length ? proms.reduce((x, y) => x + y, 0) / proms.length : null,
      asistencia: asis.length ? asis.reduce((x, y) => x + y, 0) / asis.length : null,
      aprobadas: ins.filter((i) => i.estado === 'aprobada').length,
      enCurso: ins.filter((i) => i.estado === 'cursando').length,
      riesgo: actuales.filter((i) => i.resumen?.riesgo === 'en_riesgo').length,
    };
  }, [f, actuales]);

  if (q.isError) return <Pagina><EstadoError mensaje={(q.error as ApiError)?.status === 404 ? 'Este estudiante no existe.' : undefined} onReintentar={() => q.refetch()} /></Pagina>;
  const docsOk = a?.documentos.filter((d) => d.estado === 'aceptado').length ?? 0;
  const nivel = a?.academico?.nivel_actual ?? 1;

  return (
    <Pagina>
      <EncabezadoPagina
        titulo={a ? a.nombre_completo : <Skeleton className="h-7 w-72" />}
        acciones={
          a && (
            <>
              <Button variante="secundario" onClick={() => navegar(-1)}>
                Volver
              </Button>
              <MenuAcciones
                opciones={[
                  ...(a.estado === 'estudiante' ? [{ texto: 'Cambiar de salón', onClick: () => setCambiarGrupo(true) }] : []),
                  { texto: 'Registrar pago', onClick: () => setPago(true) },
                  { texto: 'Descargar kárdex', onClick: () => f && !imprimirKardex(f) && avisar.error('Permite las ventanas emergentes para descargar el kárdex') },
                  ...(a.estado !== 'baja' ? [{ texto: 'Restablecer contraseña', onClick: () => setConfirmarClave(true) }] : []),
                  ...(a.estado !== 'egresado' ? [{ texto: a.estado === 'estudiante' ? 'Baja temporal o definitiva' : a.estado === 'baja' ? 'Reincorporar' : 'Reingreso o baja definitiva', onClick: () => setMovimiento(true) }] : []),
                  ...(a.estado === 'estudiante' ? [{ texto: 'Registrar egreso', onClick: () => setEgreso(true) }] : []),
                ]}
              />
            </>
          )
        }
      />

      {!f || !a ? (
        <div className="flex flex-col gap-6">
          <Skeleton className="h-[150px] rounded-tarjeta" />
          <div className="grid grid-cols-[1.25fr_1fr] gap-4">
            <Skeleton className="h-[250px] rounded-tarjeta" />
            <Skeleton className="h-[250px] rounded-tarjeta" />
          </div>
        </div>
      ) : (
        <>
          {a.estado === 'estudiante' && (!a.academico?.grupo_actual_id || grupoHistorico(a.academico.grupo_actual_id)) && (
            <Alerta tipo="advertencia">
              <span className="flex items-center justify-between gap-4">
                <span>
                  {a.academico?.grupo_actual_id
                    ? `Su grupo ${a.academico.grupo_actual_id.nombre} es de un periodo cerrado (${a.academico.grupo_actual_id.periodo_id?.nombre ?? 'histórico'}): no tiene salón actual.`
                    : 'Sin grupo: no está inscrito en ningún curso.'}
                </span>
                <Button tamano="sm" onClick={() => setAsignarGrupo(true)}>
                  Asignar grupo
                </Button>
              </span>
            </Alerta>
          )}
          {a.estado === 'baja' && <Alerta tipo="advertencia">Baja definitiva: no puede entrar al portal. Solo puede volver por reincorporación.</Alerta>}
          {(a.estado === 'baja_temporal' || a.estado === 'egresado') && (
            <Alerta tipo="info">{a.estado === 'egresado' ? `Egresado${a.egreso?.fecha ? ` el ${formato.fechaLarga(a.egreso.fecha)}` : ''}` : 'Baja temporal'}: solo puede consultar su expediente, calificaciones, pagos y avisos.</Alerta>
          )}
          <Card padding="p-6" className="flex items-center gap-6">
            <Foto alumno={a} />
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              <div className="flex gap-2">
                <Chip estado={ESTADO_ALUMNO[a.estado].c}>{ESTADO_ALUMNO[a.estado].t}</Chip>
                <Chip estado="neutro">{nombreNivel(a.academico?.nivel_actual) || 'Sin nivel'}</Chip>
                {a.academico?.grupo_actual_id && (
                  <Chip estado="neutro">
                    Grupo {a.academico.grupo_actual_id.nombre}
                    {grupoHistorico(a.academico.grupo_actual_id) ? ' (histórico)' : ''}
                  </Chip>
                )}
              </div>
              <div className="flex items-end gap-10">
                <Dato etiqueta="Matrícula" grande>
                  {a.matricula}
                </Dato>
                <Dato etiqueta="Edad" grande>
                  {a.edad}
                </Dato>
                <div className="flex max-w-[420px] flex-1 flex-col gap-2">
                  <p className="text-pequeno text-texto-2">Expediente</p>
                  <div className="flex items-center gap-3">
                    <ProgressBar valor={a.documentos.length ? (docsOk / a.documentos.length) * 100 : 0} className="flex-1" />
                    <span className="text-cuerpo-fuerte text-texto">
                      {docsOk}/{a.documentos.length}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-[1.25fr_1fr] items-start gap-4">
            <Card padding="p-6" className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="text-titulo-tarjeta text-texto">Datos personales</h2>
                <button type="button" className="text-cuerpo-fuerte text-marca-fuerte hover:underline" onClick={() => setEditar('personales')}>
                  Editar
                </button>
              </div>
              <Identificador etiqueta="Folio de inscripción" valor={a.folio} />
              <div className="flex flex-wrap gap-x-8 gap-y-3">
                <Dato etiqueta="Fecha de nacimiento">{fechaNacimiento(a.expediente?.fecha_nacimiento)}</Dato>
                <Dato etiqueta="Lugar de nacimiento">{a.expediente?.lugar_nacimiento}</Dato>
                <Dato etiqueta="Sexo">{a.expediente?.sexo === 'hombre' ? 'Hombre' : a.expediente?.sexo === 'mujer' ? 'Mujer' : '—'}</Dato>
              </div>
              <div>
                <p className="text-pequeno text-texto-2">Domicilio actual</p>
                <p className="text-cuerpo-fuerte text-texto">{domicilio(a)}</p>
              </div>
            </Card>
            <Card padding="p-6" className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="text-titulo-tarjeta text-texto">Medios de contacto</h2>
                <button type="button" className="text-cuerpo-fuerte text-marca-fuerte hover:underline" onClick={() => setEditar('contacto')}>
                  Editar
                </button>
              </div>
              <Caja etiqueta="Teléfono del alumno">{telefono(a.medios_contacto?.telefono)}</Caja>
              <Caja etiqueta="Correo electrónico">{a.medios_contacto?.email}</Caja>
              <Caja etiqueta="Contacto de emergencia">
                {a.contacto_emergencia?.nombre_completo ? `${a.contacto_emergencia.nombre_completo}${a.contacto_emergencia.parentesco ? ` (${a.contacto_emergencia.parentesco})` : ''} · ${telefono(a.contacto_emergencia.celular)}` : null}
              </Caja>
            </Card>
          </div>

          <div className="grid grid-cols-[1fr_1.6fr] items-start gap-4">
            <Card padding="p-6" className="flex flex-col">
              <div className="flex items-center justify-between pb-3">
                <h2 className="text-titulo-tarjeta text-texto">Documentos</h2>
                <span className="text-pequeno text-texto-2">
                  {docsOk} de {a.documentos.length} aceptados
                </span>
              </div>
              {a.documentos.map((d) => (
                <div key={d.tipo} className="flex items-center justify-between border-t border-borde py-3">
                  <span className="text-cuerpo text-texto">{DOC[d.tipo] ?? d.tipo}</span>
                  <Chip estado={DOC_CHIP[d.estado].c}>{DOC_CHIP[d.estado].t}</Chip>
                </div>
              ))}
            </Card>
            <Card padding="p-6" className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="text-titulo-tarjeta text-texto">Historial de pagos</h2>
                <button type="button" className="text-cuerpo-fuerte text-marca-fuerte hover:underline" onClick={() => setPago(true)}>
                  Registrar pago
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-[12px] bg-sidebar px-4 py-3.5">
                  <p className="text-etiqueta text-sobre-oscuro-tenue">Pagado en total</p>
                  <p className="text-[22px] leading-[1.3] font-semibold text-sobre-oscuro">{pesos(f.totales.pagado)}</p>
                </div>
                <div className={cn('rounded-[12px] px-4 py-3.5', f.totales.pendiente ? 'bg-advertencia-fondo' : 'bg-exito-fondo')}>
                  <p className={cn('text-etiqueta', f.totales.pendiente ? 'text-advertencia' : 'text-exito')}>Saldo pendiente</p>
                  <p className={cn('text-[22px] leading-[1.3] font-semibold', f.totales.pendiente ? 'text-advertencia' : 'text-exito')}>{pesos(f.totales.pendiente)}</p>
                </div>
              </div>
              <div className="overflow-hidden rounded-control border border-borde">
                <EncabezadoTabla className="px-3.5">
                  <p className="flex-1">Concepto</p>
                  <p className="w-[150px]">Fecha</p>
                  <p className="w-[120px]">Monto</p>
                  <p className="w-[90px] text-right">Estado</p>
                </EncabezadoTabla>
                {f.pagos.length === 0 ? (
                  <p className="px-4 py-6 text-center text-pequeno text-texto-2">Aún no hay pagos registrados.</p>
                ) : (
                  f.pagos.slice(0, 8).map((p) => {
                    const desc = p.cargos.map((c) => f.cargos.find((x) => x._id === (typeof c.cargo_id === 'string' ? c.cargo_id : c.cargo_id._id))?.descripcion.split(' · ')[0]).filter(Boolean);
                    return (
                      <div key={p._id} className="flex items-center gap-4 border-b border-borde px-3.5 py-2.5 last:border-0">
                        <p className="min-w-0 flex-1 truncate text-cuerpo text-texto">{desc[0] ?? 'Pago'}{desc.length > 1 && ` +${desc.length - 1}`}</p>
                        <p className="w-[150px] text-cuerpo text-texto">{formato.fechaLarga(p.fecha_pago).replace(/ de /g, ' ')}</p>
                        <p className="w-[120px] text-cuerpo text-texto">{pesos(p.monto)}</p>
                        <div className="flex w-[90px] justify-end">
                          {p.estado === 'por_validar' ? (
                            <Button tamano="sm" cargando={validar.isPending && validar.variables === p._id} onClick={() => validar.mutate(p._id, { onSuccess: () => avisar.exito('Pago validado'), onError: (e) => avisar.error('No se pudo validar', (e as Error).message) })}>
                              Validar
                            </Button>
                          ) : (
                            <Chip estado={PAGO_CHIP[p.estado].c}>{PAGO_CHIP[p.estado].t}</Chip>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </Card>
          </div>

          <Card padding="" className="overflow-hidden">
            <div className="flex items-center justify-between px-6 py-5">
              <h2 className="text-titulo-tarjeta text-texto">Historial académico en Kairos</h2>
              <button type="button" className="text-cuerpo-fuerte text-marca-fuerte hover:underline" onClick={() => !imprimirKardex(f) && avisar.error('Permite las ventanas emergentes para descargar el kárdex')}>
                Descargar kárdex (PDF)
              </button>
            </div>
            <div className="grid grid-cols-5 border-y border-borde">
              {[
                ['Promedio general', stats.promedio?.toFixed(1) ?? '—', 'Periodo actual'],
                ['Asistencia', stats.asistencia != null ? `${Math.round(stats.asistencia)}%` : '—', 'Periodo actual'],
                ['Materias aprobadas', `${stats.aprobadas}`, `${stats.enCurso} en curso`],
                ['Avance del plan', `${nivel} de 6`, 'periodos'],
                ['Alertas', `${stats.riesgo}`, stats.riesgo ? 'Materias en riesgo' : 'Sin materias en riesgo'],
              ].map(([t, v, n], i) => (
                <div key={t} className={cn('px-6 py-4', i > 0 && 'border-l border-borde')}>
                  <p className="text-pequeno text-texto-2">{t}</p>
                  <p className={cn('text-[22px] leading-[1.3] font-semibold', t === 'Alertas' && stats.riesgo ? 'text-peligro' : t === 'Alertas' ? 'text-exito' : 'text-texto')}>{v}</p>
                  <p className="text-etiqueta text-texto-2">{n}</p>
                </div>
              ))}
            </div>
            <div className="flex items-start gap-4 px-6 pt-5">
              <p className="pt-0.5 text-cuerpo-fuerte text-texto">Trayectoria</p>
              <div className="grid flex-1 grid-cols-6 gap-2">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="flex flex-col gap-1.5">
                    <div className="h-1.5 overflow-hidden rounded-full bg-pista">
                      <motion.div className="h-full bg-marca" initial={{ width: 0 }} animate={{ width: n < nivel ? '100%' : n === nivel ? '100%' : 0 }} transition={{ delay: 0.1 * n }} />
                    </div>
                    <span className="flex items-center gap-1.5 text-etiqueta text-texto-2">
                      {['', '1.er', '2.º', '3.er', '4.º', '5.º', '6.º'][n]}
                      {n === nivel && a.estado === 'estudiante' && <Chip estado="info">En curso</Chip>}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-3 px-6 pt-5 pb-3">
              <h3 className="text-subtitulo text-texto">{a.academico?.periodo_actual_id?.nombre ?? 'Periodo actual'}</h3>
              {stats.promedio != null && <Chip estado="neutro">Promedio {stats.promedio.toFixed(1)}</Chip>}
            </div>
            <EncabezadoTabla className="px-6">
              <p className="flex-1">Materia</p>
              <p className="w-[190px]">Docente</p>
              {CORTES.map((c, i) => (
                <p key={c} className="w-[80px] text-center">
                  Parcial {i + 1}
                </p>
              ))}
              <p className="w-[90px] text-center">Asistencia</p>
              <p className="w-[100px] text-right">Estado</p>
            </EncabezadoTabla>
            {actuales.length === 0 ? (
              <p className="px-6 py-8 text-center text-pequeno text-texto-2">Aún no está inscrito en materias de este periodo.</p>
            ) : (
              actuales.map((i) => {
                const est = estadoMateria(i);
                return (
                  <div key={i._id} className="flex items-center gap-4 border-b border-borde px-6 py-3 last:border-0">
                    <p className="min-w-0 flex-1 truncate text-cuerpo text-texto">{i.curso_id?.materia_id?.nombre}</p>
                    <p className="w-[190px] truncate text-cuerpo text-texto">{i.curso_id?.docente_id?.nombre_completo ?? '—'}</p>
                    {CORTES.map((c) => {
                      const v = cal(i, c);
                      return (
                        <p key={c} className={cn('w-[80px] text-center text-cuerpo-fuerte', v != null && v < 6 ? 'text-peligro' : 'text-texto')}>
                          {v?.toFixed(1) ?? '—'}
                        </p>
                      );
                    })}
                    <p className="w-[90px] text-center text-cuerpo text-texto">{i.resumen?.porcentaje_asistencia != null ? `${Math.round(i.resumen.porcentaje_asistencia)}%` : '—'}</p>
                    <div className="flex w-[100px] justify-end">
                      <Chip estado={est.c}>{est.t}</Chip>
                    </div>
                  </div>
                );
              })
            )}
            <p className="bg-sutil px-6 py-3 text-etiqueta text-texto-2">Los periodos cerrados aparecen en el kárdex con su calificación final, extraordinarios y observaciones de los docentes.</p>
          </Card>

          {editar && <ModalEditarExpediente abierto onCerrar={() => setEditar(null)} seccion={editar} alumno={a} />}
          <ModalRegistrarPago abierto={pago} onCerrar={() => setPago(false)} alumnoInicial={{ _id: a._id, nombre_completo: a.nombre_completo, matricula: a.matricula }} />
          <ModalCambiarGrupo abierto={cambiarGrupo} onCerrar={() => setCambiarGrupo(false)} alumno={a} />
          <ModalAsignarGrupo
            abierto={asignarGrupo}
            onCerrar={() => setAsignarGrupo(false)}
            alumnos={[{ _id: a._id, nombre_completo: a.nombre_completo, matricula: a.matricula, nivel: a.academico?.nivel_actual }]}
          />
          <ModalMovimiento abierto={movimiento} onCerrar={() => setMovimiento(false)} alumnoId={a._id} estado={a.estado} />
          <ModalEgreso abierto={egreso} onCerrar={() => setEgreso(false)} alumnoId={a._id} />
          <Modal
            abierto={confirmarClave}
            onCerrar={() => setConfirmarClave(false)}
            titulo="¿Restablecer contraseña?"
            descripcion="Se genera una contraseña temporal y se cierran todas sus sesiones. Deberá cambiarla al entrar."
            ancho={460}
            pie={
              <>
                <Button variante="secundario" onClick={() => setConfirmarClave(false)}>
                  Cancelar
                </Button>
                <Button
                  cargando={restablecer.isPending}
                  onClick={() =>
                    restablecer.mutate(undefined, {
                      onSuccess: (r) => (setConfirmarClave(false), setClaves(r)),
                      onError: (e) => avisar.error('No se pudo restablecer', (e as Error).message),
                    })
                  }
                >
                  Restablecer
                </Button>
              </>
            }
          />
          <Modal
            abierto={!!claves}
            onCerrar={() => setClaves(null)}
            titulo="Contraseña temporal"
            descripcion="Compártela solo con el estudiante (por ejemplo, por WhatsApp a su número registrado). No se vuelve a mostrar."
            ancho={460}
            pie={<Button onClick={() => setClaves(null)}>Listo</Button>}
          >
            {claves && (
              <div className="flex flex-col gap-3">
                <div>
                  <p className="text-pequeno text-texto-2">Usuario</p>
                  <p className="font-mono text-subtitulo text-texto select-all">{claves.username}</p>
                </div>
                <div>
                  <p className="text-pequeno text-texto-2">Contraseña temporal</p>
                  <p className="rounded-control border border-borde bg-sutil px-4 py-3 font-mono text-subtitulo text-texto select-all">{claves.password_temporal}</p>
                </div>
              </div>
            )}
          </Modal>
        </>
      )}
    </Pagina>
  );
}
