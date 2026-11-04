import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Actividad, Alumno, CalificacionCorte, Corte, Entrega, Inscripcion, Material, Pregunta } from '@kairos/api';
import { api } from '@/shared/api';
import type { Pagina } from '@/shared/catalogos';

// ---------- Dashboard ----------
export interface ResumenDocente {
  kpis: {
    por_calificar: number;
    por_calificar_cursos: number;
    en_riesgo: number;
    promedio: number | null;
    promedio_variacion: number | null;
    a_tiempo: number | null;
  };
  dia: {
    tipo: 'clase' | 'cierre';
    hora: string;
    hora_fin?: string;
    titulo: string;
    detalle?: string;
    curso_id: string;
    aula?: string;
    actividad_id?: string;
  }[];
  por_calificar: {
    actividad_id: string;
    curso_id: string;
    titulo: string;
    tipo: 'tarea' | 'examen';
    curso: string;
    entregas: number;
    desde: string;
  }[];
  atencion: {
    total: number;
    lista: {
      alumno_id: string;
      nombre_completo: string;
      curso: string;
      curso_id: string;
      motivo: string;
      gravedad: 'alta' | 'media';
    }[];
  };
  rendimiento: { curso_id: string; nombre: string; promedio: number | null }[];
  proximas_evaluaciones: {
    actividad_id: string;
    curso_id: string;
    titulo: string;
    curso: string;
    fecha: string;
    duracion_min?: number;
    estado: 'borrador' | 'publicada';
    preguntas: number;
  }[];
}

export const useResumenDocente = () =>
  useQuery({
    queryKey: ['docente', 'resumen'],
    queryFn: () => api.get<ResumenDocente>('/docente/resumen'),
    refetchInterval: 5 * 60_000,
  });

export const aulaUrl = (u?: string) => (!u ? undefined : /^https?:/.test(u) ? u : `https://${u}`);

// ---------- Actividades (tareas y evaluaciones) ----------
export interface ActividadResumen {
  _id: string;
  tipo: 'tarea' | 'examen';
  titulo: string;
  unidad?: number;
  corte: Corte;
  categoria_ponderacion: Actividad['categoria_ponderacion'];
  valor_puntos: number;
  fecha_apertura: string;
  fecha_limite: string;
  estado: 'borrador' | 'publicada';
  estado_actual: 'borrador' | 'programada' | 'abierta' | 'cerrada';
  formatos_permitidos?: string[];
  config_examen?: Actividad['config_examen'];
  num_preguntas: number;
  preguntas_abiertas: number;
  entregadas: number;
  por_calificar: number;
  preguntas_por_revisar: number;
  promedio: number | null;
}

export const useActividadesCurso = (cursoId: string, tipo?: 'tarea' | 'examen') =>
  useQuery({
    queryKey: ['curso', cursoId, 'actividades', tipo ?? 'todas'],
    queryFn: () => api.get<{ inscritos: number; datos: ActividadResumen[] }>(`/cursos/${cursoId}/actividades`, tipo ? { tipo } : undefined),
    enabled: !!cursoId,
  });

export const useActividad = (id?: string) =>
  useQuery({
    queryKey: ['actividad', id],
    queryFn: () => api.get<Actividad>(`/actividades/${id}`),
    enabled: !!id,
  });

export type DatosActividad = Partial<Omit<Actividad, '_id' | 'curso_id' | 'preguntas' | 'estado_actual'>> & {
  curso_id?: string;
  curso_ids?: string[];
  preguntas?: (Omit<Pregunta, '_id'> & { _id?: string })[];
};

function useInvalidarCurso() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['curso'] });
    qc.invalidateQueries({ queryKey: ['cursos'] });
    qc.invalidateQueries({ queryKey: ['actividad'] });
    qc.invalidateQueries({ queryKey: ['entregas'] });
    qc.invalidateQueries({ queryKey: ['docente'] });
  };
}

export function useGuardarActividad() {
  const invalidar = useInvalidarCurso();
  return useMutation({
    mutationFn: ({ id, datos }: { id?: string; datos: DatosActividad }) => (id ? api.put<Actividad>(`/actividades/${id}`, datos) : api.post<Actividad | Actividad[]>('/actividades', datos)),
    onSuccess: invalidar,
  });
}
export function useEliminarActividad() {
  const invalidar = useInvalidarCurso();
  return useMutation({
    mutationFn: (id: string) => api.del(`/actividades/${id}`),
    onSuccess: invalidar,
  });
}

/** Todas las actividades del maestro (página Evaluaciones / Calendario). */
export const useMisActividades = (tipo?: 'tarea' | 'examen') =>
  useQuery({
    queryKey: ['actividades', 'mias', tipo ?? 'todas'],
    queryFn: () =>
      api
        .get<Pagina<Actividad>>('/actividades', {
          limit: 100,
          ...(tipo && { tipo }),
        })
        .then((r) => r.datos),
  });

