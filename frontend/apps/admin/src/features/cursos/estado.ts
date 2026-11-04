import type { EstadoChip } from '@kairos/ui';
import type { CursoTabla } from './api';

export function estadoCurso(c: Pick<CursoTabla, 'estado' | 'visible' | 'docente_id' | 'inscritos' | 'cupo_maximo' | 'grupo_id'>): { texto: string; chip: EstadoChip } {
  if (c.estado === 'cerrado') return { texto: 'Cerrado', chip: 'neutro' };
  if (!c.docente_id) return { texto: 'Sin docente', chip: 'peligro' };
  if (!c.visible) return { texto: 'Borrador', chip: 'neutro' };
  const cupo = c.cupo_maximo ?? c.grupo_id?.cupo_maximo;
  if (cupo && c.inscritos >= cupo) return { texto: 'Cupo lleno', chip: 'advertencia' };
  return { texto: 'Activo', chip: 'exito' };
}
