// Formatos en español de México.
const TZ = 'America/Mexico_City';

export const dinero = (n: number | null | undefined, { centavos = false, moneda = false } = {}) =>
  n == null
    ? '—'
    : `$${n.toLocaleString('es-MX', { minimumFractionDigits: centavos ? 2 : 0, maximumFractionDigits: centavos ? 2 : 0 })}${moneda ? ' MXN' : ''}`;

export const fecha = (d: string | Date | null | undefined, op: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
  d ? new Date(d).toLocaleDateString('es-MX', { timeZone: TZ, ...op }).replace('.', '') : '—';

export const fechaLarga = (d: string | Date | null | undefined) => fecha(d, { day: 'numeric', month: 'long', year: 'numeric' });

export const hora = (d: string | Date | null | undefined) =>
  d ? new Date(d).toLocaleTimeString('es-MX', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }) : '—';

const inicioDia = (d: Date) => {
  const x = new Date(d.toLocaleString('en-US', { timeZone: TZ }));
  x.setHours(0, 0, 0, 0);
  return x;
};

/** Días entre hoy y la fecha (0 = hoy, 1 = mañana, -1 = ayer). */
export const diasHasta = (d: string | Date) => Math.round((inicioDia(new Date(d)).getTime() - inicioDia(new Date()).getTime()) / 86400000);

/** "Hoy", "Mañana", "Mar 21" (estilo del dashboard). */
export function diaCorto(d: string | Date) {
  const n = diasHasta(d);
  if (n === 0) return 'Hoy';
  if (n === 1) return 'Mañana';
  if (n === -1) return 'Ayer';
  const s = new Date(d).toLocaleDateString('es-MX', { timeZone: TZ, weekday: 'short', day: 'numeric' }).replace('.', '').replace(',', '');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "hace 2 horas", "ayer", "hace 3 días". */
export function relativo(d: string | Date) {
  const seg = (Date.now() - new Date(d).getTime()) / 1000;
  if (seg < 60) return 'hace un momento';
  if (seg < 3600) return `hace ${Math.floor(seg / 60)} min`;
  if (seg < 86400) return `hace ${Math.floor(seg / 3600)} ${Math.floor(seg / 3600) === 1 ? 'hora' : 'horas'}`;
  const dias = Math.floor(seg / 86400);
  if (dias === 1) return 'ayer';
  if (dias < 30) return `hace ${dias} días`;
  return fecha(d);
}

export const calificacion = (n: number | null | undefined) => (n == null ? '—' : n.toFixed(1));

export const iniciales = (nombre = '') =>
  nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

export const tamanoArchivo = (bytes?: number) =>
  bytes == null ? '' : bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
