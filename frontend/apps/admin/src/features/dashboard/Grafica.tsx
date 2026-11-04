import { useState } from 'react';
import { motion } from 'motion/react';
import { formato } from '@kairos/api';

const MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const corto = (n: number) => (n >= 1000 ? `$${Math.round(n / 1000)}k` : `$${n}`);

/** Figma "Ingresos cobrados por mes": barras verde claro, el mes actual en verde marca y la meta punteada. */
export function GraficaIngresos({ datos, meta }: { datos: { mes: string; total: number }[]; meta: number | null }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 680;
  const H = 210;
  const izq = 54;
  const max = Math.max(...datos.map((d) => d.total), meta ?? 0, 1);
  // Escala "bonita": múltiplos de 100k (o 10k si es menor)
  const paso = max > 200000 ? 100000 : max > 20000 ? 10000 : 1000;
  const tope = Math.ceil((max * 1.05) / paso) * paso;
  const marcas = Array.from({ length: 6 }, (_, i) => Math.round((tope / 5) * i));
  const y = (v: number) => H - (v / tope) * H;
  const ancho = (W - izq) / datos.length;
  const barra = Math.min(56, ancho * 0.54);
  const maxI = datos.reduce((m, d, i) => (d.total > datos[m].total ? i : m), 0);

  return (
    <svg viewBox={`0 0 ${W} ${H + 34}`} className="w-full overflow-visible" role="img" aria-label="Ingresos cobrados por mes">
      {marcas.map((m) => (
        <g key={m}>
          <line x1={izq} x2={W} y1={y(m) + 10} y2={y(m) + 10} stroke="#E3E3DD" />
          <text x={izq - 10} y={y(m) + 14} textAnchor="end" className="fill-texto-2 text-[11px]">
            {corto(m)}
          </text>
        </g>
      ))}
      {datos.map((d, i) => {
        const actual = i === datos.length - 1;
        const x = izq + ancho * i + (ancho - barra) / 2;
        const alto = H - y(d.total);
        const etiqueta = actual || i === maxI || hover === i;
        return (
          <g key={d.mes} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <rect x={izq + ancho * i} y={0} width={ancho} height={H + 10} fill="transparent" />
            <motion.rect
              x={x}
              width={barra}
              rx={3}
              initial={{ height: 0, y: H + 10 }}
              animate={{ height: alto, y: y(d.total) + 10 }}
              transition={{ delay: 0.1 + i * 0.07, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              fill={actual ? '#159A72' : '#82CBB2'}
              opacity={hover !== null && hover !== i ? 0.7 : 1}
            />
            {etiqueta && d.total > 0 && (
              <motion.text initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: hover === i ? 0 : 0.7 }} x={x + barra / 2} y={y(d.total) + 2} textAnchor="middle" className="fill-texto text-[12px] font-semibold">
                {hover === i ? formato.dinero(d.total) : corto(d.total)}
              </motion.text>
            )}
            <text x={x + barra / 2} y={H + 30} textAnchor="middle" className="fill-texto-2 text-[12px]">
              {MES[Number(d.mes.slice(5)) - 1]}
            </text>
          </g>
        );
      })}
      {meta != null && meta > 0 && (
        <motion.line initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.8 }} x1={izq} x2={W} y1={y(meta) + 10} y2={y(meta) + 10} stroke="#5C625E" strokeWidth={1.3} strokeDasharray="5 4" />
      )}
    </svg>
  );
}

export const nombreMes = (clave: string, largo = false) => {
  const s = new Date(Number(clave.slice(0, 4)), Number(clave.slice(5)) - 1, 1).toLocaleDateString('es-MX', { month: largo ? 'long' : 'short' }).replace('.', '');
  return s.charAt(0).toUpperCase() + s.slice(1);
};
