import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { formato } from '@kairos/api';
import { Card, Chip, EncabezadoPagina, Escalonado, EstadoError, Pagina, Skeleton, avisar, cn } from '@kairos/ui';
import { useUrlArchivo } from '@/shared/archivos';
import { useExpediente, type ExpedienteAlumno } from './api';

/** 5559518331 → "55 5951 8331" */
const telefono = (t?: string) => {
  const d = (t ?? '').replace(/\D/g, '');
  return d.length === 10 ? `${d.slice(0, 2)} ${d.slice(2, 6)} ${d.slice(6)}` : t || '—';
};
const fechaNacimiento = (f?: string) => (f ? formato.fecha(f, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/ de /g, ' ') : '—');
const NIVEL = ['', 'Primer', 'Segundo', 'Tercer', 'Cuarto', 'Quinto', 'Sexto'];
const SEXO = { hombre: 'Hombre', mujer: 'Mujer' } as const;

function domicilio(e: ExpedienteAlumno) {
  const d = e.expediente?.domicilio;
  if (!d) return '—';
  const calle = [d.calle, d.numero_exterior, d.numero_interior && `int. ${d.numero_interior}`].filter(Boolean).join(' ');
  return [calle, d.colonia, d.ciudad ?? d.municipio, d.codigo_postal].filter(Boolean).join(', ') || '—';
}

function Dato({ etiqueta, children, grande }: { etiqueta: string; children: ReactNode; grande?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <p className="text-pequeno text-texto-2">{etiqueta}</p>
      <p className={cn(grande ? 'text-subtitulo' : 'text-cuerpo-fuerte', 'truncate text-texto')}>{children || '—'}</p>
    </div>
  );
}

function Caja({ etiqueta, children, className }: { etiqueta: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1 rounded-control bg-sutil px-3.5 py-3', className)}>
      <p className="text-pequeno text-texto-2">{etiqueta}</p>
      <p className="truncate text-cuerpo-fuerte text-texto">{children || '—'}</p>
    </div>
  );
}

function Foto({ e }: { e: ExpedienteAlumno }) {
  const ref = e.documentos?.find((d) => d.tipo === 'fotografia' && d.estado !== 'rechazado')?.url;
  const url = useUrlArchivo(ref);
  const [lista, setLista] = useState(false);
  return (
    <div className="relative size-[88px] shrink-0 overflow-hidden rounded-full bg-exito-fondo">
      <span className="absolute inset-0 flex items-center justify-center text-[28px] font-semibold text-marca-fuerte">{formato.iniciales(e.nombre_completo)}</span>
      {url.data && (
        <motion.img src={url.data} alt="" onLoad={() => setLista(true)} initial={{ opacity: 0 }} animate={{ opacity: lista ? 1 : 0 }} className="absolute inset-0 size-full object-cover" />
      )}
    </div>
  );
}

/** Caja destacada con botón de copiar (en el diseño, el identificador del alumno). */
function Identificador({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(valor);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1600);
    } catch {
      avisar.error('No se pudo copiar');
    }
  };
  return (
    <div className="flex w-full items-center justify-between rounded-control border border-borde bg-sutil px-4 py-3">
      <div className="flex flex-col gap-0.5">
        <p className="text-etiqueta text-texto-2">{etiqueta}</p>
        <p className="text-subtitulo tracking-[0.06em] text-texto">{valor}</p>
      </div>
      <motion.button type="button" whileTap={{ scale: 0.88 }} onClick={copiar} aria-label={`Copiar ${etiqueta}`} title="Copiar" className="relative flex size-8 items-center justify-center rounded-[8px] text-texto-2 transition-colors hover:bg-pista hover:text-texto">
        <AnimatePresence mode="wait" initial={false}>
          {copiado ? (
            <motion.svg key="ok" width="18" height="18" viewBox="0 0 18 18" fill="none" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}>
              <path d="M4 9.5l3.2 3.2L14 5.5" stroke="#127A5A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </motion.svg>
          ) : (
            <motion.svg key="c" width="18" height="18" viewBox="0 0 18 18" fill="none" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}>
              <rect x="6" y="6" width="8.5" height="8.5" rx="1.6" stroke="currentColor" strokeWidth="1.4" />
              <path d="M11.5 4V3.6A1.6 1.6 0 0 0 9.9 2H4.1A1.6 1.6 0 0 0 2.5 3.6v5.8A1.6 1.6 0 0 0 4.1 11h.4" stroke="currentColor" strokeWidth="1.4" />
            </motion.svg>
          )}
        </AnimatePresence>
        <AnimatePresence>
          {copiado && (
            <motion.span initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute -top-7 rounded-[6px] bg-sidebar px-2 py-1 text-etiqueta whitespace-nowrap text-sobre-oscuro">
              Copiado
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>
    </div>
  );
}

