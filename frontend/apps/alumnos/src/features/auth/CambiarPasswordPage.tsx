import { useNavigate } from 'react-router';
import { FormularioCambiarPassword, avisar } from '@kairos/ui';
import { useCambiarPassword, useLogout } from './hooks';

export function CambiarPasswordPage() {
  const cambiar = useCambiarPassword();
  const logout = useLogout();
  const navegar = useNavigate();
  return (
    <FormularioCambiarPassword
      onCambiar={async (actual, nueva) => {
        const perfil = await cambiar.mutateAsync({ actual, nueva });
        avisar.exito('Contraseña actualizada', 'Ya puedes usar tu nueva contraseña.');
        navegar(perfil.rol === 'aspirante' ? '/registro' : '/', { replace: true });
      }}
      onSalir={() => logout.mutate(undefined, { onSettled: () => navegar('/login', { replace: true }) })}
    />
  );
}