// ---------- Entregas ----------
export type EntregaLista = Omit<Entrega, 'alumno_id' | 'actividad_id'> & {
  alumno_id: Pick<Alumno, '_id' | 'nombre_completo' | 'matricula'>;
  actividad_id: string;
};
export type EntregaDetalle = Omit<Entrega, 'alumno_id' | 'actividad_id'> & {
  alumno_id: Pick<Alumno, '_id' | 'nombre_completo' | 'matricula'>;
  actividad_id: Actividad;
};

export const useEntregas = (actividadId?: string) =>
  useQuery({
    queryKey: ['entregas', actividadId],
    queryFn: () =>
      api
        .get<Pagina<EntregaLista>>('/entregas', {
          actividad_id: actividadId!,
          limit: 100,
        })
        .then((r) => r.datos),
    enabled: !!actividadId,
  });
export const useEntrega = (id?: string) =>
  useQuery({
    queryKey: ['entregas', 'una', id],
    queryFn: () => api.get<EntregaDetalle>(`/entregas/${id}`),
    enabled: !!id,
  });

export function useCalificarEntrega() {
  const invalidar = useInvalidarCurso();
  return useMutation({
    mutationFn: ({
      id,
      datos,
    }: {
      id: string;
      datos: {
        puntos?: number;
        respuestas?: { pregunta_id: string; puntos_obtenidos: number }[];
        rubrica?: Entrega['rubrica'];
        comentarios?: string;
        archivo_corregido_url?: string;
      };
    }) => api.patch<Entrega>(`/entregas/${id}/calificar`, datos),
    onSuccess: invalidar,
  });
}

// ---------- Libreta de calificaciones ----------
export interface Libreta {
  actividades: (Pick<Actividad, '_id' | 'titulo' | 'tipo' | 'corte' | 'categoria_ponderacion' | 'valor_puntos' | 'fecha_limite' | 'estado'> & { fecha_apertura?: string })[];
  inscripciones: (Pick<Inscripcion, '_id' | 'resumen'> & {
    calificaciones: CalificacionCorte[];
    alumno_id: Pick<Alumno, '_id' | 'nombre_completo' | 'matricula'>;
  })[];
  entregas: EntregaLibreta[];
}
export type EntregaLibreta = {
  _id: string;
  actividad_id: string;
  alumno_id: string;
  puntos?: number | null;
  estado: Entrega['estado'];
  intento: number;
};

export const useLibreta = (cursoId?: string) =>
  useQuery({
    queryKey: ['curso', cursoId, 'libreta'],
    queryFn: () => api.get<Omit<Libreta, 'entregas'> & { entregas: EntregaLibreta[] }>(`/cursos/${cursoId}/libreta`),
    enabled: !!cursoId,
  });

export function useAjustarCorte() {
  const invalidar = useInvalidarCurso();
  return useMutation({
    mutationFn: ({ inscripcionId, corte, calificacion }: { inscripcionId: string; corte: Corte; calificacion: number }) =>
      api.put(`/inscripciones/${inscripcionId}/calificaciones/${corte}`, {
        calificacion,
      }),
    onSuccess: invalidar,
  });
}
export function usePublicarCorte(cursoId: string) {
  const invalidar = useInvalidarCurso();
  return useMutation({
    mutationFn: (corte: Corte) => api.post<{ publicadas: number; en_riesgo: number }>(`/cursos/${cursoId}/calificaciones/${corte}/publicar`),
    onSuccess: invalidar,
  });
}

// ---------- Material ----------
export type MaterialResumen = Material & {
  vistos: number;
  avance_promedio: number;
};
export interface MaterialCurso {
  inscritos: number;
  unidades: {
    numero: number;
    titulo: string;
    fecha_inicio?: string;
    fecha_fin?: string;
  }[];
  material: MaterialResumen[];
}
export const useMaterialCurso = (cursoId: string) =>
  useQuery({
    queryKey: ['curso', cursoId, 'material'],
    queryFn: () => api.get<MaterialCurso>(`/cursos/${cursoId}/material`),
    enabled: !!cursoId,
  });

export const useVistasMaterial = (cursoId: string, materialId: string) =>
  useQuery({
    queryKey: ['curso', cursoId, 'material', materialId],
    queryFn: () =>
      api.get<{
        material: Material;
        alumnos: {
          alumno: Pick<Alumno, '_id' | 'nombre_completo' | 'matricula'>;
          porcentaje: number;
          fecha: string | null;
        }[];
      }>(`/cursos/${cursoId}/material/${materialId}/vistas`),
  });

export type DatosMaterial = Partial<Omit<Material, '_id' | 'createdAt'>>;
export function useGuardarMaterial(cursoId: string) {
  const invalidar = useInvalidarCurso();
  return useMutation({
    mutationFn: ({ id, datos, curso }: { id?: string; datos: DatosMaterial; curso?: string }) =>
      id ? api.put<Material>(`/cursos/${curso ?? cursoId}/material/${id}`, datos) : api.post<Material>(`/cursos/${curso ?? cursoId}/material`, datos),
    onSuccess: invalidar,
  });
}
export function useEliminarMaterial(cursoId: string) {
  const invalidar = useInvalidarCurso();
  return useMutation({
    mutationFn: (id: string) => api.del(`/cursos/${cursoId}/material/${id}`),
    onSuccess: invalidar,
  });
}
export function useGuardarUnidades(cursoId: string) {
  const invalidar = useInvalidarCurso();
  return useMutation({
    mutationFn: (unidades: MaterialCurso['unidades']) => api.put(`/cursos/${cursoId}/unidades`, { unidades }),
    onSuccess: invalidar,
  });
}

