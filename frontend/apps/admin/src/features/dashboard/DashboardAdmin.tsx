import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { motion } from 'motion/react';
import { formato } from '@kairos/api';
import { Button, Card, CardHeader, EncabezadoPagina, Escalonado, EstadoError, KpiCard, NumeroAnimado, Pagina, ProgressBar, Select, Skeleton, avisar, cn, escalonado } from '@kairos/ui';
import { useRecordatorio, useResumen, type ResumenNegocio } from './api';
import { GraficaIngresos, nombreMes } from './Grafica';

const METODO = { en_linea: 'Plataforma', transferencia: 'Transferencia', efectivo: 'Efectivo en caja' } as const;

function Delta({ valor, sufijo = ' %', invertir }: { valor: number; sufijo?: string; invertir?: boolean }) {
  const bueno = invertir ? valor <= 0 : valor >= 0;
  return (
    <span className={cn('inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-chip', bueno ? 'bg-exito-fondo text-exito' : 'bg-peligro-fondo text-peligro')}>
      <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden className={valor < 0 ? 'rotate-180' : ''}>
        <path d="M2.5 6.2L5 3.7l2.5 2.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {Math.abs(valor).toLocaleString('es-MX', { maximumFractionDigits: 1 })}
      {sufijo}
    </span>
  );
}

const ultimosMeses = () => {
  const hoy = new Date();
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
};

function exportarCsv(r: ResumenNegocio) {
  const filas: (string | number | null)[][] = [
    ['Resumen del negocio', nombreMes(r.mes, true), r.mes.slice(0, 4)],
    [],
    ['Indicador', 'Valor'],
    ['Ingresos del mes', r.kpis.ingresos_mes],
    ['Variación vs. mes anterior (%)', r.kpis.ingresos_variacion],
    ['Por cobrar', r.kpis.por_cobrar],
    ['Alumnos con saldo', r.kpis.por_cobrar_alumnos],
    ['Morosidad > 30 días (%)', r.kpis.morosidad],
    ['Monto en morosidad', r.kpis.morosidad_monto],
    ['Matrícula activa', r.kpis.matricula_activa],
    ['Alumnos nuevos del ciclo', r.kpis.nuevos_ciclo],
    [],
    ['Mes', 'Ingresos cobrados'],
    ...r.ingresos_por_mes.map((m) => [m.mes, m.total]),
    [],
    ['Método', 'Monto', '%'],
    ...r.cobranza_por_metodo.map((m) => [METODO[m.metodo], m.total, m.porcentaje]),
    [],
    ['Adeudos > 30 días', 'Grupo', 'Monto', 'Días'],
    ...r.adeudos.top.map((a) => [a.nombre_completo, a.grupo, a.total, a.dias]),
  ];
  const csv = '﻿' + filas.map((f) => f.map((c) => (c == null ? '' : `"${String(c).replace(/"/g, '""')}"`)).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `kairos-resumen-${r.mes}.csv` });
  a.click();
  URL.revokeObjectURL(url);
  avisar.exito('Reporte descargado', 'Lo puedes abrir en Excel.');
}

function Pendiente({ texto, n, to, tono }: { texto: string; n: number; to: string; tono: string }) {
  return (
    <Link to={to} className="group flex items-center gap-3 border-t border-borde py-3 transition-colors hover:bg-sutil/60">
      <span className="flex-1 text-cuerpo text-texto">{texto}</span>
      <span className={cn('min-w-7 rounded-full px-2 py-0.5 text-center text-chip', n ? tono : 'bg-neutro-fondo text-neutro')}>{n}</span>
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden className="text-texto-2 transition-transform group-hover:translate-x-0.5">
        <path d="M3 7h8m0 0L8 4m3 3L8 10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </Link>
  );
}

function Indicador({ titulo, nota, valor, peligro }: { titulo: string; nota: string; valor: ReactNode; peligro?: boolean }) {
  return (
    <div className="flex items-center justify-between border-t border-borde py-3.5 first:border-0 first:pt-0">
      <div>
        <p className="text-pequeno text-texto-2">{titulo}</p>
        <p className="text-etiqueta text-texto-2">{nota}</p>
      </div>
      <p className={cn('text-[22px] leading-[1.2] font-semibold', peligro ? 'text-peligro' : 'text-texto')}>{valor}</p>
    </div>
  );
}

