import type { Curso, Dia } from '@kairos/api';

const ORD = ['', '1.er', '2.º', '3.er', '4.º', '5.º', '6.º'];
/** Nombre del nivel como en el diseño de administración ("3.er semestre"). Cambia la palabra aquí si usan cuatrimestres. */
export const UNIDAD = 'semestre';
export const nombreNivel = (n?: number) => (n ? `${ORD[n] ?? `${n}.º`} ${UNIDAD}` : '');

export const DIAS: { dia: Dia; corto: string; largo: string }[] = [
  { dia: 'lun', corto: 'L', largo: 'Lun' },
  { dia: 'mar', corto: 'M', largo: 'Mar' },
  { dia: 'mie', corto: 'X', largo: 'Mié' },
  { dia: 'jue', corto: 'J', largo: 'Jue' },
  { dia: 'vie', corto: 'V', largo: 'Vie' },
  { dia: 'sab', corto: 'S', largo: 'Sáb' },
];

const quitarCero = (h: string) => h.replace(/^0(\d)/, '$1');

/** "L–M–V · 8:00" */
export function horarioCorto(h: Curso['horario']) {
  if (!h?.length) return 'Sin horario';
  const dias = DIAS.filter((d) => h.some((x) => x.dia === d.dia)).map((d) => d.corto).join('–');
  return `${dias} · ${quitarCero(h[0].hora_inicio)}`;
}

/** "Lun, Mar y Vie · 10:00–11:30" */
export function horarioLargo(h: Curso['horario']) {
  if (!h?.length) return 'Sin horario';
  const dias = DIAS.filter((d) => h.some((x) => x.dia === d.dia)).map((d) => d.largo);
  const lista = dias.length > 1 ? `${dias.slice(0, -1).join(', ')} y ${dias[dias.length - 1]}` : dias[0];
  return `${lista} · ${quitarCero(h[0].hora_inicio)}–${quitarCero(h[0].hora_fin)}`;
}

/** Docentes se muestran con su trato ("Mtro. Santiago Peña"): usa el nombre tal cual lo capturó Control Escolar. */
export const nombreCorto = (n = '') => {
  const p = n.trim().split(/\s+/);
  return p.length > 2 ? `${p[0]} ${p[p.length - 2]}` : n;
};

export function descargarCsv(nombre: string, filas: (string | number | null | undefined)[][]) {
  const csv = '﻿' + filas.map((f) => f.map((c) => (c == null ? '' : `"${String(c).replace(/"/g, '""')}"`)).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  Object.assign(document.createElement('a'), { href: url, download: nombre }).click();
  URL.revokeObjectURL(url);
}
