import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { abrirArchivo, subirArchivo, type PropositoArchivo } from '@kairos/api';
import { avisar, type EstadoSubida } from '@kairos/ui';
import { api } from './api';

/** URL temporal para mostrar un archivo de S3 (imágenes). Las URLs externas pasan tal cual. */
export function useUrlArchivo(ref?: string) {
  return useQuery({
    queryKey: ['archivo-url', ref],
    enabled: !!ref,
    staleTime: 4 * 60_000, // la URL firmada dura 5 min
    queryFn: async () => (ref!.startsWith('s3:') ? (await api.get<{ url: string }>('/archivos/url', { ref })).url : ref!),
  });
}

export const abrir = (ref: string, op?: { descargar?: boolean; nombre?: string }) =>
  abrirArchivo(api, ref, op).catch((e: Error) => avisar.error('No se pudo abrir el archivo', e.message));

/** Sube un archivo a S3 y expone el estado para <ZonaArchivo>. */
export function useSubida(proposito: PropositoArchivo, ref = '') {
  const [estado, setEstado] = useState<EstadoSubida>({});
  const [resultado, setResultado] = useState<{ ref: string; nombre: string; tamano: number } | null>(null);

  const subir = useCallback(
    async (f: File) => {
      setResultado(null);
      setEstado({ nombre: f.name, tamano: f.size, progreso: 0 });
      try {
        const r = await subirArchivo(api, f, { proposito, ref, onProgreso: (p) => setEstado((e) => ({ ...e, progreso: p })) });
        setEstado({ nombre: f.name, tamano: f.size, progreso: 100, listo: true });
        const res = { ref: r, nombre: f.name, tamano: f.size };
        setResultado(res);
        return res;
      } catch (e) {
        setEstado({ nombre: f.name, tamano: f.size, error: (e as Error).message });
        return null;
      }
    },
    [proposito, ref]
  );

  const reiniciar = () => {
    setEstado({});
    setResultado(null);
  };
  return { estado, resultado, subir, reiniciar };
}
