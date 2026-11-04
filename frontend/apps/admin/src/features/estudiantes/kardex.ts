import { formato } from '@kairos/api';
import { ESCUELA } from '@/shared/config';
import type { Ficha } from './api';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Abre el kárdex en una ventana lista para imprimir o "Guardar como PDF". */
export function imprimirKardex(f: Ficha) {
  const porPeriodo = new Map<string, Ficha['inscripciones']>();
  f.inscripciones.forEach((i) => porPeriodo.set(i.periodo_id?.nombre ?? 'Periodo', [...(porPeriodo.get(i.periodo_id?.nombre ?? 'Periodo') ?? []), i]));
  const cal = (i: Ficha['inscripciones'][number]) => i.calificacion_final ?? i.resumen?.promedio_actual ?? null;
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Kárdex ${esc(f.alumno.matricula)}</title>
<style>body{font-family:system-ui,sans-serif;color:#1f2421;margin:40px}h1{font-size:20px;margin:0}h2{font-size:15px;margin:28px 0 8px}
p{margin:4px 0;font-size:13px;color:#5c625e}table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;padding:7px 8px;border-bottom:1px solid #e3e3dd}
th{font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#5c625e;background:#fbfbf8}td.n{text-align:right}.pie{margin-top:40px;font-size:11px;color:#8e9592}</style></head><body>
<h1>${esc(ESCUELA.nombre)} · Kárdex</h1><p>${esc(f.alumno.nombre_completo)} · Matrícula ${esc(f.alumno.matricula)} · Emitido el ${esc(formato.fechaLarga(new Date()))}</p>
${[...porPeriodo]
  .map(
    ([p, lista]) => `<h2>${esc(p)}</h2><table><thead><tr><th>Clave</th><th>Materia</th><th>Docente</th><th style="text-align:right">Calificación</th><th>Estado</th></tr></thead><tbody>
${lista.map((i) => `<tr><td>${esc(i.curso_id?.materia_id?.clave)}</td><td>${esc(i.curso_id?.materia_id?.nombre)}</td><td>${esc(i.curso_id?.docente_id?.nombre_completo ?? '—')}</td><td class="n">${cal(i)?.toFixed(1) ?? '—'}</td><td>${esc(i.estado)}</td></tr>`).join('')}
</tbody></table>`
  )
  .join('')}
<p class="pie">Documento informativo generado desde el portal de administración. No sustituye al certificado oficial.</p>
<script>window.onload=()=>window.print()</script></body></html>`;
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.write(html);
  w.document.close();
  return true;
}
