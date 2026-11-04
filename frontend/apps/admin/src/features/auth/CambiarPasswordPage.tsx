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
        await cambiar.mutateAsync({ actual, nueva });
        avisar.exito('Contraseña actualizada', 'Ya puedes usar tu nueva contraseña.');
        navegar('/', { replace: true });
      }}
      onSalir={() => logout.mutate(undefined, { onSettled: () => navegar('/login', { replace: true }) })}
    />
  );
}
