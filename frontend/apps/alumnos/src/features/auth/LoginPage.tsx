import { useNavigate, useSearchParams } from 'react-router';
import { FormularioLogin } from '@kairos/ui';
import { useLogin } from './hooks';
import { ESCUELA } from '@/shared/config';

export function LoginPage() {
  const login = useLogin();
  const navegar = useNavigate();
  const [params] = useSearchParams();

  return (
    <FormularioLogin
      etiquetaUsuario="Matrícula o usuario"
      placeholderUsuario="Ej. A1641 o asp-1a2b3c"
      ayuda={
        <details>
          <summary className="cursor-pointer font-semibold text-marca-fuerte">¿Olvidaste tu contraseña?</summary>
          <p className="mt-2">
            Escribe a Control Escolar al {ESCUELA.telefonoControlEscolar} o a {ESCUELA.correoControlEscolar} desde tu número o correo registrado. Te darán una contraseña temporal que cambiarás al
            entrar.
          </p>
        </details>
      }
      onEntrar={async (usuario, password) => {
        const perfil = await login.mutateAsync({ usuario, password });
        const destino = perfil.debe_cambiar_password ? '/cambiar-password' : perfil.rol === 'aspirante' ? '/registro' : params.get('siguiente') || '/';
        navegar(destino, { replace: true });
      }}
    />
  );
}