/** Aviso dirigido a un curso (recordatorios del maestro). */
export function useAvisoCurso() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (d: { cursoIds: string[]; titulo: string; mensaje: string }) =>
      api.post('/avisos', {
        titulo: d.titulo,
        mensaje: d.mensaje,
        destinatarios: { alcance: 'curso', ids: d.cursoIds },
        prioridad: 'media',
        estado: 'publicado',
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['avisos'] }),
  });
}

// ---------- Ficha del alumno (vista del maestro) ----------
export interface FichaDocente {
  alumno: Pick<Alumno, '_id' | 'nombre_completo' | 'matricula' | 'estado'> & {
    academico?: {
      nivel_actual?: number;
      grupo_actual_id?: { _id: string; nombre: string } | null;
    };
    acceso?: { ultimo_acceso?: string };
  };
  inscripcion: Pick<Inscripcion, '_id' | 'estado' | 'resumen' | 'calificaciones'> & { observaciones: string };
  asistencia: { total: number; presentes: number; ultimas: string[] };
  cursos: {
    curso_id: string;
    materia?: string;
    grupo?: string;
    horario: { dia: string; hora_inicio: string; hora_fin: string }[];
    resumen: Inscripcion['resumen'];
  }[];
  material: {
    _id: string;
    titulo: string;
    tipo: Material['tipo'];
    unidad?: number;
    duracion?: string;
    porcentaje: number;
    fecha: string | null;
  }[];
  unidades: MaterialCurso['unidades'];
  actividades: {
    _id: string;
    titulo: string;
    tipo: 'tarea' | 'examen';
    unidad?: number;
    corte: Corte;
    valor_puntos: number;
    fecha_limite: string;
    num_preguntas: number;
    duracion_min?: number;
    intentos_permitidos?: number;
    entrega: {
      _id: string;
      estado: Entrega['estado'];
      puntos?: number | null;
      fecha_entrega?: string;
      fecha_inicio?: string;
      a_tiempo?: boolean;
      intentos: number;
    } | null;
  }[];
}
export const useFichaAlumno = (cursoId: string, alumnoId: string) =>
  useQuery({
    queryKey: ['curso', cursoId, 'alumno', alumnoId],
    queryFn: () => api.get<FichaDocente>(`/cursos/${cursoId}/alumnos/${alumnoId}`),
  });

export function useGuardarObservaciones() {
  const invalidar = useInvalidarCurso();
  return useMutation({
    mutationFn: ({ id, texto }: { id: string; texto: string }) => api.put(`/inscripciones/${id}/observaciones`, { observaciones: texto }),
    onSuccess: invalidar,
  });
}

// ---------- Utilidades de presentación ----------
export const CORTES: { valor: Corte; texto: string; corto: string }[] = [
  { valor: 'parcial_1', texto: 'Parcial 1', corto: 'P1' },
  { valor: 'parcial_2', texto: 'Parcial 2', corto: 'P2' },
  { valor: 'parcial_3', texto: 'Parcial 3', corto: 'P3' },
  { valor: 'final', texto: 'Final', corto: 'Final' },
];
export const nombreCorte = (c?: Corte) => CORTES.find((x) => x.valor === c)?.texto ?? '';

/** Corte "actual": el primero que todavía tiene calificaciones en borrador (o el último). */
export function corteActual(inscripciones: { calificaciones: CalificacionCorte[] }[]): Corte {
  for (const c of CORTES) {
    const regs = inscripciones.flatMap((i) => i.calificaciones.filter((x) => x.corte === c.valor));
    if (!regs.length || regs.some((r) => r.estado === 'borrador')) return c.valor;
  }
  return 'final';
}

export const FORMATOS = [
  { valor: 'pdf', texto: 'PDF', accept: '.pdf' },
  { valor: 'docx', texto: 'DOCX', accept: '.docx' },
  { valor: 'imagen', texto: 'Imagen', accept: '.jpg,.jpeg,.png,.heic' },
  { valor: 'pptx', texto: 'Presentación', accept: '.pptx' },
  { valor: 'cualquiera', texto: 'Cualquier formato', accept: '' },
] as const;
export const textoFormatos = (f?: string[]) => (!f?.length || f.includes('cualquiera') ? 'Cualquier formato' : f.map((x) => FORMATOS.find((y) => y.valor === x)?.texto ?? x.toUpperCase()).join(' o '));

/** Calificación 0–10 de unos puntos. */
export const a10 = (puntos: number | null | undefined, valor: number) => (puntos == null || !valor ? null : Math.round((puntos / valor) * 100) / 10);
