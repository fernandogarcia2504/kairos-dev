import type { Cargo, Dia } from '@kairos/api';
import { formato } from '@kairos/api';
import type { EstadoChip } from '@kairos/ui';
import type { InscripcionAlumno } from '@/features/materias/api';
import type { ActividadCalendario } from './api';

export type TipoEvento = 'examen' | 'tarea' | 'limite' | 'clase';

export interface Evento {
  id: string;
  tipo: TipoEvento;
  titulo: string;
  materia?: string;
  materiaId?: string;
  cursoId?: string;
  inicio: Date;
  fin: Date;
  /** Entregas/pagos: solo importa la hora límite ("Hasta 23:59") */
  esLimite: boolean;
  detalle: string;
  estado?: { texto: string; chip: EstadoChip };
  accion?: { texto: string; primaria: boolean; ruta: string };
  enlace?: string;
}

/** Colores por tipo (iguales a los chips de la leyenda "Mostrar"). */
export const ESTILO_TIPO: Record<TipoEvento, { chip: EstadoChip; texto: string; punto: string; bloque: string; borde: string; letra: string }> = {
  examen: { chip: 'exito', texto: 'Examen', punto: '#159A72', bloque: 'bg-exito-fondo', borde: 'border-l-exito', letra: 'text-exito' },
  tarea: { chip: 'info', texto: 'Tarea', punto: '#264C8F', bloque: 'bg-info-fondo', borde: 'border-l-info', letra: 'text-info' },
  limite: { chip: 'peligro', texto: 'Fecha límite', punto: '#9A2F1C', bloque: 'bg-peligro-fondo', borde: 'border-l-peligro', letra: 'text-peligro' },
  clase: { chip: 'advertencia', texto: 'Clase en línea', punto: '#C98A15', bloque: 'bg-advertencia-fondo', borde: 'border-l-advertencia', letra: 'text-advertencia' },
};

const DIAS: Dia[] = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab'];
const conHora = (fecha: Date, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(fecha);
  d.setHours(h, m, 0, 0);
  return d;
};

function venceEn(fecha: Date): string {
  const min = Math.round((+fecha - Date.now()) / 60000);
  if (min < 0) return 'Vencida';
  if (min < 60) return `Vence en ${min} min`;
  if (min < 24 * 60) return `Vence en ${Math.round(min / 60)} h`;
  return formato.diaCorto(fecha);
}

/** Junta actividades, clases (del horario) y fechas de pago en una sola lista de eventos entre `desde` y `hasta`. */
export function construirEventos({
  actividades,
  cursos,
  cargos,
  desde,
  hasta,
}: {
  actividades: ActividadCalendario[];
  cursos: InscripcionAlumno[];
  cargos: Cargo[];
  desde: Date;
  hasta: Date;
}): Evento[] {
  const ev: Evento[] = [];
  const peso = new Map(cursos.map((i) => [i.curso_id._id, i.curso_id.ponderacion]));

  for (const a of actividades) {
    const limite = new Date(a.fecha_limite);
    const materia = a.curso_id.materia_id.nombre;
    const pendiente = a.mi_estado === 'pendiente';
    if (a.tipo === 'examen') {
      const apertura = new Date(a.fecha_apertura);
      const dur = a.config_examen?.duracion_min ?? 60;
      // Si abre y cierra el mismo día se muestra como bloque; si no, se muestra al cierre
      const mismoDia = apertura.toDateString() === limite.toDateString();
      const inicio = mismoDia ? apertura : new Date(+limite - dur * 60000);
      const pond = peso.get(a.curso_id._id)?.examenes;
      ev.push({
        id: a._id,
        tipo: 'examen',
        titulo: a.titulo,
        materia,
        cursoId: a.curso_id._id,
        inicio,
        fin: mismoDia ? new Date(+apertura + dur * 60000) : limite,
        esLimite: false,
        detalle: `Examen · Plataforma · ${a.config_examen?.intentos ?? 1} ${a.config_examen?.intentos === 1 ? 'intento' : 'intentos'}${pond ? ` · vale ${pond}%` : ''}`,
        estado: pendiente ? { texto: formato.diaCorto(limite), chip: formato.diasHasta(limite) <= 1 ? 'peligro' : 'advertencia' } : { texto: a.mi_estado === 'calificada' ? 'Calificado' : 'Presentado', chip: 'exito' },
        accion: { texto: pendiente ? 'Guía' : 'Ver', primaria: false, ruta: `/materias/${a.curso_id._id}?actividad=${a._id}` },
      });
    } else {
      ev.push({
        id: a._id,
        tipo: 'tarea',
        titulo: a.titulo,
        materia,
        cursoId: a.curso_id._id,
        inicio: new Date(+limite - 60 * 60000),
        fin: limite,
        esLimite: true,
        detalle: 'Tarea · Entrega en plataforma',
        estado: pendiente ? { texto: venceEn(limite), chip: formato.diasHasta(limite) <= 1 ? 'peligro' : 'advertencia' } : { texto: a.mi_estado === 'calificada' ? 'Calificada' : a.mi_estado === 'sin_entregar' ? 'No entregada' : 'Entregada', chip: a.mi_estado === 'sin_entregar' ? 'peligro' : 'info' },
        accion: pendiente && limite > new Date() ? { texto: 'Entregar', primaria: true, ruta: `/materias/${a.curso_id._id}?actividad=${a._id}` } : undefined,
      });
    }
  }

  // Clases en línea: se repiten cada semana según el horario del curso
  for (const i of cursos) {
    const c = i.curso_id;
    for (let d = new Date(desde); d <= hasta; d.setDate(d.getDate() + 1)) {
      const dia = d.getDay() === 0 ? null : DIAS[d.getDay() - 1];
      for (const h of c.horario.filter((x) => x.dia === dia)) {
        ev.push({
          id: `${c._id}-${d.toDateString()}-${h.hora_inicio}`,
          tipo: 'clase',
          titulo: 'Clase en línea',
          materia: c.materia_id.nombre,
          cursoId: c._id,
          inicio: conHora(d, h.hora_inicio),
          fin: conHora(d, h.hora_fin),
          esLimite: false,
          detalle: c.aula_virtual_url ? `Clase en línea · Link: ${c.aula_virtual_url}` : 'Clase en línea',
          estado: { texto: 'Programada', chip: 'contorno' },
          enlace: c.aula_virtual_url,
        });
      }
    }
  }

  // Fechas límite de pago
  for (const c of cargos.filter((x) => ['pendiente', 'vencido', 'por_validar'].includes(x.estado))) {
    const f = new Date(c.fecha_vencimiento);
    ev.push({
      id: c._id,
      tipo: 'limite',
      titulo: `Pago ${c.descripcion.toLowerCase()}`,
      inicio: new Date(+f - 60 * 60000),
      fin: f,
      esLimite: true,
      detalle: `Fecha límite de pago · ${formato.dinero(c.saldo, { centavos: true })}`,
      estado: c.estado === 'por_validar' ? { texto: 'En validación', chip: 'info' } : { texto: venceEn(f), chip: 'peligro' },
      accion: c.estado !== 'por_validar' ? { texto: 'Pagar', primaria: true, ruta: `/pagos/pagar?cargo=${c._id}` } : undefined,
    });
  }

  return ev.filter((e) => e.fin >= desde && e.inicio <= hasta).sort((a, b) => +a.inicio - +b.inicio);
}

export const mismoDia = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
export const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
export const lunesDe = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};
