import type { Corte, Dia } from '@kairos/api';
import type { CursoAlumno } from '@/features/materias/api';

const ORDINALES = ['', '1.er', '2.º', '3.er', '4.º', '5.º', '6.º'];
export const ordinal = (n?: number) => (n ? ORDINALES[n] ?? `${n}.º` : '');
export const nombrePeriodo = (nivel?: number) => (nivel ? `${ordinal(nivel)} cuatrimestre` : '');

export const NOMBRE_CORTE: Record<Corte, string> = { parcial_1: 'Parcial 1', parcial_2: 'Parcial 2', parcial_3: 'Parcial 3', final: 'Final' };
export const NOMBRE_DIA: Record<Dia, string> = { lun: 'Lunes', mar: 'Martes', mie: 'Miércoles', jue: 'Jueves', vie: 'Viernes', sab: 'Sábado' };
const DIA_JS: Dia[] = ['lun', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab']; // 0 = domingo → sin clases
export const diaDeHoy = (d = new Date()): Dia | null => (d.getDay() === 0 ? null : DIA_JS[d.getDay()]);

export interface ClaseDelDia {
  curso: CursoAlumno;
  inicio: string;
  fin: string;
}

/** Clases de un día, ordenadas por hora. */
export function clasesDelDia(cursos: CursoAlumno[], dia: Dia | null): ClaseDelDia[] {
  if (!dia) return [];
  return cursos
    .flatMap((curso) => curso.horario.filter((h) => h.dia === dia).map((h) => ({ curso, inicio: h.hora_inicio, fin: h.hora_fin })))
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
}

export const minutosDe = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
};

/** Último corte publicado de una inscripción (lo que el alumno ya puede ver). */
export function ultimoPublicado<T extends { corte: Corte; estado: string; calificacion: number | null }>(cals: T[]) {
  const orden: Corte[] = ['parcial_1', 'parcial_2', 'parcial_3', 'final'];
  return [...cals].filter((c) => c.estado === 'publicada' && c.calificacion != null).sort((a, b) => orden.indexOf(b.corte) - orden.indexOf(a.corte));
}

export const primerNombre = (nombre = '') => nombre.trim().split(/\s+/)[0] ?? '';
