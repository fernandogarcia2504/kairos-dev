import { forwardRef, useState, type InputHTMLAttributes } from 'react';
import { Input } from './Field';

/** Input de contraseña con botón para mostrar/ocultar. */
export const InputPassword = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { error?: boolean }>(function InputPassword(props, ref) {
  const [ver, setVer] = useState(false);
  return (
    <div className="relative w-full">
      <Input ref={ref} type={ver ? 'text' : 'password'} className="pr-12" {...props} />
      <button
        type="button"
        // No quita el foco del campo (en Safari/iOS el blur reacomoda la vista y el toque se pierde)
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setVer((v) => !v)}
        aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        aria-pressed={ver}
        className="absolute top-1/2 right-1 z-10 -translate-y-1/2 cursor-pointer rounded-[8px] p-2.5 text-texto-2 transition-colors hover:text-texto"
      >
        {ver ? (
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
            <path d="M2 2l12 12M6.6 6.7A2 2 0 0 0 9.3 9.4M4.3 4.5C2.9 5.4 2 6.7 1.5 8c1.1 2.7 3.6 4.5 6.5 4.5 1.3 0 2.5-.4 3.6-1M7 3.6c.3 0 .7-.1 1-.1 2.9 0 5.4 1.8 6.5 4.5-.3.8-.8 1.6-1.4 2.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
            <path d="M1.5 8C2.6 5.3 5.1 3.5 8 3.5s5.4 1.8 6.5 4.5c-1.1 2.7-3.6 4.5-6.5 4.5S2.6 10.7 1.5 8Z" stroke="currentColor" strokeWidth="1.3" />
            <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.3" />
          </svg>
        )}
      </button>
    </div>
  );
});
