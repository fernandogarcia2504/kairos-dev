import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, type Perfil } from '@kairos/api';
import { authApi } from './api';

export const CLAVE_SESION = ['sesion'] as const;

/** Perfil del usuario con sesión. `null` = sin sesión. */
export function useSesion() {
  return useQuery<Perfil | null>({
    queryKey: CLAVE_SESION,
    queryFn: async () => {
      try {
        return await authApi.yo();
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 5 * 60_000,
  });
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ usuario, password }: { usuario: string; password: string }) => authApi.login(usuario, password),
    onSuccess: (perfil) => qc.setQueryData(CLAVE_SESION, perfil),
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: authApi.logout,
    onSettled: () => {
      qc.clear();
      qc.setQueryData(CLAVE_SESION, null);
    },
  });
}

export function useCambiarPassword() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ actual, nueva }: { actual: string; nueva: string }) => authApi.cambiarPassword(actual, nueva),
    onSuccess: (perfil) => qc.setQueryData(CLAVE_SESION, perfil),
  });
}
