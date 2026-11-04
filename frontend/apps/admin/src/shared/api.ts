import { crearCliente } from '@kairos/api';

// Eventos de sesión: el cliente HTTP los emite y la app decide a dónde mandar al usuario.
export const eventosSesion = new EventTarget();

export const api = crearCliente({
  baseUrl: '/api',
  onNoAutenticado: () => eventosSesion.dispatchEvent(new Event('perdida')),
  onCambioPasswordRequerido: () => eventosSesion.dispatchEvent(new Event('cambiar-password')),
});
