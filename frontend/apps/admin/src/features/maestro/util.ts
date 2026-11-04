import type { Curso } from '@kairos/api';

const DIAS_JS = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'];
const CORTO = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const quitarCero = (h: string) => h.replace(/^0(\d)/, '$1');

/** Próxima clase según el horario: "Hoy 10:00", "Mañana 8:00", "Vie 8:00". */
export function proximaClase(horario: Curso['horario'] | undefined, ahora = new Date()) {
  if (!horario?.length) return null;
  const min = ahora.getHours() * 60 + ahora.getMinutes();
  for (let d = 0; d < 8; d++) {
    const dia = (ahora.getDay() + d) % 7;
    const delDia = horario
      .filter((h) => h.dia === DIAS_JS[dia])
      .filter((h) => d > 0 || Number(h.hora_fin.slice(0, 2)) * 60 + Number(h.hora_fin.slice(3, 5)) > min)
      .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
    if (delDia.length) {
      const h = quitarCero(delDia[0].hora_inicio);
      return d === 0 ? `Hoy ${h}` : d === 1 ? `Mañana ${h}` : `${CORTO[dia]} ${h}`;
    }
  }
  return null;
}

/** "Lun y mié 10:00" */
export function diasClase(horario: Curso['horario'] | undefined) {
  if (!horario?.length) return 'Sin horario';
  const orden = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab'];
  const dias = orden.filter((d) => horario.some((h) => h.dia === d)).map((d) => CORTO[DIAS_JS.indexOf(d)].toLowerCase());
  const lista = dias.length > 1 ? `${dias.slice(0, -1).join(', ')} y ${dias[dias.length - 1]}` : dias[0];
  return `${lista} ${quitarCero(horario[0].hora_inicio)}`;
}

/** Valor que se escribe en <input type="datetime-local"> (hora local). */
export function aLocal(d?: string | Date | null) {
  if (!d) return '';
  const x = new Date(d);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}`;
}
export function desdeLocal(v: string) {
  return v ? new Date(v).toISOString() : undefined;
}

/** Color de una calificación 0–10. */
export const tonoCalificacion = (n: number | null | undefined) => (n == null ? 'text-texto-2' : n < 7 ? 'text-peligro' : 'text-texto');
