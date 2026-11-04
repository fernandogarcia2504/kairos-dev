import type { ReactNode } from 'react';
import { Card } from './Card';
import { ProgressBar } from './ProgressBar';
import { NumeroAnimado } from './NumeroAnimado';

/** Tarjeta KPI de los dashboards: etiqueta 13, valor 28 SemiBold y nota. */
export function KpiCard({ etiqueta, valor, nota, className }: { etiqueta: string; valor: ReactNode; nota?: ReactNode; className?: string }) {
  return (
    <Card padding="p-5" className={className ?? 'flex min-w-0 flex-1 flex-col gap-1.5'}>
      <p className="text-pequeno text-texto-2 whitespace-nowrap">{etiqueta}</p>
      <p className="text-[28px] leading-[1.2] font-semibold text-texto whitespace-nowrap">
        {typeof valor === 'number' ? <NumeroAnimado valor={valor} /> : valor}
      </p>
      {nota && <div className="flex items-center gap-1.5 text-etiqueta text-texto-2">{nota}</div>}
    </Card>
  );
}

/** Figma "KPI": etiqueta, valor 22, barra opcional y nota. */
export function Kpi({ etiqueta, valor, nota, progreso, className }: { etiqueta: string; valor: ReactNode; nota?: ReactNode; progreso?: number; className?: string }) {
  return (
    <div className={className ?? 'flex flex-col gap-1.5'}>
      <p className="text-etiqueta text-texto-2">{etiqueta}</p>
      <p className="text-kpi text-texto whitespace-nowrap">{typeof valor === 'number' ? <NumeroAnimado valor={valor} /> : valor}</p>
      {progreso !== undefined && <ProgressBar valor={progreso} />}
      {nota && <p className="text-etiqueta text-texto-2">{nota}</p>}
    </div>
  );
}

/** Figma "Tarjeta resumen": punto de color + etiqueta 13, valor 23 Bold y nota. */
export function TarjetaResumen({ etiqueta, valor, nota, color = '#159A72', className }: { etiqueta: string; valor: ReactNode; nota?: ReactNode; color?: string; className?: string }) {
  return (
    <Card padding="px-5 py-[18px]" className={className ?? 'flex min-w-0 flex-1 flex-col gap-1.5'}>
      <div className="flex items-center gap-2">
        <span className="size-2 shrink-0 rounded-full" style={{ background: color }} />
        <p className="text-pequeno text-texto-2 whitespace-nowrap">{etiqueta}</p>
      </div>
      <p className="text-titulo-pagina text-texto whitespace-nowrap">{typeof valor === 'number' ? <NumeroAnimado valor={valor} /> : valor}</p>
      {nota && <p className="text-pequeno text-texto-2 whitespace-nowrap">{nota}</p>}
    </Card>
  );
}
