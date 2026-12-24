import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import {
  Button,
  Card,
  CardHeader,
  Chip,
  EncabezadoPagina,
  Escalonado,
  EstadoError,
  FilaLista,
  KpiCard,
  Pagina,
  ProgressBar,
  Skeleton,
  SkeletonCard,
  TextoAccion,
  iconoCampanaInfo,
  iconoCampanaNeutro,
  iconoFlechaArriba,
  type EstadoChip,
} from '@kairos/ui';
import { formato, abrirEnlace, esEnlaceSeguro } from '@kairos/api';
import { useSesion } from '@/features/auth/hooks';
import { useMisCursos } from '@/features/materias/api';
import { useMisActividades, type ActividadCalendario } from '@/features/calendario/api';
import { useMisCargos } from '@/features/pagos/api';
import { useMisAvisos } from '@/features/avisos/api';
import { useExpediente } from '@/features/expediente/api';
import { clasesDelDia, diaDeHoy, minutosDe, nombrePeriodo, primerNombre, ultimoPublicado, NOMBRE_CORTE } from '@/shared/escolar';

// Fecha estable (por día) para que la clave de la consulta no cambie en cada render
const ayer = () => new Date(Date.now() - 86400000).toISOString().slice(0, 10);

const ESTADO_ACTIVIDAD: Record<string, { texto: string; chip: EstadoChip }> = {
  pendiente: { texto: 'Sin entregar', chip: 'advertencia' },
  en_curso: { texto: 'En curso', chip: 'info' },
  entregada: { texto: 'Entregado', chip: 'info' },
  calificada: { texto: 'Calificado', chip: 'exito' },
  sin_entregar: { texto: 'No entregado', chip: 'peligro' },
};

export default function DashboardPage() {
  const { data: perfil } = useSesion();
  const expediente = useExpediente();
  const cursos = useMisCursos();
  const actividades = useMisActividades({ desde: ayer() });
  const cargos = useMisCargos();
  const avisos = useMisAvisos();

  const grupo = expediente.data?.academico?.grupo_actual_id;
  const subtitulo = grupo ? `${nombrePeriodo(grupo.nivel)} · Grupo ${grupo.nombre}` : undefined;

  return (
    <Pagina>
      <EncabezadoPagina titulo="Hola, " resaltado={primerNombre(perfil?.nombre_completo)} subtitulo={subtitulo ?? <Skeleton className="h-4 w-48" />} />
      <Escalonado className="flex flex-col gap-6">
        <FilaKpis cursos={cursos} actividades={actividades} cargos={cargos} />
        <div className="flex items-start gap-4">
          <ClaseDeHoy cursos={cursos} />
          <EntregasYExamenes actividades={actividades} />
        </div>
        <div className="flex items-start gap-4">
          <MisCalificaciones cursos={cursos} />
          <TarjetaPagos cargos={cargos} />
        </div>
        <AvisosRecientes avisos={avisos} />
      </Escalonado>
    </Pagina>
  );
}

type Q<T> = { data?: T; isPending: boolean; isError: boolean; refetch: () => unknown };

