import type { Actividad, Dia, Material } from '@kairos/api';
import { formato } from '@kairos/api';
import type { EstadoChip } from '@kairos/ui';
import type { EntregaAlumno } from './api';
import { NOMBRE_DIA } from '@/shared/escolar';

/** "18:42" o "1:02:10" → segundos */
export function segundos(duracion?: string) {
  if (!duracion) return 0;
  const p = duracion.split(':').map(Number);
  if (p.some(Number.isNaN)) return 0;
  return p.reduce((a, n) => a * 60 + n, 0);
}

export function duracionTotal(videos: Material[]) {
  const min = Math.round(videos.reduce((s, v) => s + segundos(v.duracion), 0) / 60);
  if (!min) return '';
  return min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`;
}

export function extension(m: Pick<Material, 'url' | 'titulo' | 'tipo'>) {
  const de = (s: string) => s.split('?')[0].split('.').pop()?.toLowerCase() ?? '';
  const e = de(m.url) || de(m.titulo);
  if (['xls', 'xlsx', 'csv'].includes(e)) return 'XLS';
  if (['ppt', 'pptx', 'key'].includes(e) || m.tipo === 'presentacion') return 'PPT';
  if (['doc', 'docx'].includes(e)) return 'DOC';
  if (['png', 'jpg', 'jpeg', 'webp'].includes(e)) return 'IMG';
  if (m.tipo === 'enlace') return 'URL';
  return 'PDF';
}

export const colorExtension: Record<string, string> = {
  PDF: 'bg-peligro-fondo text-peligro',
  XLS: 'bg-exito-fondo text-exito',
  PPT: 'bg-advertencia-fondo text-advertencia',
  DOC: 'bg-info-fondo text-info',
  IMG: 'bg-info-fondo text-info',
  URL: 'bg-neutro-fondo text-neutro',
};

/** Próxima sesión según el horario del curso: { fecha, inicio, fin } */
export function proximaSesion(horario: { dia: Dia; hora_inicio: string; hora_fin: string }[], ahora = new Date()) {
  const dias: Dia[] = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab'];
  for (let i = 0; i < 8; i++) {
    const f = new Date(ahora);
    f.setDate(f.getDate() + i);
    const d = f.getDay() === 0 ? null : dias[f.getDay() - 1];
    const ses = horario
      .filter((h) => h.dia === d)
      .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio))
      .find((h) => {
        if (i > 0) return true;
        const [hh, mm] = h.hora_fin.split(':').map(Number);
        return hh * 60 + mm > ahora.getHours() * 60 + ahora.getMinutes();
      });
    if (ses) return { fecha: f, ...ses, esHoy: i === 0 };
  }
  return null;
}

export function etiquetaSesion(s: NonNullable<ReturnType<typeof proximaSesion>>) {
  const dia = NOMBRE_DIA[s.dia];
  return `${s.esHoy ? 'Hoy' : `${dia} ${s.fecha.getDate()}`} · ${s.hora_inicio} – ${s.hora_fin}`;
}

/** ¿Se puede entrar al salón? Desde 10 min antes del inicio hasta el fin. */
export function salonAbierto(s: ReturnType<typeof proximaSesion>, ahora = new Date()) {
  if (!s?.esHoy) return false;
  const m = ahora.getHours() * 60 + ahora.getMinutes();
  const [hi, mi] = s.hora_inicio.split(':').map(Number);
  const [hf, mf] = s.hora_fin.split(':').map(Number);
  return m >= hi * 60 + mi - 10 && m <= hf * 60 + mf;
}

export interface EstadoFila {
  texto: string;
  chip: EstadoChip;
  calif: string;
  accion?: 'entregar' | 'reemplazar' | 'presentar' | 'continuar' | 'ver' | 'resultado';
}

/** Estado, calificación y acción de una actividad para la tabla de Evaluaciones. */
export function estadoActividad(a: Actividad, entregas: EntregaAlumno[]): EstadoFila {
  const propias = entregas.filter((e) => e.actividad_id._id === a._id);
  const ultima = propias.sort((x, y) => y.intento - x.intento)[0];
  const abierta = a.estado_actual === 'abierta';
  const cerrada = a.estado_actual === 'cerrada';
  const calif = ultima?.estado === 'calificada' && ultima.puntos != null ? ((ultima.puntos / a.valor_puntos) * 10).toFixed(1) : '—';

  if (a.tipo === 'examen') {
    if (ultima?.estado === 'en_curso') return { texto: 'En curso', chip: 'info', calif, accion: abierta ? 'continuar' : undefined };
    if (ultima?.estado === 'calificada') return { texto: 'Calificado', chip: 'exito', calif, accion: cerrada && a.config_examen?.mostrar_resultados_al_cerrar ? 'resultado' : undefined };
    if (ultima?.estado === 'entregada') return { texto: 'Enviado', chip: 'info', calif };
    if (ultima?.estado === 'sin_entregar') return { texto: 'No presentado', chip: 'peligro', calif: '0.0' };
    if (cerrada) return { texto: 'No presentado', chip: 'peligro', calif };
    if (!abierta) return { texto: 'Próximamente', chip: 'neutro', calif };
    const quedan = (a.config_examen?.intentos ?? 1) - propias.length;
    return { texto: 'Pendiente', chip: 'contorno', calif, accion: quedan > 0 ? 'presentar' : undefined };
  }

  if (ultima?.estado === 'calificada') return { texto: 'Calificado', chip: 'exito', calif, accion: 'ver' };
  if (ultima?.estado === 'sin_entregar') return { texto: 'No entregado', chip: 'peligro', calif: '0.0' };
  if (ultima?.estado === 'entregada') return { texto: ultima.a_tiempo === false ? 'Entregado tarde' : 'Entregado', chip: ultima.a_tiempo === false ? 'advertencia' : 'info', calif, accion: abierta || a.aceptar_tardias ? 'reemplazar' : 'ver' };
  if (cerrada) return a.aceptar_tardias ? { texto: 'Tarde', chip: 'advertencia', calif, accion: 'entregar' } : { texto: 'Vencido', chip: 'peligro', calif };
  if (!abierta) return { texto: 'Próximamente', chip: 'neutro', calif };
  return { texto: 'Pendiente', chip: 'contorno', calif, accion: 'entregar' };
}

export function detalleActividad(a: Actividad) {
  if (a.tipo === 'examen') {
    const c = a.config_examen;
    return `Examen en plataforma · ${c?.duracion_min ?? '—'} min · ${c?.intentos ?? 1} ${c?.intentos === 1 ? 'intento' : 'intentos'}`;
  }
  const f = (a.formatos_permitidos ?? []).filter((x) => x !== 'cualquiera');
  return `Tarea · ${f.length ? `Subir en ${f.map((x) => x.toUpperCase()).join(' o ')}` : 'Cualquier formato'}`;
}

export const fechaHora = (d: string) => `${formato.fecha(d)} · ${formato.hora(d)}`;
