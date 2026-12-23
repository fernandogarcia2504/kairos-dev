// Cliente HTTP para el API de Kairos.
// - Las sesiones viajan en cookies httpOnly (credentials: 'include'); el front nunca ve el token.
// - Si una petición responde 401, intenta UNA vez /auth/refresh y repite la petición.
// - 428 = contraseña temporal: avisa a la app para mandar a "Cambiar contraseña".

export class ApiError extends Error {
  status: number;
  detalles?: { campo?: string; mensaje: string }[] | string[];
  constructor(status: number, mensaje: string, detalles?: ApiError['detalles']) {
    super(mensaje);
    this.status = status;
    this.detalles = detalles;
  }
  /** Mensaje del campo (para pintarlo debajo del input). */
  campo(nombre: string): string | undefined {
    const d = this.detalles?.find((x) => typeof x === 'object' && x.campo === nombre);
    return typeof d === 'object' ? d.mensaje : undefined;
  }
}

type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type Query = Record<string, string | number | boolean | undefined | null>;

export interface OpcionesCliente {
  baseUrl?: string;
  /** Sesión perdida (refresh falló): mandar a login. */
  onNoAutenticado?: () => void;
  /** 428: debe cambiar su contraseña temporal. */
  onCambioPasswordRequerido?: () => void;
}

export function crearCliente({ baseUrl = '/api', onNoAutenticado, onCambioPasswordRequerido }: OpcionesCliente = {}) {
  let refrescando: Promise<boolean> | null = null;

  const refrescar = () =>
    (refrescando ??= fetch(`${baseUrl}/auth/refresh`, { method: 'POST', credentials: 'include' })
      .then((r) => r.ok)
      .catch(() => false)
      .finally(() => setTimeout(() => (refrescando = null), 0)));

  async function solicitud<T>(metodo: Metodo, ruta: string, opciones: { body?: unknown; query?: Query; reintento?: boolean } = {}): Promise<T> {
    const qs = opciones.query
      ? '?' +
        new URLSearchParams(
          Object.entries(opciones.query)
            .filter(([, v]) => v !== undefined && v !== null && v !== '')
            .map(([k, v]) => [k, String(v)])
        ).toString()
      : '';
    let res: Response;
    try {
      res = await fetch(`${baseUrl}${ruta}${qs === '?' ? '' : qs}`, {
        method: metodo,
        credentials: 'include',
        headers: opciones.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
        body: opciones.body !== undefined ? JSON.stringify(opciones.body) : undefined,
      });
    } catch {
      throw new ApiError(0, 'No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.');
    }

    const esAuth = ruta.startsWith('/auth/login') || ruta.startsWith('/auth/refresh');
    if (res.status === 401 && !esAuth && !opciones.reintento) {
      if (await refrescar()) return solicitud<T>(metodo, ruta, { ...opciones, reintento: true });
      // /auth/me solo pregunta si hay sesión: sin sesión no es "sesión perdida" (evita el aviso al abrir el login).
      if (!ruta.startsWith('/auth/me')) onNoAutenticado?.();
    }
    if (res.status === 428) onCambioPasswordRequerido?.();

    if (res.status === 204) return undefined as T;
    const datos = await res.json().catch(() => ({}));
    if (!res.ok) {
      const mensaje =
        res.status === 429
          ? datos.error || 'Demasiados intentos. Espera unos minutos.'
          : datos.error || (res.status >= 500 ? 'Error del servidor. Intenta de nuevo en un momento.' : 'No se pudo completar la acción.');
      throw new ApiError(res.status, mensaje, datos.detalles);
    }
    return datos as T;
  }

  return {
    get: <T>(ruta: string, query?: Query) => solicitud<T>('GET', ruta, { query }),
    post: <T>(ruta: string, body?: unknown) => solicitud<T>('POST', ruta, { body: body ?? {} }),
    put: <T>(ruta: string, body?: unknown) => solicitud<T>('PUT', ruta, { body: body ?? {} }),
    patch: <T>(ruta: string, body?: unknown) => solicitud<T>('PATCH', ruta, { body: body ?? {} }),
    del: <T = void>(ruta: string) => solicitud<T>('DELETE', ruta),
    baseUrl,
  };
}

export type Cliente = ReturnType<typeof crearCliente>;
