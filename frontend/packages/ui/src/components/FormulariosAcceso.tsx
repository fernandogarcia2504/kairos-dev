import { useState, type FormEvent, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Button } from './Button';
import { Campo, Input } from './Field';
import { InputPassword } from './CampoPassword';
import { Alerta } from './Feedback';
import { PantallaAcceso } from './Acceso';

type ErrorAcceso = { status?: number; message: string } | null;

/** Login (Figma "Login · Estudiante y administrador"). */
export function FormularioLogin({
  etiquetaUsuario,
  placeholderUsuario,
  tipoUsuario = 'text',
  onEntrar,
  ayuda,
}: {
  etiquetaUsuario: string;
  placeholderUsuario: string;
  tipoUsuario?: 'text' | 'email';
  /** Texto bajo el botón (p. ej. qué hacer si olvidó su contraseña). */
  ayuda?: ReactNode;
  onEntrar: (usuario: string, password: string) => Promise<unknown>;
}) {
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<ErrorAcceso>(null);
  const [intento, setIntento] = useState(0);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!usuario.trim() || !password) {
      setError({ message: `Escribe tu ${etiquetaUsuario.toLowerCase()} y tu contraseña.` });
      setIntento((n) => n + 1);
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      await onEntrar(usuario.trim(), password);
    } catch (err) {
      setError(err as ErrorAcceso);
      setIntento((n) => n + 1);
      setPassword('');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <PantallaAcceso resaltado="Bienvenido" titulo=" de vuelta" descripcion="Inicia sesión para entrar a tu cuenta y seguir aprendiendo">
      <motion.form
        onSubmit={enviar}
        noValidate
        className="flex flex-col gap-6"
        key={intento}
        animate={intento ? { x: [0, -8, 8, -5, 5, 0] } : undefined}
        transition={{ duration: 0.35 }}
      >
        <div className="flex flex-col gap-4">
          <Campo etiqueta={etiquetaUsuario}>
            {(id) => (
              <Input
                id={id}
                type={tipoUsuario}
                autoComplete="username"
                autoFocus
                placeholder={placeholderUsuario}
                value={usuario}
                onChange={(e) => setUsuario(e.target.value)}
                error={!!error && error.status !== 429}
              />
            )}
          </Campo>
          <Campo etiqueta="Contraseña">
            {(id) => (
              <InputPassword
                id={id}
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={!!error && error.status !== 429}
              />
            )}
          </Campo>
        </div>
        <AnimatePresence>{error && <Alerta tipo={error.status === 429 ? 'advertencia' : 'peligro'}>{error.message}</Alerta>}</AnimatePresence>
        <Button type="submit" tamano="lg" ancho cargando={enviando}>
          Iniciar sesión
        </Button>
        {ayuda && <div className="text-center text-pequeno text-texto-2">{ayuda}</div>}
      </motion.form>
    </PantallaAcceso>
  );
}

const reglas = [
  { texto: 'Mínimo 10 caracteres', ok: (s: string) => s.length >= 10 },
  { texto: 'Incluye letras', ok: (s: string) => /[A-Za-z]/.test(s) },
  { texto: 'Incluye números', ok: (s: string) => /\d/.test(s) },
];

/** Cambio de contraseña temporal (no está en Figma; sigue el estilo del login). */
export function FormularioCambiarPassword({ onCambiar, onSalir }: { onCambiar: (actual: string, nueva: string) => Promise<unknown>; onSalir?: () => void }) {
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valida = reglas.every((r) => r.ok(nueva)) && nueva === confirmar && actual.length > 0;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!valida) return;
    setEnviando(true);
    setError(null);
    try {
      await onCambiar(actual, nueva);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <PantallaAcceso resaltado="Crea" titulo=" tu contraseña" descripcion="Tu contraseña actual es temporal. Crea una nueva para proteger tu cuenta.">
      <form onSubmit={enviar} noValidate className="flex flex-col gap-6">
        <div className="flex flex-col gap-4">
          <Campo etiqueta="Contraseña temporal">
            {(id) => <InputPassword id={id} autoComplete="current-password" autoFocus value={actual} onChange={(e) => setActual(e.target.value)} />}
          </Campo>
          <Campo etiqueta="Nueva contraseña">
            {(id) => <InputPassword id={id} autoComplete="new-password" value={nueva} onChange={(e) => setNueva(e.target.value)} />}
          </Campo>
          <ul className="flex flex-col gap-1.5">
            {reglas.map((r) => {
              const ok = r.ok(nueva);
              return (
                <li key={r.texto} className="flex items-center gap-2 text-etiqueta">
                  <motion.span
                    animate={{ backgroundColor: ok ? '#159A72' : '#E6E6E1', scale: ok ? [1, 1.25, 1] : 1 }}
                    className="flex size-4 items-center justify-center rounded-full"
                  >
                    {ok && (
                      <svg width="9" height="9" viewBox="0 0 9 9" fill="none" aria-hidden>
                        <path d="M1.5 4.7L3.6 6.8L7.5 2.4" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </motion.span>
                  <span className={ok ? 'text-exito' : 'text-texto-2'}>{r.texto}</span>
                </li>
              );
            })}
          </ul>
          <Campo etiqueta="Confirma la nueva contraseña" error={confirmar && confirmar !== nueva ? 'Las contraseñas no coinciden' : undefined}>
            {(id) => <InputPassword id={id} autoComplete="new-password" value={confirmar} onChange={(e) => setConfirmar(e.target.value)} error={!!confirmar && confirmar !== nueva} />}
          </Campo>
        </div>
        <AnimatePresence>{error && <Alerta tipo="peligro">{error}</Alerta>}</AnimatePresence>
        <div className="flex flex-col gap-3">
          <Button type="submit" tamano="lg" ancho cargando={enviando} disabled={!valida}>
            Guardar y continuar
          </Button>
          {onSalir && (
            <Button variante="fantasma" tamano="md" ancho onClick={onSalir}>
              Cerrar sesión
            </Button>
          )}
        </div>
      </form>
    </PantallaAcceso>
  );
}