function FilaKpis({ cursos, actividades, cargos }: { cursos: ReturnType<typeof useMisCursos>; actividades: ReturnType<typeof useMisActividades>; cargos: ReturnType<typeof useMisCargos> }) {
  const kpi = useMemo(() => {
    const ins = cursos.data ?? [];
    const proms = ins.map((i) => i.resumen.promedio_actual).filter((v): v is number => v != null);
    const promedio = proms.length ? proms.reduce((a, b) => a + b, 0) / proms.length : null;
    // Variación: promedio del último corte publicado vs. el anterior
    const porCorte = ins.map((i) => ultimoPublicado(i.calificaciones));
    const ult = porCorte.map((c) => c[0]?.calificacion).filter((v): v is number => v != null);
    const ant = porCorte.map((c) => c[1]?.calificacion).filter((v): v is number => v != null);
    const corteAnterior = porCorte.find((c) => c[1])?.[1]?.corte;
    const delta = ult.length && ant.length ? ult.reduce((a, b) => a + b, 0) / ult.length - ant.reduce((a, b) => a + b, 0) / ant.length : null;
    const asis = ins.map((i) => i.resumen.porcentaje_asistencia).filter((v): v is number => v != null);
    const asistencia = asis.length ? Math.round(asis.reduce((a, b) => a + b, 0) / asis.length) : null;

    const proxima = (actividades.data ?? [])
      .filter((a) => a.mi_estado === 'pendiente' && new Date(a.fecha_limite) >= new Date())
      .sort((a, b) => +new Date(a.fecha_limite) - +new Date(b.fecha_limite))[0];
    const pago = (cargos.data ?? [])
      .filter((c) => ['pendiente', 'vencido'].includes(c.estado))
      .sort((a, b) => +new Date(a.fecha_vencimiento) - +new Date(b.fecha_vencimiento))[0];
    return { promedio, delta, corteAnterior, asistencia, proxima, pago };
  }, [cursos.data, actividades.data, cargos.data]);

  if (cursos.isPending || actividades.isPending || cargos.isPending) {
    return (
      <div className="flex gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-1 flex-col gap-2.5 rounded-tarjeta border border-borde bg-superficie p-5 shadow-tarjeta">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-8 w-20" />
            <Skeleton className="h-3 w-28" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="flex gap-4">
      <KpiCard
        etiqueta="Promedio actual"
        valor={kpi.promedio != null ? Number(kpi.promedio.toFixed(1)) : '—'}
        nota={
          kpi.delta != null && kpi.corteAnterior ? (
            <>
              <span className={`flex items-center gap-0.5 rounded-full py-0.5 pr-2 pl-1.5 text-chip ${kpi.delta >= 0 ? 'bg-exito-fondo text-exito' : 'bg-peligro-fondo text-peligro'}`}>
                <img src={iconoFlechaArriba} width={12} height={12} alt="" className={kpi.delta < 0 ? 'rotate-180' : ''} />
                {Math.abs(kpi.delta).toFixed(1)}
              </span>
              <span>vs. {NOMBRE_CORTE[kpi.corteAnterior].toLowerCase()}</span>
            </>
          ) : (
            'Aún sin calificaciones publicadas'
          )
        }
      />
      <KpiCard
        etiqueta="Próxima entrega"
        valor={kpi.proxima ? formato.diaCorto(kpi.proxima.fecha_limite) : 'Al día'}
        nota={kpi.proxima ? `${kpi.proxima.titulo} · ${formato.hora(kpi.proxima.fecha_limite)}` : 'No tienes entregas pendientes'}
      />
      <KpiCard
        etiqueta="Próximo pago"
        valor={kpi.pago ? formato.dinero(kpi.pago.saldo) : '$0'}
        nota={kpi.pago ? `${kpi.pago.descripcion.split(' ')[0]} · vence ${formato.fecha(kpi.pago.fecha_vencimiento)}` : 'Estás al corriente'}
      />
      <KpiCard
        etiqueta="Asistencia"
        valor={kpi.asistencia != null ? `${kpi.asistencia} %` : '—'}
        nota={kpi.asistencia == null ? 'Sin sesiones registradas' : kpi.asistencia >= 90 ? '¡Sigue así!' : kpi.asistencia >= 80 ? 'Vas bien' : 'Cuida tus faltas'}
      />
    </div>
  );
}

function ClaseDeHoy({ cursos }: { cursos: Q<NonNullable<ReturnType<typeof useMisCursos>['data']>> }) {
  const datos = useMemo(() => {
    const hoy = clasesDelDia((cursos.data ?? []).map((i) => i.curso_id), diaDeHoy());
    const ahora = new Date().getHours() * 60 + new Date().getMinutes();
    const pendientes = hoy.filter((c) => minutosDe(c.fin) > ahora);
    return { proxima: pendientes[0], despues: pendientes.slice(1, 3) };
  }, [cursos.data]);

  if (cursos.isPending) return <SkeletonCard className="w-[420px] shrink-0" lineas={4} />;
  if (cursos.isError) return <EstadoError className="w-[420px] shrink-0" onReintentar={cursos.refetch} />;

  const { proxima, despues } = datos;
  const enCurso = proxima && minutosDe(proxima.inicio) <= new Date().getHours() * 60 + new Date().getMinutes();
  return (
    <Card className="flex w-[420px] shrink-0 flex-col">
      <div className="flex flex-col gap-2.5 rounded-[12px] bg-sidebar p-[18px]">
        <p className="text-chip text-sobre-oscuro-tenue">{enCurso ? 'CLASE EN CURSO' : 'TU PRÓXIMA CLASE'}</p>
        {proxima ? (
          <>
            <p className="text-titulo-tarjeta text-sobre-oscuro">{proxima.curso.materia_id.nombre}</p>
            <p className="text-pequeno text-sobre-oscuro-tenue">
              Hoy {proxima.inicio} – {proxima.fin}
              {proxima.curso.docente_id && ` · ${proxima.curso.docente_id.nombre_completo}`}
            </p>
            <Button ancho disabled={!esEnlaceSeguro(proxima.curso.aula_virtual_url)} onClick={() => abrirEnlace(proxima.curso.aula_virtual_url)}>
              Entrar a clase
            </Button>
          </>
        ) : (
          <>
            <p className="text-titulo-tarjeta text-sobre-oscuro">Sin más clases hoy</p>
            <p className="text-pequeno text-sobre-oscuro-tenue">Aprovecha para adelantar tus tareas.</p>
          </>
        )}
      </div>
      {despues.length > 0 && (
        <div className="flex flex-col pt-3.5">
          <p className="text-etiqueta text-texto-2">Después</p>
          {despues.map((c) => (
            <FilaLista key={c.curso._id + c.inicio} className="text-cuerpo text-texto">
              <span className="w-12 font-semibold">{c.inicio}</span>
              <span className="truncate">{c.curso.materia_id.nombre} · clase en línea</span>
            </FilaLista>
          ))}
        </div>
      )}
    </Card>
  );
}

function EntregasYExamenes({ actividades }: { actividades: Q<ActividadCalendario[]> }) {
  const navegar = useNavigate();
  if (actividades.isPending) return <SkeletonCard className="flex-1" lineas={5} />;
  if (actividades.isError) return <EstadoError className="flex-1" onReintentar={actividades.refetch} />;
  const lista = (actividades.data ?? []).filter((a) => new Date(a.fecha_limite) >= new Date() || a.mi_estado === 'pendiente').slice(0, 4);

  return (
    <Card className="flex min-w-0 flex-1 flex-col">
      <CardHeader className="pb-3" titulo="Entregas y exámenes" accion={<TextoAccion onClick={() => navegar('/calendario/lista')}>Ver calendario</TextoAccion>} />
      {lista.length === 0 && <p className="border-t border-borde py-6 text-center text-pequeno text-texto-2">No tienes entregas próximas. 🎉</p>}
      {lista.map((a) => {
        const dia = formato.diaCorto(a.fecha_limite);
        const urgente = formato.diasHasta(a.fecha_limite) <= 1 && a.mi_estado === 'pendiente';
        const est = a.tipo === 'examen' && a.mi_estado === 'pendiente' ? { texto: 'Examen', chip: 'exito' as const } : ESTADO_ACTIVIDAD[a.mi_estado];
        const accion = a.mi_estado === 'pendiente' ? (a.tipo === 'examen' ? 'Ver' : 'Entregar') : 'Ver';
        return (
          <FilaLista key={a._id}>
            <span className={`w-[70px] shrink-0 text-cuerpo-fuerte ${urgente ? 'text-advertencia' : 'text-texto'}`}>{dia}</span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <p className="truncate text-cuerpo-fuerte text-texto">{a.titulo}</p>
              <p className="truncate text-etiqueta text-texto-2">
                {a.curso_id.materia_id.nombre}
                {a.tipo === 'examen' && a.config_examen ? ` · ${a.config_examen.duracion_min} min` : ''}
              </p>
            </div>
            <Chip estado={est.chip}>{est.texto}</Chip>
            <TextoAccion onClick={() => navegar(`/materias/${a.curso_id._id}?actividad=${a._id}`)}>{accion}</TextoAccion>
          </FilaLista>
        );
      })}
    </Card>
  );
}

function MisCalificaciones({ cursos }: { cursos: Q<NonNullable<ReturnType<typeof useMisCursos>['data']>> }) {
  const navegar = useNavigate();
  if (cursos.isPending) return <SkeletonCard className="flex-1" lineas={6} />;
  if (cursos.isError) return <EstadoError className="flex-1" onReintentar={cursos.refetch} />;

  const filas = (cursos.data ?? [])
    .map((i) => {
      const pub = ultimoPublicado(i.calificaciones)[0];
      return { id: i._id, curso: i.curso_id._id, materia: i.curso_id.materia_id.nombre, valor: pub?.calificacion ?? null, corte: pub?.corte };
    })
    .sort((a, b) => (b.valor ?? -1) - (a.valor ?? -1));
  const corte = filas.find((f) => f.corte)?.corte;

  return (
    <Card className="flex min-w-0 flex-1 flex-col gap-3.5">
      <CardHeader titulo="Mis calificaciones" accion={<TextoAccion onClick={() => navegar('/materias')}>Ver boleta</TextoAccion>} />
      <p className="text-etiqueta text-texto-2">{corte ? `Promedio por materia · ${NOMBRE_CORTE[corte].toLowerCase()}` : 'Aún no hay calificaciones publicadas'}</p>
      {filas.map((f) => (
        <Link key={f.id} to={`/materias/${f.curso}`} className="group flex flex-col gap-1.5">
          <div className="flex items-start justify-between text-texto">
            <span className="text-pequeno group-hover:underline">{f.materia}</span>
            <span className="text-chip">{f.valor != null ? f.valor.toFixed(1) : '—'}</span>
          </div>
          <ProgressBar valor={(f.valor ?? 0) * 10} alto={8} className="!rounded-[4px]" color={f.valor != null && f.valor < 7 ? 'bg-peligro' : 'bg-marca'} />
        </Link>
      ))}
    </Card>
  );
}

function TarjetaPagos({ cargos }: { cargos: ReturnType<typeof useMisCargos> }) {
  const navegar = useNavigate();
  if (cargos.isPending) return <SkeletonCard className="w-[358px] shrink-0" lineas={5} />;
  if (cargos.isError) return <EstadoError className="w-[358px] shrink-0" onReintentar={cargos.refetch} />;

  const lista = cargos.data ?? [];
  const proximo = lista.filter((c) => ['pendiente', 'vencido'].includes(c.estado)).sort((a, b) => +new Date(a.fecha_vencimiento) - +new Date(b.fecha_vencimiento))[0];
  const pagados = lista.filter((c) => c.estado === 'pagado').sort((a, b) => +new Date(b.fecha_vencimiento) - +new Date(a.fecha_vencimiento)).slice(0, 2);
  const dias = proximo ? formato.diasHasta(proximo.fecha_vencimiento) : 0;

  return (
    <Card className="flex w-[358px] shrink-0 flex-col gap-3.5">
      <CardHeader titulo="Pagos" accion={<TextoAccion onClick={() => navegar('/pagos')}>Estado de cuenta</TextoAccion>} />
      {proximo ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className={`flex flex-col gap-1.5 rounded-[12px] px-4 py-3.5 ${proximo.estado === 'vencido' ? 'bg-peligro-fondo' : 'bg-advertencia-fondo'}`}
        >
          <p className={`text-pequeno ${proximo.estado === 'vencido' ? 'text-peligro' : 'text-advertencia'}`}>{proximo.descripcion}</p>
          <p className="text-kpi text-texto">{formato.dinero(proximo.saldo, { centavos: true, moneda: true })}</p>
          <p className={`text-etiqueta ${proximo.estado === 'vencido' ? 'text-peligro' : 'text-advertencia'}`}>
            {dias < 0
              ? `Venció el ${formato.fecha(proximo.fecha_vencimiento, { day: 'numeric', month: 'long' })}`
              : `Vence el ${formato.fecha(proximo.fecha_vencimiento, { day: 'numeric', month: 'long' })} · ${dias === 0 ? 'vence hoy' : `faltan ${dias} ${dias === 1 ? 'día' : 'días'}`}`}
          </p>
        </motion.div>
      ) : (
        <div className="flex flex-col gap-1.5 rounded-[12px] bg-exito-fondo px-4 py-3.5">
          <p className="text-pequeno text-exito">Estás al corriente</p>
          <p className="text-kpi text-texto">$0.00 MXN</p>
          <p className="text-etiqueta text-exito">No tienes pagos pendientes</p>
        </div>
      )}
      <Button ancho disabled={!proximo} onClick={() => navegar(`/pagos/pagar?cargo=${proximo?._id}`)}>
        Pagar ahora
      </Button>
      {pagados.length > 0 && (
        <div className="flex flex-col">
          {pagados.map((c) => (
            <FilaLista key={c._id}>
              <span className="min-w-0 flex-1 truncate text-pequeno text-texto">{c.descripcion}</span>
              <Chip estado="exito">Pagado</Chip>
            </FilaLista>
          ))}
        </div>
      )}
      <p className="w-[300px] text-etiqueta text-texto-2">Puedes pagar con tarjeta, transferencia o en caja.</p>
    </Card>
  );
}

