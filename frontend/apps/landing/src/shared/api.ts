import { crearCliente } from '@kairos/api';

// La landing solo usa el endpoint público de pre-registro (sin sesión).
export const api = crearCliente({ baseUrl: '/api', onNoAutenticado: () => {}, onCambioPasswordRequerido: () => {} });
