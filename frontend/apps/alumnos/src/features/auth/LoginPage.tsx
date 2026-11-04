import { useNavigate, useSearchParams } from 'react-router';
import { FormularioLogin } from '@kairos/ui';
import { useLogin } from './hooks';

export function LoginPage() {
  const login = useLogin();
  const navegar = useNavigate();
  const [params] = useSearchParams();

  return (
    <FormularioLogin
      etiquetaUsuario="Matrícula o usuario"
      placeholderUsuario="Ej. A01642285 o asp-1a2b3c"
      onEntrar={async (usuario, password) => {
        const perfil = await login.mutateAsync({ usuario, password });
        const destino = perfil.debe_cambiar_password ? '/cambiar-password' : perfil.rol === 'aspirante' ? '/registro' : params.get('siguiente') || '/';
        navegar(destino, { replace: true });
      }}
    />
  );
}
