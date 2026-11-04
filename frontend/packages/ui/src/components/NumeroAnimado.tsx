import { useEffect, useRef } from 'react';
import { animate, useInView } from 'motion/react';

/** Cuenta desde 0 hasta `valor` cuando entra en pantalla. */
export function NumeroAnimado({ valor, decimales, formato }: { valor: number; decimales?: number; formato?: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const visible = useInView(ref, { once: true });
  const dec = decimales ?? (Number.isInteger(valor) ? 0 : 1);
  const fmt = formato ?? ((n: number) => n.toLocaleString('es-MX', { minimumFractionDigits: dec, maximumFractionDigits: dec }));

  useEffect(() => {
    if (!visible || !ref.current) return;
    const nodo = ref.current;
    const c = animate(0, valor, { duration: 0.8, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => (nodo.textContent = fmt(v)) });
    return () => c.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, valor]);

  return <span ref={ref}>{fmt(0)}</span>;
}