function Cargando() {
  return (
    <>
      <div className="flex w-full items-center gap-6 rounded-tarjeta border border-borde bg-superficie p-6 shadow-tarjeta">
        <Skeleton className="size-[88px] rounded-full" />
        <div className="flex flex-col gap-3">
          <Skeleton className="h-6 w-36 rounded-full" />
          <Skeleton className="h-10 w-96" />
        </div>
      </div>
      <div className="grid w-full grid-cols-[minmax(0,732fr)_minmax(0,358fr)] gap-4">
        <Skeleton className="h-[240px] rounded-tarjeta" />
        <Skeleton className="h-[240px] rounded-tarjeta" />
      </div>
      <Skeleton className="h-[130px] w-full rounded-tarjeta" />
    </>
  );
}

export default function ExpedientePage() {
  const q = useExpediente();
  const e = q.data;
  return (
    <Pagina>
      <EncabezadoPagina titulo="Expediente" />
      {q.isPending ? (
        <Cargando />
      ) : q.isError || !e ? (
        <EstadoError className="w-full" onReintentar={() => q.refetch()} />
      ) : (
        <Escalonado className="flex w-full flex-col gap-6">
          <Card padding="p-6" className="flex w-full items-center gap-6">
            <Foto e={e} />
            <div className="flex min-w-0 flex-col items-start gap-3">
              <Chip estado="neutro">{e.academico?.nivel_actual ? `${NIVEL[e.academico.nivel_actual] ?? `${e.academico.nivel_actual}.º`} cuatrimestre` : 'Aspirante'}</Chip>
              <div className="flex gap-10">
                <Dato etiqueta="Matrícula" grande>
                  {e.matricula}
                </Dato>
                <Dato etiqueta="Edad" grande>
                  {e.edad}
                </Dato>
                <Dato etiqueta="Nombre completo" grande>
                  {e.nombre_completo}
                </Dato>
                {e.academico?.grupo_actual_id && (
                  <Dato etiqueta="Grupo" grande>
                    {e.academico.grupo_actual_id.nombre}
                  </Dato>
                )}
              </div>
            </div>
          </Card>

          <div className="grid w-full grid-cols-[minmax(0,732fr)_minmax(0,358fr)] gap-4">
            <Card padding="p-6" className="flex min-w-0 flex-col items-start gap-4">
              <h2 className="text-titulo-tarjeta text-texto">Datos personales</h2>
              {e.folio && <Identificador etiqueta="Folio de inscripción" valor={e.folio} />}
              <div className="flex flex-wrap gap-x-8 gap-y-3">
                <Dato etiqueta="Fecha de nacimiento">{fechaNacimiento(e.expediente?.fecha_nacimiento)}</Dato>
                <Dato etiqueta="Lugar de nacimiento">{e.expediente?.lugar_nacimiento}</Dato>
                <Dato etiqueta="Sexo">{e.expediente?.sexo && SEXO[e.expediente.sexo]}</Dato>
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                <p className="text-pequeno text-texto-2">Domicilio actual</p>
                <p className="text-cuerpo-fuerte text-texto">{domicilio(e)}</p>
              </div>
            </Card>
            <Card padding="p-6" className="flex min-w-0 flex-col gap-3">
              <h2 className="text-titulo-tarjeta text-texto">Medios de contacto</h2>
              <Caja etiqueta="Teléfono del alumno">{telefono(e.medios_contacto?.telefono)}</Caja>
              <Caja etiqueta="Correo electrónico">{e.medios_contacto?.email}</Caja>
            </Card>
          </div>

          <Card padding="p-6" className="flex w-full flex-col gap-4">
            <h2 className="text-titulo-tarjeta text-texto">Contacto de emergencia</h2>
            <div className="grid grid-cols-3 gap-3">
              <Caja etiqueta="Nombre completo">{e.contacto_emergencia?.nombre_completo}</Caja>
              <Caja etiqueta="Parentesco">{e.contacto_emergencia?.parentesco}</Caja>
              <Caja etiqueta="Celular">{telefono(e.contacto_emergencia?.celular)}</Caja>
            </div>
          </Card>
          <p className="-mt-2 text-etiqueta text-texto-2">¿Algún dato es incorrecto? Comunícate con Control Escolar para actualizarlo.</p>
        </Escalonado>
      )}
    </Pagina>
  );
}
