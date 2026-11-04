import type { Perfil } from '@kairos/api';
import { api } from '@/shared/api';

export const authApi = {
  yo: () => api.get<Perfil>('/auth/me'),
  login: (usuario: string, password: string) => api.post<Perfil>('/auth/login', { usuario, password }),
  logout: () => api.post<void>('/auth/logout'),
  cambiarPassword: (actual: string, nueva: string) => api.put<Perfil>('/auth/password', { actual, nueva }),
};