function AvisosRecientes({ avisos }: { avisos: ReturnType<typeof useMisAvisos> }) {
  const navegar = useNavigate();
  if (avisos.isPending) return <SkeletonCard lineas={3} />;
  if (avisos.isError) return <EstadoError onReintentar={avisos.refetch} />;
  const lista = (avisos.data ?? []).slice(0, 3);

  return (
    <Card className="flex w-full flex-col">
      <CardHeader className="pb-3" titulo="Avisos recientes" accion={<TextoAccion onClick={() => navegar('/avisos')}>Ver todos</TextoAccion>} />
      {lista.length === 0 && <p className="border-t border-borde py-6 text-center text-pequeno text-texto-2">No hay avisos por ahora.</p>}
      {lista.map((a) => {
        const nuevo = a.fecha_publicacion && Date.now() - +new Date(a.fecha_publicacion) < 3 * 86400000;
        return (
          <FilaLista key={a._id} className="cursor-pointer" onClick={() => navegar(`/avisos?id=${a._id}`)}>
            <span className={`flex size-9 shrink-0 items-center justify-center rounded-control ${nuevo ? 'bg-info-fondo' : 'bg-neutro-fondo'}`}>
              <img src={nuevo ? iconoCampanaInfo : iconoCampanaNeutro} width={16} height={16} alt="" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <p className="truncate text-cuerpo-fuerte text-texto">{a.titulo}</p>
              <p className="text-etiqueta text-texto-2">
                {a.autor_rol === 'admin' ? 'Control Escolar' : 'Docente'} · {formato.relativo(a.fecha_publicacion ?? a.createdAt)}
              </p>
            </div>
            {nuevo && <Chip estado="info">Nuevo</Chip>}
          </FilaLista>
        );
      })}
    </Card>
  );
}
