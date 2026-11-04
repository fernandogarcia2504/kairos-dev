import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api';

export interface ResumenNegocio {
  mes: string;
  actualizado: string;
  ciclo: string | null;
  kpis: {
    ingresos_mes: number;
    ingresos_variacion: number | null;
    por_cobrar: number;
    por_cobrar_alumnos: number;
    proximo_vencimiento: string | null;
    morosidad: number | null;
    morosidad_monto: number;
    matricula_activa: number;
    nuevos_ciclo: number;
  };
  ingresos_por_mes: { mes: string; total: number }[];
  meta_mensual: number | null;
  cobranza_por_metodo: { metodo: 'en_linea' | 'transferencia' | 'efectivo'; total: number; porcentaje: number }[];
  pendientes: { pagos_por_validar: number; documentos_por_revisar: number; cursos_sin_docente: number; avisos_por_vencer: number };
  embudo: { iniciados: number; enviadas: number; completos: number; aceptados: number; pagaron_inscripcion: number };
  adeudos: { total_alumnos: number; top: { alumno_id: string; nombre_completo: string; grupo: string | null; total: number; cargos: number; concepto: string; dias: number }[] };
  salud: { promedio_general: number | null; alumnos_en_riesgo: number; porcentaje_riesgo: number | null; retencion: number | null; bajas: number; asistencia_promedio: number | null };
}

export const useResumen = (mes: string) =>
  useQuery({ queryKey: ['dashboard', mes], queryFn: () => api.get<ResumenNegocio>('/dashboard', { mes }), staleTime: 60 * 60_000, placeholderData: (p) => p });

export const useRecordatorio = () => useMutation({ mutationFn: () => api.post<{ enviados: number }>('/cargos/recordatorio-adeudos', { dias: 30 }) });
