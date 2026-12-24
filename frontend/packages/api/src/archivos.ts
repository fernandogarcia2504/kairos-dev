import type { Cliente } from './client';
import { ApiError } from './client';

export type PropositoArchivo = 'documento' | 'comprobante' | 'entrega' | 'corregido' | 'apoyo' | 'material' | 'aviso' | 'portada';

interface RespuestaSubida {
  url_subida: string;
  metodo: 'PUT';
  headers: Record<string, string>;
  ref: string;
}

/**
 * Sube un archivo a S3 en dos pasos (pedir permiso al API → PUT directo a S3) con progreso.
 * Devuelve la `ref` ("s3:…") que se guarda en el endpoint correspondiente.
 */
export async function subirArchivo(
  api: Cliente,
  archivo: File,
  { proposito, ref = '', onProgreso, signal }: { proposito: PropositoArchivo; ref?: string; onProgreso?: (pct: number) => void; signal?: AbortSignal }
): Promise<string> {
  const permiso = await api.post<RespuestaSubida>('/archivos/subir', { proposito, ref, nombre: archivo.name, tamano: archivo.size });

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', permiso.url_subida);
    for (const [k, v] of Object.entries(permiso.headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgreso?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new ApiError(xhr.status, 'No se pudo subir el archivo. Intenta de nuevo.')));
    xhr.onerror = () => reject(new ApiError(0, 'Se perdió la conexión mientras se subía el archivo.'));
    xhr.onabort = () => reject(new ApiError(0, 'Subida cancelada.'));
    signal?.addEventListener('abort', () => xhr.abort());
    xhr.send(archivo);
  });
  onProgreso?.(100);
  return permiso.ref;
}

/** ¿Es un enlace http(s)? Cualquier otro esquema (`javascript:`, `data:`…) se ejecutaría en el portal (R16). */
export function esEnlaceSeguro(url?: string | null): url is string {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Abre un enlace externo en otra pestaña, sin darle acceso a esta. Devuelve false si el enlace no es seguro. */
export function abrirEnlace(url?: string | null): boolean {
  if (!esEnlaceSeguro(url)) return false;
  window.open(url, '_blank', 'noopener,noreferrer');
  return true;
}

/** Abre un archivo (ref "s3:…" o URL externa) en una pestaña nueva con una URL temporal. */
export async function abrirArchivo(api: Cliente, ref: string, { descargar = false, nombre }: { descargar?: boolean; nombre?: string } = {}) {
  if (!ref.startsWith('s3:')) {
    if (!abrirEnlace(ref)) throw new ApiError(400, 'Enlace no válido');
    return;
  }
  const ventana = window.open('', '_blank'); // se abre ya para que el navegador no la bloquee
  if (ventana) ventana.opener = null; // la pestaña nueva no puede controlar el portal
  try {
    const { url } = await api.get<{ url: string }>('/archivos/url', { ref, descargar: descargar ? 'true' : undefined, nombre });
    if (ventana) ventana.location.href = url;
    else window.location.href = url;
  } catch (e) {
    ventana?.close();
    throw e;
  }
}

export const nombreDeRef = (ref: string) => decodeURIComponent(ref.split('/').pop() || ref);