function insights(r: ResumenNegocio) {
  const lista: { titulo: string; texto: string; tono: string }[] = [];
  const mes = nombreMes(r.mes, true);
  if (r.kpis.ingresos_variacion != null) {
    const sube = r.kpis.ingresos_variacion >= 0;
    lista.push({
      titulo: sube ? 'Cobranza adelantada' : 'Cobranza por debajo',
      texto: `${mes} lleva ${formato.dinero(r.kpis.ingresos_mes)} cobrado, ${Math.abs(r.kpis.ingresos_variacion).toFixed(1)} % ${sube ? 'más' : 'menos'} que el mes anterior.`,
      tono: sube ? 'bg-exito-fondo text-exito' : 'bg-advertencia-fondo text-advertencia',
    });
  }
  if (r.adeudos.total_alumnos > 0)
    lista.push({
      titulo: 'Retrasos concentrados',
      texto: `${r.adeudos.total_alumnos} alumnos deben ${formato.dinero(r.kpis.morosidad_monto)} con más de 30 días de atraso. Un recordatorio 3 días antes del vencimiento ayuda a reducirlo.`,
      tono: 'bg-advertencia-fondo text-advertencia',
    });
  if (r.embudo.iniciados > 0)
    lista.push({
      titulo: 'Admisión del ciclo',
      texto: `Conversión de ${Math.round((r.embudo.aceptados / r.embudo.iniciados) * 100)} % (registro → aceptado). ${r.pendientes.documentos_por_revisar} documentos esperan revisión.`,
      tono: 'bg-info-fondo text-info',
    });
  const ult = r.ingresos_por_mes.slice(-4, -1).filter((m) => m.total > 0);
  if (ult.length) {
    const prom = ult.reduce((s, m) => s + m.total, 0) / ult.length;
    const sig = new Date(Number(r.mes.slice(0, 4)), Number(r.mes.slice(5)), 1);
    lista.push({
      titulo: `Proyección de ${sig.toLocaleDateString('es-MX', { month: 'long' })}`,
      texto: `${formato.dinero(Math.round(prom / 1000) * 1000)} MXN esperados con el promedio de los últimos ${ult.length} meses.`,
      tono: 'bg-neutro-fondo text-neutro',
    });
  }
  return lista;
}

function Cargando() {
  return (
    <>
      <div className="grid grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[122px] rounded-tarjeta" />
        ))}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_358px] gap-4">
        <Skeleton className="h-[392px] rounded-tarjeta" />
        <div className="flex flex-col gap-4">
          <Skeleton className="h-[210px] rounded-tarjeta" />
          <Skeleton className="h-[250px] rounded-tarjeta" />
        </div>
      </div>
    </>
  );
}

