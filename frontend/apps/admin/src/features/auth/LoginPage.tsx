import { useNavigate, useSearchParams } from 'react-router';
import { FormularioLogin } from '@kairos/ui';
import { useLogin } from './hooks';

export function LoginPage() {
  const login = useLogin();
  const navegar = useNavigate();
  const [params] = useSearchParams();

  return (
    <FormularioLogin
      etiquetaUsuario="Correo"
      placeholderUsuario="nombre@kairos.edu.mx"
      onEntrar={async (usuario, password) => {
        const perfil = await login.mutateAsync({ usuario, password });
        const destino = perfil.debe_cambiar_password ? '/cambiar-password' : params.get('siguiente') || '/';
        navegar(destino, { replace: true });
      }}
    />
  );
}