export default function DashboardAdmin() {
  const meses = useMemo(ultimosMeses, []);
  const [mes, setMes] = useState(meses[0]);
  const q = useResumen(mes);
  const recordatorio = useRecordatorio();
  const r = q.data;
  const actualizado = r ? new Date(r.actualizado) : null;

  return (
    <Pagina>
      <EncabezadoPagina
        titulo="Resumen del negocio"
        subtitulo={actualizado ? `Datos al ${formato.fecha(actualizado)} ${actualizado.getFullYear()} · se actualiza cada hora` : 'Cargando datos…'}
        acciones={
          <div className="flex items-center gap-3">
            <div className="relative w-[180px]">
              <svg className="pointer-events-none absolute top-1/2 left-3.5 z-10 -translate-y-1/2" width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
                <rect x="2" y="3" width="12" height="11" rx="2" stroke="#1F2421" strokeWidth="1.3" />
                <path d="M2 6.5h12M5.5 1.8v2.4M10.5 1.8v2.4" stroke="#1F2421" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
              <Select aria-label="Mes" value={mes} onChange={(e) => setMes(e.target.value)} className="pl-10">
                {meses.map((m) => (
                  <option key={m} value={m}>
                    {nombreMes(m, true)} {m.slice(0, 4)}
                  </option>
                ))}
              </Select>
            </div>
            <Button variante="secundario" tamano="lg" disabled={!r} onClick={() => r && exportarCsv(r)}>
              Exportar reporte
            </Button>
          </div>
        }
      />
      {q.isPending ? (
        <Cargando />
      ) : q.isError || !r ? (
        <EstadoError onReintentar={() => q.refetch()} />
      ) : (
        <motion.div initial="inicial" animate="visible" variants={escalonado} style={{ opacity: q.isFetching ? 0.6 : 1, transition: 'opacity 0.2s' }} className="flex flex-col gap-6">
          <Escalonado className="grid grid-cols-4 gap-4">
            <KpiCard
              etiqueta="Ingresos del mes"
              valor={<NumeroAnimado valor={r.kpis.ingresos_mes} formato={(n) => formato.dinero(n)} />}
              nota={r.kpis.ingresos_variacion != null ? <><Delta valor={r.kpis.ingresos_variacion} /> vs. {nombreMes(meses[meses.indexOf(mes) + 1] ?? mes, true).toLowerCase()}</> : 'Sin mes anterior para comparar'}
            />
            <KpiCard
              etiqueta="Por cobrar"
              valor={<NumeroAnimado valor={r.kpis.por_cobrar} formato={(n) => formato.dinero(n)} />}
              nota={`${r.kpis.por_cobrar_alumnos} alumnos${r.kpis.proximo_vencimiento ? ` · vence el ${formato.fecha(r.kpis.proximo_vencimiento)}` : ''}`}
            />
            <KpiCard
              etiqueta="Morosidad > 30 días"
              valor={r.kpis.morosidad != null ? `${r.kpis.morosidad.toLocaleString('es-MX', { maximumFractionDigits: 1 })} %` : '—'}
              nota={<span className={r.kpis.morosidad_monto ? 'font-semibold text-peligro' : ''}>{formato.dinero(r.kpis.morosidad_monto)} MXN</span>}
            />
            <KpiCard
              etiqueta="Matrícula activa"
              valor={r.kpis.matricula_activa}
              nota={<><Delta valor={r.kpis.nuevos_ciclo} sufijo="" /> alumnos nuevos este ciclo</>}
            />
          </Escalonado>

          <div className="grid grid-cols-[minmax(0,1fr)_358px] items-start gap-4">
            <Card padding="p-6" className="flex flex-col gap-5">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-titulo-tarjeta text-texto">Ingresos cobrados por mes</h2>
                  <p className="text-pequeno text-texto-2">Colegiaturas, inscripciones y otros pagos · MXN</p>
                </div>
                <div className="flex items-center gap-4 text-etiqueta text-texto-2">
                  <span className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-[3px] bg-marca" /> Cobrado
                  </span>
                  {r.meta_mensual != null && (
                    <span className="flex items-center gap-1.5">
                      <span className="h-0.5 w-3.5 bg-texto-2" /> Meta mensual
                    </span>
                  )}
                </div>
              </div>
              <GraficaIngresos datos={r.ingresos_por_mes} meta={r.meta_mensual} />
              <p className="rounded-control bg-sutil px-3 py-2.5 text-pequeno text-texto">
                {(() => {
                  const max = r.ingresos_por_mes.reduce((a, b) => (b.total > a.total ? b : a));
                  const meta = r.meta_mensual;
                  const actual = r.kpis.ingresos_mes;
                  return `${nombreMes(max.mes, true)} es el mes con más ingresos del periodo (${formato.dinero(max.total)}).${meta ? (actual >= meta ? ` ${nombreMes(r.mes, true)} ya superó la meta mensual.` : ` A ${nombreMes(r.mes, true).toLowerCase()} le faltan ${formato.dinero(meta - actual)} para la meta.`) : ''}`;
                })()}
              </p>
            </Card>
            <div className="flex flex-col gap-4">
              <Card padding="p-6" className="flex flex-col gap-4">
                <h2 className="text-titulo-tarjeta text-texto">Cobranza por método</h2>
                {r.cobranza_por_metodo.map((m) => (
                  <div key={m.metodo} className="flex flex-col gap-2">
                    <div className="flex justify-between text-pequeno">
                      <span className="text-texto">{METODO[m.metodo]}</span>
                      <span className="font-semibold text-texto">
                        {formato.dinero(m.total)} · {Math.round(m.porcentaje)} %
                      </span>
                    </div>
                    <ProgressBar valor={m.porcentaje} />
                  </div>
                ))}
              </Card>
              <Card padding="p-6" className="flex flex-col">
                <h2 className="pb-3 text-titulo-tarjeta text-texto">Pendientes de hoy</h2>
                <Pendiente texto="Transferencias por validar" n={r.pendientes.pagos_por_validar} to="/pagos?estado=por_validar" tono="bg-advertencia-fondo text-advertencia" />
                <Pendiente texto="Documentos de aspirantes" n={r.pendientes.documentos_por_revisar} to="/aspirantes?estado=en_revision" tono="bg-advertencia-fondo text-advertencia" />
                <Pendiente texto="Cursos sin docente" n={r.pendientes.cursos_sin_docente} to="/cursos?sin_docente=1" tono="bg-peligro-fondo text-peligro" />
                <Pendiente texto="Avisos que vencen esta semana" n={r.pendientes.avisos_por_vencer} to="/avisos" tono="bg-neutro-fondo text-neutro" />
              </Card>
            </div>
          </div>

          <div className="grid grid-cols-[minmax(0,386fr)_minmax(0,386fr)_minmax(0,298fr)] items-start gap-4">
            <Card padding="p-6" className="flex flex-col gap-4">
              <CardHeader titulo="Embudo de admisión" accion={<Link to="/aspirantes" className="text-cuerpo-fuerte text-marca-fuerte hover:underline">Ver aspirantes</Link>} />
              <p className="-mt-1 text-pequeno text-texto-2">
                Ciclo {r.ciclo ?? 'actual'} · conversión total {r.embudo.iniciados ? Math.round((r.embudo.pagaron_inscripcion / r.embudo.iniciados) * 100) : 0} %
              </p>
              {(
                [
                  ['Registros iniciados', r.embudo.iniciados],
                  ['Solicitudes enviadas', r.embudo.enviadas],
                  ['Documentos completos', r.embudo.completos],
                  ['Aceptados', r.embudo.aceptados],
                  ['Pagaron inscripción', r.embudo.pagaron_inscripcion],
                ] as const
              ).map(([t, n]) => (
                <div key={t} className="flex flex-col gap-2">
                  <div className="flex justify-between text-pequeno">
                    <span className="text-texto">{t}</span>
                    <span className="font-semibold text-texto">{n}</span>
                  </div>
                  <ProgressBar valor={r.embudo.iniciados ? (n / r.embudo.iniciados) * 100 : 0} />
                </div>
              ))}
            </Card>

            <Card padding="p-6" className="flex flex-col">
              <CardHeader titulo="Adeudos de más de 30 días" accion={<Link to="/pagos?filtro=vencidos" className="text-cuerpo-fuerte whitespace-nowrap text-marca-fuerte hover:underline">Ver en Pagos</Link>} />
              {r.adeudos.top.length === 0 ? (
                <p className="py-8 text-center text-cuerpo text-texto-2">Nadie tiene adeudos de más de 30 días. 🎉</p>
              ) : (
                r.adeudos.top.map((a) => (
                  <Link key={a.alumno_id} to={`/estudiantes/${a.alumno_id}`} className="flex items-start justify-between gap-3 border-b border-borde py-3.5 transition-colors last:border-0 hover:bg-sutil/60">
                    <div className="min-w-0">
                      <p className="truncate text-cuerpo-fuerte text-texto">{a.nombre_completo}</p>
                      <p className="text-etiqueta text-texto-2">{[a.grupo, a.concepto].filter(Boolean).join(' · ')}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-cuerpo-fuerte text-texto">{formato.dinero(a.total)}</p>
                      <p className="text-etiqueta text-peligro">{a.dias} días</p>
                    </div>
                  </Link>
                ))
              )}
              {r.adeudos.total_alumnos > 0 && (
                <Button
                  variante="secundario"
                  tamano="lg"
                  className="mt-3 w-full"
                  cargando={recordatorio.isPending}
                  onClick={() =>
                    recordatorio.mutate(undefined, {
                      onSuccess: (x) => avisar.exito('Recordatorios enviados', `Se avisó a ${x.enviados} alumnos por correo y WhatsApp.`),
                      onError: (e) => avisar.error('No se pudieron enviar', (e as Error).message),
                    })
                  }
                >
                  Enviar recordatorio a los {r.adeudos.total_alumnos}
                </Button>
              )}
            </Card>

            <Card padding="p-6" className="flex flex-col gap-4">
              <h2 className="text-titulo-tarjeta text-texto">Salud académica</h2>
              <div>
                <Indicador titulo="Promedio general" nota="Periodo activo" valor={r.salud.promedio_general?.toFixed(1) ?? '—'} />
                <Indicador titulo="Alumnos en riesgo" nota={`${r.salud.porcentaje_riesgo?.toFixed(1) ?? 0} % de la matrícula`} valor={r.salud.alumnos_en_riesgo} peligro={r.salud.alumnos_en_riesgo > 0} />
                <Indicador titulo="Retención del ciclo" nota={`${r.salud.bajas} bajas`} valor={r.salud.retencion != null ? `${Math.round(r.salud.retencion)} %` : '—'} />
                <Indicador titulo="Asistencia promedio" nota="Periodo activo" valor={r.salud.asistencia_promedio != null ? `${Math.round(r.salud.asistencia_promedio)} %` : '—'} />
              </div>
            </Card>
          </div>

          {insights(r).length > 0 && (
            <Card padding="p-6" className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-titulo-tarjeta text-texto">
                  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
                    <path d="M9 1.5v3M9 13.5v3M1.5 9h3M13.5 9h3M3.7 3.7l2.1 2.1M12.2 12.2l2.1 2.1M3.7 14.3l2.1-2.1M12.2 5.8l2.1-2.1" stroke="#159A72" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                  Insights automáticos
                </h2>
                <p className="text-pequeno text-texto-2">Calculados con pagos, inscripciones y calificaciones</p>
              </div>
              <div className="grid grid-cols-4 gap-3">
                {insights(r).map((x, i) => (
                  <motion.div key={x.titulo} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.08 }} className={cn('flex flex-col gap-2 rounded-[12px] p-4', x.tono)}>
                    <p className="text-cuerpo-fuerte">{x.titulo}</p>
                    <p className="text-pequeno opacity-90">{x.texto}</p>
                  </motion.div>
                ))}
              </div>
            </Card>
          )}
        </motion.div>
      )}
    </Pagina>
  );
}
